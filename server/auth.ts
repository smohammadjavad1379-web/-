import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { db } from './db.ts';
import type { AdminRole, AdminSession, UserSession } from '../src/types.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_FALLBACK_SECRET;
}

export const CUSTOMER_COOKIE = 'kab_cust_session';
export const ADMIN_COOKIE = 'kab_adm_session';
export const CART_COOKIE = 'kab_cart_id';

export function normalizeIranMobile(raw: string): string | null {
  const digits = raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s\-()]/g, '');

  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}

export function normalizeUsername(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(trimmed)) return null;
  return trimmed;
}

export function hashPhone(phone: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(`phone:${phone}`).digest('hex');
}

export function hashOtpCode(challengeId: string, code: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(`otp:${challengeId}:${code}`).digest('hex');
}

export function hashAccessCode(code: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(code, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAccessCode(code: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(code, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateSecureAdminCode(): string {
  return `KAB-ADM-${crypto.randomBytes(18).toString('base64url')}`;
}

interface TokenPayload {
  kind: 'customer' | 'admin';
  uid: string;
  sv?: number;
  exp: number;
}

export function signSessionToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined, expectedKind: 'customer' | 'admin'): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (decoded.kind !== expectedKind) return null;
    if (!decoded.uid || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function setAuthCookie(req: Request, res: Response, name: string, value: string, maxAgeMs: number): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(name, value, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: maxAgeMs,
    path: '/',
  });
}

export function clearAuthCookie(req: Request, res: Response, name: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(name, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/',
  });
}

export function getCustomerFromRequest(req: Request): UserSession | null {
  const cookies = parseCookies(req);
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : undefined;
  const token = bearer || cookies[CUSTOMER_COOKIE];
  const verified = verifySessionToken(token, 'customer');
  if (!verified) return null;

  const row = db
    .prepare('SELECT uid, phone, full_name, email, phone_verified, auth_provider FROM users WHERE uid = ?')
    .get(verified.uid) as
    | {
        uid: string;
        phone: string;
        full_name: string;
        email: string;
        phone_verified: number;
        auth_provider: 'password' | 'otp' | 'firebase_phone' | 'firebase_google';
      }
    | undefined;

  if (!row) return null;
  return {
    uid: row.uid,
    phone: row.phone,
    fullName: row.full_name,
    email: row.email,
    phoneVerified: row.phone_verified === 1,
    authProvider: row.auth_provider,
  };
}

export function getAdminFromRequest(req: Request): AdminSession | null {
  const cookies = parseCookies(req);
  const bearer = req.headers['x-admin-authorization']?.toString().startsWith('Bearer ')
    ? req.headers['x-admin-authorization'].toString().slice(7).trim()
    : undefined;
  const token = bearer || cookies[ADMIN_COOKIE];
  const verified = verifySessionToken(token, 'admin');
  if (!verified) return null;

  const row = db
    .prepare('SELECT uid, username, display_name, role, active, session_version FROM admin_users WHERE uid = ?')
    .get(verified.uid) as
    | {
        uid: string;
        username: string | null;
        display_name: string;
        role: AdminRole;
        active: number;
        session_version: number;
      }
    | undefined;

  if (!row || row.active !== 1) return null;
  if (typeof verified.sv === 'number' && verified.sv !== row.session_version) return null;

  return {
    uid: row.uid,
    username: row.username || '',
    displayName: row.display_name,
    role: row.role,
    active: true,
  };
}

export function checkRateLimit(bucket: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const row = db.prepare('SELECT count, reset_at FROM rate_limits WHERE bucket = ?').get(bucket) as
    | { count: number; reset_at: number }
    | undefined;

  if (!row || row.reset_at <= now) {
    db.prepare(
      'INSERT INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET count = 1, reset_at = excluded.reset_at'
    ).run(bucket, now + windowMs);
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) };
  }

  db.prepare('UPDATE rate_limits SET count = count + 1 WHERE bucket = ?').run(bucket);
  return { allowed: true, retryAfterSec: 0 };
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!res.ok) {
    throw new Error('Failed to load Google public certificates');
  }
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cc);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = Date.now() + maxAgeSec * 1000;
  return cachedCerts;
}

function getFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (parsed?.projectId && parsed.projectId !== 'remixed-project-id') {
      return String(parsed.projectId);
    }
    return null;
  } catch {
    return null;
  }
}

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  phone_number?: string;
  name?: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  const segments = idToken.split('.');
  if (segments.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = segments;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const ok = verifier.verify(pem, Buffer.from(signatureB64, 'base64url'));
    if (!ok) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      phone_number?: string;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    return {
      uid: payload.sub,
      email: payload.email,
      email_verified: payload.email_verified,
      phone_number: payload.phone_number,
      name: payload.name,
    };
  } catch {
    return null;
  }
}
