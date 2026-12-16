import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  ADMIN_COOKIE,
  CART_COOKIE,
  CUSTOMER_COOKIE,
  checkRateLimit,
  clearAuthCookie,
  generateSecureAdminCode,
  getAdminFromRequest,
  getCustomerFromRequest,
  hashAccessCode,
  hashOtpCode,
  hashPhone,
  normalizeIranMobile,
  normalizeUsername,
  parseCookies,
  setAuthCookie,
  signSessionToken,
  verifyAccessCode,
  verifyFirebaseIdToken,
} from './server/auth.ts';
import {
  dispatchOrderNotification,
  dispatchSmsOtp,
  generateInternalDesignBrief,
  getSystemStatus,
} from './server/adapters.ts';
import {
  UPLOADS_DIR,
  appendAuditLog,
  createNotification,
  db,
  getOrderById,
  getProductById,
  getProductBySku,
  getSettings,
  listAdminUsers,
  listAuditLogs,
  listNotifications,
  listOrdersByCustomer,
  listOrdersForAdmin,
  listProducts,
  markNotificationRead,
  saveOrder,
  saveProduct,
  saveSettings,
} from './server/db.ts';
import { daysUntilJalaliDate, parseJalaliDateString } from './src/lib/jalali.ts';
import type {
  AdminRole,
  CartItem,
  Order,
  OrderAttachment,
  OrderItemSnapshot,
  OrderStatus,
  Product,
  StoreSettings,
} from './src/types.ts';
import { FORM_FIELD_LABELS, ORDER_STATUS_LABELS } from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Origin / CSRF guard for mutating API routes
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  let originMatches = false;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      originMatches = originHost === host;
    } catch {
      originMatches = false;
    }
  }
  if (!hasCustomHeader && !originMatches) {
    return res.status(403).json({ error: 'درخواست نامعتبر است (بررسی امنیتی Origin).' });
  }
  return next();
});

// Multer setup for validated attachments & design proofs (max 5 MB)
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

function getExtensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'application/pdf':
      return '.pdf';
    default:
      return '.bin';
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim();
  return fwd || req.ip || 'unknown';
}

function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM orders').get() as { count: number };
  const seq = String(countRow.count + 1).padStart(6, '0');
  const candidate = `KAB-${year}-${seq}`;
  const exists = db.prepare('SELECT id FROM orders WHERE order_number = ?').get(candidate);
  if (!exists) return candidate;
  return `KAB-${year}-${String(crypto.randomInt(100000, 999999))}`;
}

function maskPhoneForAudit(phone: string): string {
  if (phone.length < 7) return '***';
  return `${phone.slice(0, 4)}***${phone.slice(-3)}`;
}

// ============================================================================
// System & Public Catalog Routes
// ============================================================================

app.get('/api/system/status', (_req, res) => {
  res.json(getSystemStatus());
});

app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.get('/api/products', (req, res) => {
  const sku = typeof req.query.sku === 'string' ? req.query.sku.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let items = listProducts(false);
  if (sku) {
    items = items.filter((p) => p.sku.toLowerCase().includes(sku.toLowerCase()));
  }
  if (category && category !== 'همه') {
    items = items.filter((p) => p.category === category);
  }
  if (q) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }
  res.json({ products: items });
});

app.get('/api/products/:id', (req, res) => {
  const byId = getProductById(req.params.id);
  const product = byId || getProductBySku(req.params.id);
  if (!product || !product.active) {
    return res.status(404).json({ error: 'محصول مورد نظر یافت نشد یا غیرفعال است.' });
  }
  return res.json({ product });
});

// Server-side persistent shopping cart (avoids localStorage DB usage)
app.get('/api/cart', (req, res) => {
  const customer = getCustomerFromRequest(req);
  const cookies = parseCookies(req);
  const cartId = customer ? `cust_${customer.uid}` : cookies[CART_COOKIE];
  if (!cartId) {
    return res.json({ items: [] });
  }
  const row = db.prepare('SELECT data FROM carts WHERE cart_id = ?').get(cartId) as { data: string } | undefined;
  return res.json({ items: row ? (JSON.parse(row.data) as CartItem[]) : [] });
});

app.put('/api/cart', (req, res) => {
  const customer = getCustomerFromRequest(req);
  const cookies = parseCookies(req);
  let cartId = customer ? `cust_${customer.uid}` : cookies[CART_COOKIE];
  if (!cartId) {
    cartId = `anon_${crypto.randomBytes(12).toString('hex')}`;
    setAuthCookie(req, res, CART_COOKIE, cartId, 30 * 24 * 60 * 60 * 1000);
  }
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length > 20) {
    return res.status(400).json({ error: 'حداکثر ۲۰ ردیف محصول در سبد خرید مجاز است.' });
  }

  const sanitized: CartItem[] = [];
  for (const item of rawItems) {
    if (!item || typeof item.productId !== 'string') continue;
    const prod = getProductById(item.productId);
    if (!prod || !prod.active) continue;
    const qty = Math.max(prod.minOrderQty, Math.min(10000, Math.floor(Number(item.quantity) || prod.minOrderQty)));
    const selectedOptions: Record<string, string> = {};
    if (item.selectedOptions && typeof item.selectedOptions === 'object') {
      for (const opt of prod.options) {
        const chosen = item.selectedOptions[opt.id];
        if (typeof chosen === 'string' && opt.choices.some((c) => c.label === chosen)) {
          selectedOptions[opt.id] = chosen;
        } else if (opt.choices[0]) {
          selectedOptions[opt.id] = opt.choices[0].label;
        }
      }
    }
    sanitized.push({
      cartItemId: typeof item.cartItemId === 'string' ? item.cartItemId.slice(0, 64) : crypto.randomUUID(),
      productId: prod.id,
      quantity: qty,
      selectedOptions,
      itemNotes: typeof item.itemNotes === 'string' ? item.itemNotes.slice(0, 1000) : '',
    });
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO carts (cart_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(cart_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
  ).run(cartId, JSON.stringify(sanitized), now);

  return res.json({ items: sanitized });
});

// ============================================================================
// Customer Authentication Routes (Mobile Phone + Password)
// ============================================================================

app.post('/api/auth/register', (req, res) => {
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const phone = normalizeIranMobile(rawPhone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';

  if (!phone) {
    return res.status(400).json({ error: 'لطفاً شماره موبایل معتبر ایران وارد کنید (مانند 09123456789).' });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: 'رمز عبور باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
  }

  const ip = getClientIp(req);
  const rateCheck = checkRateLimit(`cust_reg:${ip}`, 10, 15 * 60 * 1000);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `تعداد درخواست‌های ثبت‌نام بیش از حد مجاز است. لطفاً ${rateCheck.retryAfterSec} ثانیه دیگر تلاش کنید.`,
    });
  }

  const existing = db.prepare('SELECT uid FROM users WHERE phone = ?').get(phone) as { uid: string } | undefined;
  if (existing) {
    return res.status(409).json({ error: 'این شماره موبایل قبلاً ثبت‌نام شده است. لطفاً از بخش ورود وارد شوید.' });
  }

  const passwordHash = hashAccessCode(password);
  return completeCustomerLogin(req, res, phone, fullName, '', 'password', undefined, passwordHash);
});

app.post('/api/auth/login', (req, res) => {
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const phone = normalizeIranMobile(rawPhone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!phone || !password) {
    return res.status(400).json({ error: 'شماره موبایل و رمز عبور الزامی است.' });
  }

  const ip = getClientIp(req);
  const pHash = hashPhone(phone);
  const rateCheck = checkRateLimit(`cust_login:${pHash}:${ip}`, 10, 15 * 60 * 1000);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ${Math.ceil(rateCheck.retryAfterSec / 60)} دقیقه دیگر تلاش کنید.`,
    });
  }

  const row = db
    .prepare('SELECT uid, phone, full_name, email, password_hash, auth_provider FROM users WHERE phone = ?')
    .get(phone) as
    | {
        uid: string;
        phone: string;
        full_name: string;
        email: string;
        password_hash: string;
        auth_provider: 'password' | 'otp' | 'firebase_phone' | 'firebase_google';
      }
    | undefined;

  if (!row || !row.password_hash || !verifyAccessCode(password, row.password_hash)) {
    return res.status(401).json({ error: 'شماره موبایل یا رمز عبور اشتباه است.' });
  }

  return completeCustomerLogin(req, res, row.phone, row.full_name, row.email, 'password');
});

app.post('/api/auth/change-password', (req, res) => {
  const user = getCustomerFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ error: 'رمز عبور جدید باید بین ۶ تا ۱۲۸ کاراکتر باشد.' });
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE uid = ?').get(user.uid) as
    | { password_hash: string }
    | undefined;
  if (!row) return res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
  if (row.password_hash && !verifyAccessCode(currentPassword, row.password_hash)) {
    return res.status(401).json({ error: 'رمز عبور فعلی صحیح نیست.' });
  }

  const nextHash = hashAccessCode(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE uid = ?').run(
    nextHash,
    new Date().toISOString(),
    user.uid
  );
  return res.json({ ok: true });
});

app.post('/api/auth/firebase-phone', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) {
    return res.status(400).json({ error: 'توکن احراز هویت ارسال نشده است.' });
  }
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified || !verified.phone_number) {
    return res.status(401).json({ error: 'احراز هویت شماره موبایل در Firebase تأیید نشد.' });
  }
  const phone = normalizeIranMobile(verified.phone_number);
  if (!phone) {
    return res.status(400).json({ error: 'شماره موبایل ثبت‌شده باید شماره معتبر ایران باشد.' });
  }
  return completeCustomerLogin(req, res, phone, verified.name || '', verified.email || '', 'firebase_phone', verified.uid);
});

app.post('/api/auth/firebase-google', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const phone = normalizeIranMobile(rawPhone);

  if (!idToken || !phone) {
    return res.status(400).json({ error: 'توکن گوگل و شماره موبایل معتبر الزامی است.' });
  }

  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified || !verified.email_verified) {
    return res.status(401).json({ error: 'حساب گوگل تأییدشده معتبر نیست.' });
  }

  return completeCustomerLogin(
    req,
    res,
    phone,
    verified.name || '',
    verified.email || '',
    'firebase_google',
    verified.uid
  );
});

function completeCustomerLogin(
  req: Request,
  res: Response,
  phone: string,
  fullName: string,
  email: string,
  provider: 'password' | 'otp' | 'firebase_phone' | 'firebase_google',
  preferredUid?: string,
  passwordHash = ''
) {
  const now = new Date().toISOString();
  let userRow = db
    .prepare('SELECT uid, phone, full_name, email, phone_verified, auth_provider FROM users WHERE phone = ?')
    .get(phone) as
    | {
        uid: string;
        phone: string;
        full_name: string;
        email: string;
        phone_verified: number;
        auth_provider: 'password' | 'otp' | 'firebase_phone' | 'firebase_google';
      }
    | undefined;

  if (!userRow) {
    const uid = preferredUid ? `fb_${preferredUid.replace(/[^a-zA-Z0-9_-]/g, '')}` : `cust_${crypto.randomBytes(8).toString('hex')}`;
    db.prepare(
      'INSERT INTO users (uid, phone, full_name, email, password_hash, phone_verified, auth_provider, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)'
    ).run(uid, phone, fullName.slice(0, 120), email.slice(0, 160), passwordHash, provider, now, now);

    userRow = {
      uid,
      phone,
      full_name: fullName.slice(0, 120),
      email: email.slice(0, 160),
      phone_verified: 1,
      auth_provider: provider,
    };
  } else {
    const nextName = userRow.full_name || fullName.slice(0, 120);
    const nextEmail = userRow.email || email.slice(0, 160);
    db.prepare('UPDATE users SET full_name = ?, email = ?, updated_at = ? WHERE uid = ?').run(
      nextName,
      nextEmail,
      now,
      userRow.uid
    );
    userRow.full_name = nextName;
    userRow.email = nextEmail;
  }

  // Merge anonymous cart into customer cart if empty
  const cookies = parseCookies(req);
  const anonCartId = cookies[CART_COOKIE];
  const custCartId = `cust_${userRow.uid}`;
  if (anonCartId && anonCartId !== custCartId) {
    const anonCart = db.prepare('SELECT data FROM carts WHERE cart_id = ?').get(anonCartId) as
      | { data: string }
      | undefined;
    const custCart = db.prepare('SELECT data FROM carts WHERE cart_id = ?').get(custCartId) as
      | { data: string }
      | undefined;
    if (anonCart && (!custCart || JSON.parse(custCart.data).length === 0)) {
      db.prepare(
        `INSERT INTO carts (cart_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(cart_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
      ).run(custCartId, anonCart.data, now);
    }
  }

  const token = signSessionToken({
    kind: 'customer',
    uid: userRow.uid,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
  setAuthCookie(req, res, CUSTOMER_COOKIE, token, 7 * 24 * 60 * 60 * 1000);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: userRow.uid,
    actorName: userRow.full_name || maskPhoneForAudit(phone),
    actorRole: 'customer',
    action: 'customer_login',
    targetCollection: 'users',
    targetId: userRow.uid,
    summary: `ورود موفق مشتری (${maskPhoneForAudit(phone)})`,
    createdAt: now,
  });

  return res.json({
    token,
    user: {
      uid: userRow.uid,
      phone: userRow.phone,
      fullName: userRow.full_name,
      email: userRow.email,
      phoneVerified: true,
      authProvider: userRow.auth_provider,
    },
  });
}

app.get('/api/auth/me', (req, res) => {
  const user = getCustomerFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'لطفاً ابتدا وارد حساب کاربری خود شوید.' });
  }
  return res.json({ user });
});

app.put('/api/auth/me', (req, res) => {
  const user = getCustomerFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : user.fullName;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 160) : user.email;
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET full_name = ?, email = ?, updated_at = ? WHERE uid = ?').run(
    fullName,
    email,
    now,
    user.uid
  );
  return res.json({ user: { ...user, fullName, email } });
});

app.post('/api/auth/logout', (req, res) => {
  clearAuthCookie(req, res, CUSTOMER_COOKIE);
  return res.json({ ok: true });
});

// ============================================================================
// File Upload & Authenticated File Access
// ============================================================================

app.post('/api/uploads', upload.single('file'), (req, res) => {
  const customer = getCustomerFromRequest(req);
  const admin = getAdminFromRequest(req);
  if (!customer && !admin) {
    return res.status(401).json({ error: 'برای بارگذاری فایل باید وارد حساب خود شوید.' });
  }

  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'فایلی انتخاب نشده است.' });
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !verifyMagicBytes(file.buffer, file.mimetype)) {
    return res.status(400).json({ error: 'فقط فایل‌های JPG، PNG، WEBP یا PDF تا سقف ۵ مگابایت مجاز هستند.' });
  }

  const fileId = `fil_${crypto.randomBytes(10).toString('hex')}`;
  const storedName = `${fileId}${getExtensionForMime(file.mimetype)}`;
  const destPath = path.resolve(UPLOADS_DIR, storedName);
  if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
    return res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
  }

  fs.writeFileSync(destPath, file.buffer);
  const now = new Date().toISOString();
  const ownerUid = admin ? admin.uid : customer!.uid;
  const scope = typeof req.body?.scope === 'string' && req.body.scope === 'proof' && admin ? 'proof' : 'customer_ref';
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.slice(0, 64) : null;

  db.prepare(
    'INSERT INTO uploaded_files (id, owner_uid, order_id, scope, original_name, stored_name, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    fileId,
    ownerUid,
    orderId,
    scope,
    path.basename(file.originalname).slice(0, 140),
    storedName,
    file.mimetype,
    file.size,
    now
  );

  return res.status(201).json({
    attachment: {
      id: fileId,
      originalName: path.basename(file.originalname).slice(0, 140),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      uploadedAt: now,
      url: `/api/uploads/${fileId}`,
    } satisfies OrderAttachment,
  });
});

app.get('/api/uploads/:fileId', (req, res) => {
  const customer = getCustomerFromRequest(req);
  const admin = getAdminFromRequest(req);
  if (!customer && !admin) {
    return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  }

  const fileRow = db
    .prepare('SELECT id, owner_uid, order_id, original_name, stored_name, mime_type FROM uploaded_files WHERE id = ?')
    .get(req.params.fileId) as
    | {
        id: string;
        owner_uid: string;
        order_id: string | null;
        original_name: string;
        stored_name: string;
        mime_type: string;
      }
    | undefined;

  if (!fileRow) {
    return res.status(404).json({ error: 'فایل یافت نشد.' });
  }

  let authorized = false;
  if (admin) {
    if (admin.role === 'owner' || admin.role === 'production') {
      authorized = true;
    } else if (admin.role === 'designer') {
      if (fileRow.owner_uid === admin.uid) {
        authorized = true;
      } else if (fileRow.order_id) {
        const order = getOrderById(fileRow.order_id);
        if (order?.assignedDesignerUid === admin.uid) authorized = true;
      }
    }
  } else if (customer) {
    if (fileRow.owner_uid === customer.uid) {
      authorized = true;
    } else if (fileRow.order_id) {
      const order = getOrderById(fileRow.order_id);
      if (order?.customerUid === customer.uid) authorized = true;
    }
  }

  if (!authorized) {
    return res.status(403).json({ error: 'شما مجوز مشاهده این فایل را ندارید.' });
  }

  const filePath = path.resolve(UPLOADS_DIR, fileRow.stored_name);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'فایل در سرور موجود نیست.' });
  }

  res.setHeader('Content-Type', fileRow.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(filePath);
});

// ============================================================================
// Customer Orders & Notifications
// ============================================================================

app.post('/api/orders', async (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer || !customer.phoneVerified) {
    return res.status(401).json({ error: 'برای ثبت سفارش باید شماره موبایل شما تأیید شده باشد.' });
  }

  const idempotencyKey = req.headers['idempotency-key']?.toString().trim().slice(0, 100);
  if (idempotencyKey) {
    const existingKey = db
      .prepare('SELECT order_id FROM idempotency_keys WHERE key = ? AND customer_uid = ?')
      .get(idempotencyKey, customer.uid) as { order_id: string } | undefined;
    if (existingKey) {
      const existingOrder = getOrderById(existingKey.order_id);
      if (existingOrder) {
        return res.status(200).json({ order: existingOrder, duplicatePrevented: true });
      }
    }
  }

  const body = req.body || {};
  const settings = getSettings();
  const sysStatus = getSystemStatus();

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
  const ceremony = body.ceremonyInfo || {};
  const cardText = body.cardText || {};
  const delivery = body.deliveryInfo || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const rawAttachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds : [];

  if (rawItems.length === 0 || rawItems.length > 20) {
    return res.status(400).json({ error: 'حداقل یک محصول باید در سفارش انتخاب شود.' });
  }

  // Validate required fields configured in store settings
  const fieldLookup: Record<string, string> = {
    customerName,
    customerEmail,
    brideName: String(ceremony.brideName || '').trim(),
    groomName: String(ceremony.groomName || '').trim(),
    hostsName: String(ceremony.hostsName || '').trim(),
    weddingDateJalali: String(ceremony.weddingDateJalali || '').trim(),
    ceremonyTime: String(ceremony.ceremonyTime || '').trim(),
    venueName: String(ceremony.venueName || '').trim(),
    venueAddress: String(ceremony.venueAddress || '').trim(),
    frontText: String(cardText.frontText || ''),
    insideText: String(cardText.insideText || ''),
    backText: String(cardText.backText || ''),
    hostText: String(cardText.hostText || ''),
    desiredDeliveryJalali: String(cardText.desiredDeliveryJalali || '').trim(),
    recipientName: String(delivery.recipientName || '').trim(),
    recipientPhone: String(delivery.recipientPhone || '').trim(),
    deliveryAddress: String(delivery.deliveryAddress || '').trim(),
    postalCode: String(delivery.postalCode || '').trim(),
  };

  for (const field of settings.requiredFormFields) {
    if (!fieldLookup[field] || fieldLookup[field].trim().length === 0) {
      const label = FORM_FIELD_LABELS[field] || field;
      return res.status(400).json({ error: `تکمیل فیلد «${label}» الزامی است.` });
    }
  }

  const parsedWedding = parseJalaliDateString(fieldLookup.weddingDateJalali);
  if (!parsedWedding) {
    return res.status(400).json({ error: 'فرمت تاریخ شمسی مراسم نامعتبر است (مثال صحیح: ۱۴۰۵/۰۴/۱۸).' });
  }

  const recipientPhoneNorm = normalizeIranMobile(fieldLookup.recipientPhone);
  if (!recipientPhoneNorm) {
    return res.status(400).json({ error: 'شماره تماس تحویل‌گیرنده معتبر نیست.' });
  }

  // Build immutable product snapshots and calculate price server-side
  const itemSnapshots: OrderItemSnapshot[] = [];
  let hasQuoteItems = false;
  let totalAmount = 0;
  let maxPrepDays = 0;

  for (const rawItem of rawItems) {
    const product = getProductById(String(rawItem.productId || ''));
    if (!product || !product.active) {
      return res.status(400).json({ error: 'یکی از محصولات انتخاب‌شده دیگر فعال نیست یا یافت نشد.' });
    }
    const quantity = Math.floor(Number(rawItem.quantity));
    if (!Number.isFinite(quantity) || quantity < product.minOrderQty || quantity > 10000) {
      return res.status(400).json({
        error: `حداقل تعداد سفارش برای «${product.name}» برابر با ${product.minOrderQty} عدد است.`,
      });
    }

    const selectedOptions: Record<string, string> = {};
    let optionsDelta = 0;
    for (const optGroup of product.options) {
      const chosenLabel = rawItem.selectedOptions?.[optGroup.id];
      const matchedChoice = optGroup.choices.find((c) => c.label === chosenLabel);
      if (optGroup.required && !matchedChoice) {
        return res.status(400).json({
          error: `لطفاً گزینه «${optGroup.name}» را برای محصول «${product.name}» انتخاب کنید.`,
        });
      }
      if (matchedChoice) {
        selectedOptions[optGroup.id] = matchedChoice.label;
        optionsDelta += matchedChoice.priceDelta;
      }
    }

    maxPrepDays = Math.max(maxPrepDays, product.estimatedPrepDays);

    if (product.pricingMode === 'quote_required' || product.unitPrice === null) {
      hasQuoteItems = true;
      itemSnapshots.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        category: product.category,
        image: product.images[0] || '',
        pricingMode: 'quote_required',
        baseUnitPrice: null,
        selectedOptions,
        optionsDeltaPerUnit: 0,
        unitPriceWithOptions: null,
        quantity,
        lineTotal: null,
        estimatedPrepDays: product.estimatedPrepDays,
        itemNotes: typeof rawItem.itemNotes === 'string' ? rawItem.itemNotes.slice(0, 1000) : '',
        isDemoSample: product.isDemoSample,
      });
    } else {
      const unitWithOpts = product.unitPrice + optionsDelta;
      const lineTotal = unitWithOpts * quantity;
      totalAmount += lineTotal;
      itemSnapshots.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        category: product.category,
        image: product.images[0] || '',
        pricingMode: 'fixed',
        baseUnitPrice: product.unitPrice,
        selectedOptions,
        optionsDeltaPerUnit: optionsDelta,
        unitPriceWithOptions: unitWithOpts,
        quantity,
        lineTotal,
        estimatedPrepDays: product.estimatedPrepDays,
        itemNotes: typeof rawItem.itemNotes === 'string' ? rawItem.itemNotes.slice(0, 1000) : '',
        isDemoSample: product.isDemoSample,
      });
    }
  }

  // Verify attachments belong to this customer
  const attachments: OrderAttachment[] = [];
  const orderId = `ord_${crypto.randomBytes(10).toString('hex')}`;
  for (const attId of rawAttachmentIds.slice(0, 10)) {
    if (typeof attId !== 'string') continue;
    const fRow = db
      .prepare('SELECT id, owner_uid, original_name, mime_type, size_bytes, created_at FROM uploaded_files WHERE id = ?')
      .get(attId) as
      | {
          id: string;
          owner_uid: string;
          original_name: string;
          mime_type: string;
          size_bytes: number;
          created_at: string;
        }
      | undefined;
    if (fRow && fRow.owner_uid === customer.uid) {
      db.prepare('UPDATE uploaded_files SET order_id = ? WHERE id = ?').run(orderId, fRow.id);
      attachments.push({
        id: fRow.id,
        originalName: fRow.original_name,
        mimeType: fRow.mime_type,
        sizeBytes: fRow.size_bytes,
        uploadedAt: fRow.created_at,
        url: `/api/uploads/${fRow.id}`,
      });
    }
  }

  const daysUntilWedding = daysUntilJalaliDate(parsedWedding.normalized);
  const threshold = Math.max(settings.urgentDaysThreshold, maxPrepDays + 3);
  const isUrgentWedding = daysUntilWedding !== null && daysUntilWedding <= threshold;
  const urgencyWarning = isUrgentWedding
    ? `فاصله تا تاریخ مراسم (${daysUntilWedding} روز) به زمان آماده‌سازی (${maxPrepDays} روز کاری) نزدیک است؛ اولویت پیگیری فوری لحاظ می‌شود.`
    : '';

  const now = new Date().toISOString();
  const orderNumber = generateOrderNumber();
  const initialStatus: OrderStatus = hasQuoteItems ? 'awaiting_quote' : 'new_order';

  // Keep printable card text verbatim (no auto-correction/rewriting)
  const newOrder: Order = {
    id: orderId,
    orderNumber,
    customerUid: customer.uid,
    customerName,
    customerPhone: customer.phone,
    customerEmail,
    status: initialStatus,
    paymentStatus: hasQuoteItems ? 'quote_pending' : 'unpaid',
    paymentNote: sysStatus.paymentGatewayConfigured
      ? 'درگاه پرداخت متصل است.'
      : 'درگاه پرداخت آنلاین هنوز متصل نشده است؛ تسویه پس از هماهنگی مدیر انجام می‌شود.',
    priceBreakdownNote: hasQuoteItems ? 'شامل قلم نیازمند اعلام قیمت توسط مدیر' : 'محاسبه خودکار بر اساس تعرفه محصول و گزینه‌ها',
    totalAmount: hasQuoteItems ? null : totalAmount,
    hasQuoteItems,
    isUrgentWedding,
    urgencyWarning,
    proofApprovedByCustomer: false,
    assignedDesignerUid: null,
    assignedDesignerName: null,
    assignedProductionUid: null,
    assignedProductionName: null,
    ceremonyInfo: {
      brideName: fieldLookup.brideName,
      groomName: fieldLookup.groomName,
      hostsName: fieldLookup.hostsName,
      weddingDateJalali: parsedWedding.normalized,
      weddingDateIso: parsedWedding.iso,
      ceremonyTime: fieldLookup.ceremonyTime,
      venueName: fieldLookup.venueName,
      venueAddress: fieldLookup.venueAddress,
    },
    cardText: {
      frontText: String(cardText.frontText ?? ''),
      insideText: String(cardText.insideText ?? ''),
      backText: String(cardText.backText ?? ''),
      hostText: String(cardText.hostText ?? ''),
      poemOrVerse: String(cardText.poemOrVerse ?? ''),
      designStyle: String(cardText.designStyle ?? '').slice(0, 200),
      suggestedColors: String(cardText.suggestedColors ?? '').slice(0, 200),
      cardLanguage: String(cardText.cardLanguage ?? 'فارسی').slice(0, 80),
      preferredFont: String(cardText.preferredFont ?? '').slice(0, 120),
      desiredMood: String(cardText.desiredMood ?? '').slice(0, 200),
      designerNotes: String(cardText.designerNotes ?? '').slice(0, 2000),
      desiredDeliveryJalali: fieldLookup.desiredDeliveryJalali,
    },
    deliveryInfo: {
      recipientName: fieldLookup.recipientName,
      recipientPhone: recipientPhoneNorm,
      deliveryAddress: fieldLookup.deliveryAddress,
      postalCode: fieldLookup.postalCode,
      deliveryNotes: String(delivery.deliveryNotes ?? '').slice(0, 1000),
    },
    items: itemSnapshots,
    attachments,
    designVersions: [],
    statusHistory: [
      {
        status: initialStatus,
        note: hasQuoteItems
          ? 'سفارش ثبت شد و در انتظار اعلام قیمت نهایی توسط مدیر است.'
          : 'سفارش ثبت شد و در صف بررسی فروشگاه قرار گرفت.',
        actorUid: customer.uid,
        actorName: customerName,
        actorRole: 'customer',
        timestamp: now,
      },
    ],
    notes: [],
    customerInfoRequest: null,
    customerInfoReply: null,
    aiInternalBrief: null,
    createdAt: now,
    updatedAt: now,
  };

  saveOrder(newOrder);

  // Update customer profile name/email if empty
  db.prepare('UPDATE users SET full_name = ?, email = ?, updated_at = ? WHERE uid = ?').run(
    customerName,
    customerEmail,
    now,
    customer.uid
  );

  // Save idempotency key
  if (idempotencyKey) {
    db.prepare('INSERT OR IGNORE INTO idempotency_keys (key, customer_uid, order_id, created_at) VALUES (?, ?, ?, ?)').run(
      idempotencyKey,
      customer.uid,
      orderId,
      Date.now()
    );
  }

  // Clear customer's server cart after order success
  db.prepare('DELETE FROM carts WHERE cart_id = ?').run(`cust_${customer.uid}`);

  // Create in-app admin notification
  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'admin',
    targetUid: 'admin_team',
    orderId: newOrder.id,
    orderNumber: newOrder.orderNumber,
    title: isUrgentWedding ? `سفارش فوری جدید ${newOrder.orderNumber}` : `سفارش جدید ${newOrder.orderNumber}`,
    message: isUrgentWedding
      ? `سفارش ${newOrder.orderNumber} ثبت شد. هشدار: تاریخ مراسم نزدیک است (${urgencyWarning})`
      : `سفارش ${newOrder.orderNumber} توسط ${customerName} با ${itemSnapshots.length} ردیف محصول ثبت شد.`,
    channel: 'in_app',
    deliveryStatus: 'recorded',
    read: false,
    createdAt: now,
  });

  // Dispatch external notifications if configured (honestly log delivery status)
  const extResult = await dispatchOrderNotification(
    customer.phone,
    customerEmail,
    newOrder.orderNumber,
    `سفارش شما با شماره ${newOrder.orderNumber} در کارت عروسی برتر ثبت شد.`
  );

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'customer',
    targetUid: customer.uid,
    orderId: newOrder.id,
    orderNumber: newOrder.orderNumber,
    title: `تأیید ثبت سفارش ${newOrder.orderNumber}`,
    message:
      extResult.smsStatus === 'sent'
        ? `سفارش شما ثبت شد و پیامک تأیید ارسال گردید.`
        : `سفارش شما با شماره ${newOrder.orderNumber} با موفقیت ذخیره شد. (ارسال پیامک/ایمیل بیرونی هنوز پیکربندی نشده است.)`,
    channel: 'sms',
    deliveryStatus: extResult.smsStatus,
    read: false,
    createdAt: now,
  });

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: customer.uid,
    actorName: customerName,
    actorRole: 'customer',
    action: 'order_created',
    targetCollection: 'orders',
    targetId: newOrder.id,
    summary: `ثبت سفارش ${newOrder.orderNumber} با وضعیت ${ORDER_STATUS_LABELS[initialStatus]}`,
    createdAt: now,
  });

  return res.status(201).json({ order: newOrder, externalNotifications: extResult });
});

app.get('/api/orders', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'برای مشاهده سفارش‌ها ابتدا وارد شوید.' });
  }
  const orders = listOrdersByCustomer(customer.uid);
  // Strip internal admin-only notes before sending to customer
  const safeOrders = orders.map((o) => ({
    ...o,
    notes: o.notes.filter((n) => n.visibility === 'customer'),
    aiInternalBrief: null,
  }));
  return res.json({ orders: safeOrders });
});

app.get('/api/orders/:id', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'برای مشاهده جزئیات سفارش باید وارد شوید.' });
  }
  const order = getOrderById(req.params.id);
  if (!order || order.customerUid !== customer.uid) {
    return res.status(404).json({ error: 'سفارش یافت نشد یا متعلق به حساب شما نیست.' });
  }
  return res.json({
    order: {
      ...order,
      notes: order.notes.filter((n) => n.visibility === 'customer'),
      aiInternalBrief: null,
    },
  });
});

app.post('/api/orders/:id/reply', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  const order = getOrderById(req.params.id);
  if (!order || order.customerUid !== customer.uid) {
    return res.status(404).json({ error: 'سفارش یافت نشد.' });
  }
  const reply = typeof req.body?.reply === 'string' ? req.body.reply.trim() : '';
  if (!reply || reply.length > 2000) {
    return res.status(400).json({ error: 'متن پاسخ معتبر وارد کنید (حداکثر ۲۰۰۰ کاراکتر).' });
  }

  const now = new Date().toISOString();
  order.customerInfoReply = reply;
  if (order.status === 'needs_info') {
    order.status = 'new_order';
    order.statusHistory.push({
      status: 'new_order',
      note: `پاسخ مشتری ثبت شد: ${reply.slice(0, 120)}`,
      actorUid: customer.uid,
      actorName: order.customerName,
      actorRole: 'customer',
      timestamp: now,
    });
  }
  order.notes.push({
    id: `note_${crypto.randomBytes(6).toString('hex')}`,
    visibility: 'customer',
    authorUid: customer.uid,
    authorName: order.customerName,
    authorRole: 'customer',
    message: `پاسخ به درخواست تکمیل اطلاعات: ${reply}`,
    createdAt: now,
  });
  order.updatedAt = now;
  saveOrder(order);

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'admin',
    targetUid: 'admin_team',
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: `پاسخ مشتری برای سفارش ${order.orderNumber}`,
    message: `مشتری اطلاعات تکمیلی درخواستی را ثبت کرد.`,
    channel: 'in_app',
    deliveryStatus: 'recorded',
    read: false,
    createdAt: now,
  });

  return res.json({ order: { ...order, notes: order.notes.filter((n) => n.visibility === 'customer'), aiInternalBrief: null } });
});

app.post('/api/orders/:id/proof-decision', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  const order = getOrderById(req.params.id);
  if (!order || order.customerUid !== customer.uid) {
    return res.status(404).json({ error: 'سفارش یافت نشد.' });
  }
  if (order.status !== 'proof_ready' || order.designVersions.length === 0) {
    return res.status(400).json({ error: 'در حال حاضر نمونه طرحی در انتظار تأیید شما نیست.' });
  }

  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'revision_requested' ? 'revision_requested' : null;
  const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim().slice(0, 1500) : '';
  if (!decision) {
    return res.status(400).json({ error: 'لطفاً تأیید نهایی یا درخواست اصلاح را انتخاب کنید.' });
  }
  if (decision === 'revision_requested' && !feedback) {
    return res.status(400).json({ error: 'برای درخواست اصلاح، لطفاً موارد مورد نیاز را توضیح دهید.' });
  }

  const now = new Date().toISOString();
  const latest = order.designVersions[order.designVersions.length - 1];
  latest.customerDecision = decision;
  latest.customerFeedback = feedback;
  latest.decisionAt = now;

  if (decision === 'approved') {
    order.proofApprovedByCustomer = true;
    order.status = 'approved_for_print';
    order.statusHistory.push({
      status: 'approved_for_print',
      note: `طرح نسخه ${latest.version} توسط مشتری برای چاپ تأیید شد.${feedback ? ` (${feedback})` : ''}`,
      actorUid: customer.uid,
      actorName: order.customerName,
      actorRole: 'customer',
      timestamp: now,
    });
  } else {
    order.proofApprovedByCustomer = false;
    order.status = 'revision_requested';
    order.statusHistory.push({
      status: 'revision_requested',
      note: `درخواست اصلاح روی نسخه ${latest.version}: ${feedback}`,
      actorUid: customer.uid,
      actorName: order.customerName,
      actorRole: 'customer',
      timestamp: now,
    });
  }

  order.updatedAt = now;
  saveOrder(order);

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'admin',
    targetUid: 'admin_team',
    orderId: order.id,
    orderNumber: order.orderNumber,
    title:
      decision === 'approved'
        ? `تأیید طرح نهایی سفارش ${order.orderNumber}`
        : `درخواست اصلاح طرح برای سفارش ${order.orderNumber}`,
    message:
      decision === 'approved'
        ? `مشتری طرح نسخه ${latest.version} را برای چاپ تأیید کرد.`
        : `مشتری اصلاحاتی برای نسخه ${latest.version} ثبت کرد: ${feedback.slice(0, 120)}`,
    channel: 'in_app',
    deliveryStatus: 'recorded',
    read: false,
    createdAt: now,
  });

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: customer.uid,
    actorName: order.customerName,
    actorRole: 'customer',
    action: decision === 'approved' ? 'proof_approved' : 'proof_revision_requested',
    targetCollection: 'orders',
    targetId: order.id,
    summary: `تصمیم مشتری روی طرح نسخه ${latest.version} سفارش ${order.orderNumber}: ${decision}`,
    createdAt: now,
  });

  return res.json({ order: { ...order, notes: order.notes.filter((n) => n.visibility === 'customer'), aiInternalBrief: null } });
});

app.get('/api/notifications', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  return res.json({ notifications: listNotifications('customer', customer.uid) });
});

app.post('/api/notifications/:id/read', (req, res) => {
  const customer = getCustomerFromRequest(req);
  if (!customer) {
    return res.status(401).json({ error: 'احراز هویت الزامی است.' });
  }
  const ok = markNotificationRead(req.params.id, 'customer', customer.uid);
  return res.json({ ok });
});

// ============================================================================
// Admin Authentication Routes (/admin/login)
// ============================================================================

app.get('/api/admin/bootstrap-status', (_req, res) => {
  const row = db.prepare('SELECT COUNT(*) AS count FROM admin_users').get() as { count: number };
  return res.json({
    bootstrapRequired: false,
    hasAdmins: row.count > 0,
  });
});

app.post('/api/admin/login', (req, res) => {
  const ip = getClientIp(req);
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
  const username = rawUsername.trim().toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const rate = checkRateLimit(`admin_login:${ip}`, 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return res.status(429).json({
      error: `تلاش‌های ناموفق بیش از حد مجاز بوده است. لطفاً ${Math.ceil(rate.retryAfterSec / 60)} دقیقه دیگر تلاش کنید.`,
    });
  }

  if (!username || !password) {
    return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
  }

  const matched = db
    .prepare(
      'SELECT uid, username, display_name, role, code_hash, active, session_version FROM admin_users WHERE LOWER(username) = ?'
    )
    .get(username) as
    | {
        uid: string;
        username: string;
        display_name: string;
        role: AdminRole;
        code_hash: string;
        active: number;
        session_version: number;
      }
    | undefined;

  const now = new Date().toISOString();
  if (!matched || !verifyAccessCode(password, matched.code_hash)) {
    appendAuditLog({
      id: `aud_${crypto.randomBytes(8).toString('hex')}`,
      actorUid: 'unknown',
      actorName: username || 'ناشناس',
      actorRole: 'system',
      action: 'admin_login_failed',
      targetCollection: 'adminUsers',
      targetId: 'login',
      summary: `تلاش ناموفق برای ورود به پنل مدیریت با نام کاربری ${username || 'نامشخص'}`,
      createdAt: now,
    });
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  if (matched.active !== 1) {
    appendAuditLog({
      id: `aud_${crypto.randomBytes(8).toString('hex')}`,
      actorUid: matched.uid,
      actorName: matched.display_name,
      actorRole: matched.role,
      action: 'admin_login_blocked_inactive',
      targetCollection: 'adminUsers',
      targetId: matched.uid,
      summary: `تلاش ورود حساب غیرفعال (${matched.username})`,
      createdAt: now,
    });
    return res.status(403).json({ error: 'این حساب مدیریتی غیرفعال شده است. لطفاً با مدیر کل تماس بگیرید.' });
  }

  db.prepare('UPDATE admin_users SET last_login_at = ? WHERE uid = ?').run(now, matched.uid);

  const token = signSessionToken({
    kind: 'admin',
    uid: matched.uid,
    sv: matched.session_version,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });
  setAuthCookie(req, res, ADMIN_COOKIE, token, 12 * 60 * 60 * 1000);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: matched.uid,
    actorName: matched.display_name,
    actorRole: matched.role,
    action: 'admin_login_success',
    targetCollection: 'adminUsers',
    targetId: matched.uid,
    summary: `ورود موفق ${matched.display_name} (${matched.username}) با نقش ${matched.role}`,
    createdAt: now,
  });

  return res.json({
    token,
    admin: {
      uid: matched.uid,
      username: matched.username,
      displayName: matched.display_name,
      role: matched.role,
      active: true,
    },
  });
});

app.post('/api/admin/change-password', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) {
    return res.status(401).json({ error: 'نشست مدیریتی معتبر نیست.' });
  }

  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 4 || newPassword.length > 128) {
    return res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.' });
  }

  const row = db.prepare('SELECT code_hash, session_version FROM admin_users WHERE uid = ?').get(admin.uid) as
    | { code_hash: string; session_version: number }
    | undefined;
  if (!row || !verifyAccessCode(currentPassword, row.code_hash)) {
    return res.status(401).json({ error: 'رمز عبور فعلی صحیح نیست.' });
  }

  const nextHash = hashAccessCode(newPassword);
  const nextSv = row.session_version + 1;
  const now = new Date().toISOString();
  db.prepare('UPDATE admin_users SET code_hash = ?, session_version = ?, updated_at = ? WHERE uid = ?').run(
    nextHash,
    nextSv,
    now,
    admin.uid
  );

  const token = signSessionToken({
    kind: 'admin',
    uid: admin.uid,
    sv: nextSv,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  });
  setAuthCookie(req, res, ADMIN_COOKIE, token, 12 * 60 * 60 * 1000);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'admin_own_password_changed',
    targetCollection: 'adminUsers',
    targetId: admin.uid,
    summary: `تغییر رمز عبور حساب شخصی توسط ${admin.displayName}`,
    createdAt: now,
  });

  return res.json({ ok: true, token });
});

app.get('/api/admin/me', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) {
    return res.status(401).json({ error: 'نشست مدیریتی معتبر نیست.' });
  }
  return res.json({ admin });
});

app.post('/api/admin/logout', (req, res) => {
  clearAuthCookie(req, res, ADMIN_COOKIE);
  return res.json({ ok: true });
});

// ============================================================================
// Admin Panel Routes (/admin)
// ============================================================================

app.get('/api/admin/dashboard', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const orders = listOrdersForAdmin(admin.role, admin.uid);
  const counts: Record<string, number> = {
    new_order: 0,
    needs_info: 0,
    awaiting_quote: 0,
    awaiting_payment: 0,
    in_design: 0,
    proof_ready: 0,
    revision_requested: 0,
    approved_for_print: 0,
    in_print: 0,
    ready_to_ship: 0,
    shipped: 0,
    completed: 0,
    cancelled: 0,
    urgent: 0,
    total: orders.length,
  };

  for (const o of orders) {
    counts[o.status] = (counts[o.status] || 0) + 1;
    if (o.isUrgentWedding && !['completed', 'cancelled', 'shipped'].includes(o.status)) {
      counts.urgent++;
    }
  }

  const notifications = listNotifications('admin');
  return res.json({ counts, unreadNotifications: notifications.filter((n) => !n.read).length });
});

app.get('/api/admin/orders', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const sku = typeof req.query.sku === 'string' ? req.query.sku.trim().toLowerCase() : '';
  const weddingDate = typeof req.query.weddingDate === 'string' ? req.query.weddingDate.trim() : '';

  let orders = listOrdersForAdmin(admin.role, admin.uid);
  if (statusFilter && statusFilter !== 'all') {
    orders = orders.filter((o) => o.status === statusFilter);
  }
  if (sku) {
    orders = orders.filter((o) => o.items.some((i) => i.sku.toLowerCase().includes(sku)));
  }
  if (weddingDate) {
    orders = orders.filter((o) => o.ceremonyInfo.weddingDateJalali.includes(weddingDate));
  }
  if (q) {
    orders = orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        o.ceremonyInfo.brideName.toLowerCase().includes(q) ||
        o.ceremonyInfo.groomName.toLowerCase().includes(q) ||
        o.items.some((i) => i.sku.toLowerCase().includes(q))
    );
  }

  return res.json({ orders });
});

app.get('/api/admin/orders/export/csv', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const orders = listOrdersForAdmin(admin.role, admin.uid);
  const esc = (v: string | number | null | undefined) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = [
    'شماره سفارش',
    'وضعیت سفارش',
    'وضعیت پرداخت',
    'نام مشتری',
    'موبایل مشتری',
    'عروس و داماد',
    'تاریخ مراسم',
    'کد کالاها',
    'مبلغ کل (تومان)',
    'تاریخ ثبت',
  ]
    .map(esc)
    .join(',');

  const lines = orders.map((o) =>
    [
      o.orderNumber,
      ORDER_STATUS_LABELS[o.status],
      o.paymentStatus,
      o.customerName,
      o.customerPhone,
      `${o.ceremonyInfo.brideName} و ${o.ceremonyInfo.groomName}`,
      o.ceremonyInfo.weddingDateJalali,
      o.items.map((i) => `${i.sku} (${i.quantity})`).join(' | '),
      o.totalAmount ?? 'نیازمند قیمت',
      o.createdAt,
    ]
      .map(esc)
      .join(',')
  );

  const csv = `\uFEFF${header}\n${lines.join('\n')}`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="orders-export.csv"');
  return res.send(csv);
});

app.get('/api/admin/orders/:id', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });
  if (admin.role === 'designer' && order.assignedDesignerUid !== admin.uid) {
    return res.status(403).json({ error: 'این سفارش به شما اختصاص داده نشده است.' });
  }
  return res.json({ order });
});

app.patch('/api/admin/orders/:id/assign', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || !['owner', 'production'].includes(admin.role)) {
    return res.status(403).json({ error: 'فقط مدیر یا مسئول تولید می‌تواند سفارش را ارجاع دهد.' });
  }

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });

  const designerUid = typeof req.body?.assignedDesignerUid === 'string' ? req.body.assignedDesignerUid.trim() : null;
  const productionUid =
    typeof req.body?.assignedProductionUid === 'string' ? req.body.assignedProductionUid.trim() : null;

  const admins = listAdminUsers();
  const designer = designerUid ? admins.find((a) => a.uid === designerUid && a.active) : null;
  const production = productionUid ? admins.find((a) => a.uid === productionUid && a.active) : null;

  order.assignedDesignerUid = designer ? designer.uid : null;
  order.assignedDesignerName = designer ? designer.displayName : null;
  order.assignedProductionUid = production ? production.uid : null;
  order.assignedProductionName = production ? production.displayName : null;
  order.updatedAt = new Date().toISOString();

  saveOrder(order);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'order_assigned',
    targetCollection: 'orders',
    targetId: order.id,
    summary: `ارجاع سفارش ${order.orderNumber} (طراح: ${order.assignedDesignerName || '—'}، تولید: ${order.assignedProductionName || '—'})`,
    createdAt: order.updatedAt,
  });

  return res.json({ order });
});

app.patch('/api/admin/orders/:id/quote', async (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به ثبت یا تغییر قیمت است.' });
  }

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });

  const totalAmount = Number(req.body?.totalAmount);
  const priceBreakdownNote = typeof req.body?.priceBreakdownNote === 'string' ? req.body.priceBreakdownNote.trim().slice(0, 600) : '';
  const customerMessage = typeof req.body?.customerMessage === 'string' ? req.body.customerMessage.trim().slice(0, 1000) : '';

  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    return res.status(400).json({ error: 'مبلغ نهایی معتبر به تومان وارد کنید.' });
  }

  const now = new Date().toISOString();
  order.totalAmount = Math.round(totalAmount);
  order.priceBreakdownNote = priceBreakdownNote || 'اعلام قیمت نهایی توسط مدیر فروشگاه';
  if (order.status === 'awaiting_quote' || order.status === 'new_order') {
    order.status = 'awaiting_payment';
    order.statusHistory.push({
      status: 'awaiting_payment',
      note: `قیمت نهایی (${order.totalAmount.toLocaleString('fa-IR')} تومان) اعلام شد.${customerMessage ? ` پیام: ${customerMessage}` : ''}`,
      actorUid: admin.uid,
      actorName: admin.displayName,
      actorRole: admin.role,
      timestamp: now,
    });
  }
  if (order.paymentStatus === 'quote_pending') {
    order.paymentStatus = 'unpaid';
  }
  if (customerMessage) {
    order.notes.push({
      id: `note_${crypto.randomBytes(6).toString('hex')}`,
      visibility: 'customer',
      authorUid: admin.uid,
      authorName: admin.displayName,
      authorRole: admin.role,
      message: customerMessage,
      createdAt: now,
    });
  }
  order.updatedAt = now;
  saveOrder(order);

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'customer',
    targetUid: order.customerUid,
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: `اعلام قیمت سفارش ${order.orderNumber}`,
    message: `قیمت نهایی سفارش شما ${order.totalAmount.toLocaleString('fa-IR')} تومان تعیین شد.`,
    channel: 'in_app',
    deliveryStatus: 'recorded',
    read: false,
    createdAt: now,
  });

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'order_price_updated',
    targetCollection: 'orders',
    targetId: order.id,
    summary: `ثبت قیمت نهایی ${order.totalAmount} تومان برای سفارش ${order.orderNumber}`,
    createdAt: now,
  });

  return res.json({ order });
});

app.patch('/api/admin/orders/:id/status', async (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });

  if (admin.role === 'designer' && order.assignedDesignerUid !== admin.uid) {
    return res.status(403).json({ error: 'این سفارش به شما اختصاص نیافته است.' });
  }

  const nextStatus = req.body?.status as OrderStatus;
  if (!nextStatus || !ORDER_STATUS_LABELS[nextStatus]) {
    return res.status(400).json({ error: 'وضعیت انتخاب‌شده معتبر نیست.' });
  }

  if (admin.role === 'designer' && !['in_design', 'proof_ready', 'needs_info'].includes(nextStatus)) {
    return res.status(403).json({ error: 'نقش طراح فقط مجاز به تغییر وضعیت‌های طراحی و ارسال پیش‌طرح است.' });
  }

  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
  const overrideReason = typeof req.body?.overrideReason === 'string' ? req.body.overrideReason.trim().slice(0, 500) : '';

  // Critical safeguard: order cannot enter print without customer proof approval unless owner explicitly logs overrideReason
  if (['in_print', 'ready_to_ship', 'shipped', 'completed'].includes(nextStatus) && !order.proofApprovedByCustomer) {
    if (admin.role !== 'owner') {
      return res.status(400).json({
        error: 'سفارش بدون تأیید طرح نهایی توسط مشتری نمی‌تواند وارد مرحله چاپ شود.',
      });
    }
    if (overrideReason.length < 6) {
      return res.status(400).json({
        error: 'مشتری هنوز طرح نهایی را تأیید نکرده است. برای ورود استثنایی به مرحله چاپ، ثبت دلیل صریح الزامی است.',
      });
    }
  }

  const nextPaymentStatus = req.body?.paymentStatus;
  if (nextPaymentStatus && admin.role === 'owner' && ['unpaid', 'quote_pending', 'paid', 'refunded'].includes(nextPaymentStatus)) {
    order.paymentStatus = nextPaymentStatus;
  }

  const now = new Date().toISOString();
  order.status = nextStatus;
  if (nextStatus === 'needs_info' && note) {
    order.customerInfoRequest = note;
  }
  order.statusHistory.push({
    status: nextStatus,
    note: note || `تغییر وضعیت به «${ORDER_STATUS_LABELS[nextStatus]}»`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    timestamp: now,
    overrideReason: overrideReason || undefined,
  });
  order.updatedAt = now;
  saveOrder(order);

  const ext = await dispatchOrderNotification(
    order.customerPhone,
    order.customerEmail,
    order.orderNumber,
    `وضعیت سفارش ${order.orderNumber} به «${ORDER_STATUS_LABELS[nextStatus]}» تغییر یافت.`
  );

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'customer',
    targetUid: order.customerUid,
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: `تغییر وضعیت سفارش ${order.orderNumber}`,
    message: `وضعیت سفارش شما به «${ORDER_STATUS_LABELS[nextStatus]}» به‌روزرسانی شد.${note ? ` (${note})` : ''}`,
    channel: ext.smsStatus === 'sent' ? 'sms' : 'in_app',
    deliveryStatus: ext.smsStatus === 'sent' ? 'sent' : 'recorded',
    read: false,
    createdAt: now,
  });

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: overrideReason ? 'order_status_override_print' : 'order_status_changed',
    targetCollection: 'orders',
    targetId: order.id,
    summary: `تغییر وضعیت سفارش ${order.orderNumber} به ${ORDER_STATUS_LABELS[nextStatus]}${
      overrideReason ? ` (دلیل استثنای چاپ: ${overrideReason})` : ''
    }`,
    createdAt: now,
  });

  return res.json({ order });
});

app.post('/api/admin/orders/:id/notes', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });
  if (admin.role === 'designer' && order.assignedDesignerUid !== admin.uid) {
    return res.status(403).json({ error: 'دسترسی مجاز نیست.' });
  }

  const visibility = req.body?.visibility === 'customer' ? 'customer' : 'internal';
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1500) : '';
  const requestInfo = Boolean(req.body?.requestInfo);

  if (!message) {
    return res.status(400).json({ error: 'متن یادداشت یا پیام را وارد کنید.' });
  }

  const now = new Date().toISOString();
  order.notes.push({
    id: `note_${crypto.randomBytes(6).toString('hex')}`,
    visibility,
    authorUid: admin.uid,
    authorName: admin.displayName,
    authorRole: admin.role,
    message,
    createdAt: now,
  });

  if (visibility === 'customer' && requestInfo) {
    order.customerInfoRequest = message;
    order.status = 'needs_info';
    order.statusHistory.push({
      status: 'needs_info',
      note: `درخواست تکمیل اطلاعات از مشتری: ${message}`,
      actorUid: admin.uid,
      actorName: admin.displayName,
      actorRole: admin.role,
      timestamp: now,
    });
  }

  if (visibility === 'customer') {
    createNotification({
      id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
      targetScope: 'customer',
      targetUid: order.customerUid,
      orderId: order.id,
      orderNumber: order.orderNumber,
      title: requestInfo
        ? `نیاز به تکمیل اطلاعات سفارش ${order.orderNumber}`
        : `پیام جدید درباره سفارش ${order.orderNumber}`,
      message,
      channel: 'in_app',
      deliveryStatus: 'recorded',
      read: false,
      createdAt: now,
    });
  }

  order.updatedAt = now;
  saveOrder(order);
  return res.json({ order });
});

app.post('/api/admin/orders/:id/proofs', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });
  if (admin.role === 'designer' && order.assignedDesignerUid !== admin.uid) {
    return res.status(403).json({ error: 'این سفارش به شما اختصاص داده نشده است.' });
  }

  const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
  const designerNote = typeof req.body?.designerNote === 'string' ? req.body.designerNote.trim().slice(0, 1000) : '';

  const fRow = db
    .prepare('SELECT id, original_name, mime_type FROM uploaded_files WHERE id = ?')
    .get(fileId) as { id: string; original_name: string; mime_type: string } | undefined;

  if (!fRow) {
    return res.status(400).json({ error: 'فایل نمونه طرح یافت نشد. ابتدا فایل را بارگذاری کنید.' });
  }

  db.prepare('UPDATE uploaded_files SET order_id = ? WHERE id = ?').run(order.id, fRow.id);

  const now = new Date().toISOString();
  const nextVersion = order.designVersions.length + 1;
  order.designVersions.push({
    version: nextVersion,
    fileId: fRow.id,
    fileName: fRow.original_name,
    fileUrl: `/api/uploads/${fRow.id}`,
    mimeType: fRow.mime_type,
    designerNote,
    uploadedByUid: admin.uid,
    uploadedByName: admin.displayName,
    uploadedAt: now,
    customerDecision: 'pending',
  });

  order.proofApprovedByCustomer = false;
  order.status = 'proof_ready';
  order.statusHistory.push({
    status: 'proof_ready',
    note: `نسخه ${nextVersion} طرح برای تأیید مشتری ارسال شد.${designerNote ? ` (${designerNote})` : ''}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    timestamp: now,
  });
  order.updatedAt = now;
  saveOrder(order);

  createNotification({
    id: `ntf_${crypto.randomBytes(8).toString('hex')}`,
    targetScope: 'customer',
    targetUid: order.customerUid,
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: `پیش‌طرح جدید آماده تأیید (${order.orderNumber})`,
    message: `نسخه ${nextVersion} نمونه طراحی کارت شما آماده بررسی و تأیید است.`,
    channel: 'in_app',
    deliveryStatus: 'recorded',
    read: false,
    createdAt: now,
  });

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'design_proof_uploaded',
    targetCollection: 'orders',
    targetId: order.id,
    summary: `بارگذاری نسخه ${nextVersion} طرح برای سفارش ${order.orderNumber}`,
    createdAt: now,
  });

  return res.json({ order });
});

app.post('/api/admin/orders/:id/ai-brief', async (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });

  const order = getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'سفارش یافت نشد.' });
  if (admin.role === 'designer' && order.assignedDesignerUid !== admin.uid) {
    return res.status(403).json({ error: 'دسترسی مجاز نیست.' });
  }

  try {
    const brief = await generateInternalDesignBrief(order);
    order.aiInternalBrief = brief;
    order.updatedAt = new Date().toISOString();
    saveOrder(order);
    return res.json({ brief });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'GEMINI_NOT_CONFIGURED') {
      return res.status(503).json({
        error: 'سرویس Gemini روی سرور تنظیم نشده است. این قابلیت اختیاری است و متن سفارش به‌صورت کامل در دسترس طراح قرار دارد.',
      });
    }
    return res.status(502).json({ error: 'تولید خلاصه داخلی با خطا مواجه شد.' });
  }
});

// ============================================================================
// Admin Product, Staff, Settings, Notifications, Audit Logs
// ============================================================================

app.get('/api/admin/products', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  return res.json({ products: listProducts(true) });
});

app.post('/api/admin/products', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به افزودن محصول است.' });
  }

  const body = req.body || {};
  const sku = String(body.sku || '')
    .trim()
    .toUpperCase();
  const name = String(body.name || '').trim();
  const category = String(body.category || '').trim();
  const description = String(body.description || '').trim();
  const pricingMode = body.pricingMode === 'quote_required' ? 'quote_required' : 'fixed';
  const unitPrice = pricingMode === 'fixed' ? Number(body.unitPrice) : null;
  const minOrderQty = Math.floor(Number(body.minOrderQty) || 50);
  const estimatedPrepDays = Math.floor(Number(body.estimatedPrepDays) || 10);

  if (!/^[A-Z0-9\-]{2,40}$/.test(sku)) {
    return res.status(400).json({ error: 'کد کالا (SKU) باید با حروف بزرگ انگلیسی، عدد یا خط تیره باشد (مثل KAB-501).' });
  }
  if (getProductBySku(sku)) {
    return res.status(409).json({ error: 'این کد کالا (SKU) قبلاً ثبت شده است.' });
  }
  if (name.length < 2 || category.length < 2) {
    return res.status(400).json({ error: 'نام محصول و دسته‌بندی الزامی است.' });
  }
  if (pricingMode === 'fixed' && (!Number.isFinite(unitPrice) || (unitPrice ?? -1) < 0)) {
    return res.status(400).json({ error: 'برای قیمت ثابت، مبلغ معتبر به تومان وارد کنید.' });
  }

  const now = new Date().toISOString();
  const product: Product = {
    id: `prod_${crypto.randomBytes(8).toString('hex')}`,
    sku,
    name,
    category,
    description,
    pricingMode,
    unitPrice,
    minOrderQty: Math.max(1, minOrderQty),
    estimatedPrepDays: Math.max(1, estimatedPrepDays),
    images: Array.isArray(body.images) ? body.images.filter((i: unknown) => typeof i === 'string').slice(0, 8) : [],
    options: Array.isArray(body.options) ? body.options.slice(0, 20) : [],
    active: body.active !== false,
    isDemoSample: Boolean(body.isDemoSample),
    createdAt: now,
    updatedAt: now,
  };

  saveProduct(product);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'product_created',
    targetCollection: 'products',
    targetId: product.id,
    summary: `ایجاد محصول ${product.name} (${product.sku})`,
    createdAt: now,
  });

  return res.status(201).json({ product });
});

app.put('/api/admin/products/:id', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به ویرایش محصول است.' });
  }

  const existing = getProductById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'محصول یافت نشد.' });

  const body = req.body || {};
  const sku = String(body.sku || existing.sku)
    .trim()
    .toUpperCase();
  const skuOwner = getProductBySku(sku);
  if (skuOwner && skuOwner.id !== existing.id) {
    return res.status(409).json({ error: 'کد کالای واردشده متعلق به محصول دیگری است.' });
  }

  const pricingMode = body.pricingMode === 'quote_required' ? 'quote_required' : 'fixed';
  const unitPrice = pricingMode === 'fixed' ? Number(body.unitPrice) : null;
  if (pricingMode === 'fixed' && (!Number.isFinite(unitPrice) || (unitPrice ?? -1) < 0)) {
    return res.status(400).json({ error: 'قیمت ثابت معتبر نیست.' });
  }

  const now = new Date().toISOString();
  const updated: Product = {
    ...existing,
    sku,
    name: String(body.name || existing.name).trim(),
    category: String(body.category || existing.category).trim(),
    description: String(body.description ?? existing.description).trim(),
    pricingMode,
    unitPrice,
    minOrderQty: Math.max(1, Math.floor(Number(body.minOrderQty) || existing.minOrderQty)),
    estimatedPrepDays: Math.max(1, Math.floor(Number(body.estimatedPrepDays) || existing.estimatedPrepDays)),
    images: Array.isArray(body.images) ? body.images.filter((i: unknown) => typeof i === 'string').slice(0, 8) : existing.images,
    options: Array.isArray(body.options) ? body.options.slice(0, 20) : existing.options,
    active: typeof body.active === 'boolean' ? body.active : existing.active,
    isDemoSample: typeof body.isDemoSample === 'boolean' ? body.isDemoSample : existing.isDemoSample,
    updatedAt: now,
  };

  saveProduct(updated);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'product_updated',
    targetCollection: 'products',
    targetId: updated.id,
    summary: `ویرایش محصول ${updated.name} (${updated.sku})`,
    createdAt: now,
  });

  return res.json({ product: updated });
});

app.get('/api/admin/staff', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  return res.json({ staff: listAdminUsers() });
});

app.post('/api/admin/staff', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک می‌تواند مدیر یا همکار جدید ایجاد کند.' });
  }

  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 120) : '';
  const username = typeof req.body?.username === 'string' ? normalizeUsername(req.body.username) : null;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role as AdminRole;
  const active = req.body?.active !== false;

  if (displayName.length < 2 || !['owner', 'designer', 'production'].includes(role)) {
    return res.status(400).json({ error: 'نام نمایشی و نقش معتبر وارد کنید.' });
  }
  if (!username) {
    return res.status(400).json({ error: 'نام کاربری باید ۳ تا ۴۰ کاراکتر انگلیسی (حروف، اعداد، نقطه، خط تیره یا زیرخط) باشد.' });
  }
  if (password.length < 4 || password.length > 128) {
    return res.status(400).json({ error: 'رمز عبور باید حداقل ۴ کاراکتر باشد.' });
  }

  const existing = db.prepare('SELECT uid FROM admin_users WHERE LOWER(username) = ?').get(username) as
    | { uid: string }
    | undefined;
  if (existing) {
    return res.status(409).json({ error: 'این نام کاربری قبلاً برای همکار یا مدیر دیگری ثبت شده است.' });
  }

  const uid = `adm_${crypto.randomBytes(6).toString('hex')}`;
  const passwordHash = hashAccessCode(password);
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO admin_users (uid, username, display_name, role, code_hash, active, session_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)'
  ).run(uid, username, displayName, role, passwordHash, active ? 1 : 0, now, now);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'admin_user_created',
    targetCollection: 'adminUsers',
    targetId: uid,
    summary: `ایجاد حساب مدیریتی ${displayName} (${username}) با نقش ${role} — وضعیت: ${active ? 'فعال' : 'غیرفعال'}`,
    createdAt: now,
  });

  return res.status(201).json({
    staffMember: { uid, username, displayName, role, active, createdAt: now, updatedAt: now, lastLoginAt: null },
  });
});

app.patch('/api/admin/staff/:uid', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به ویرایش حساب مدیران است.' });
  }

  const row = db
    .prepare('SELECT uid, username, display_name, role, code_hash, active, session_version, created_at, last_login_at FROM admin_users WHERE uid = ?')
    .get(req.params.uid) as
    | {
        uid: string;
        username: string;
        display_name: string;
        role: AdminRole;
        code_hash: string;
        active: number;
        session_version: number;
        created_at: string;
        last_login_at: string | null;
      }
    | undefined;
  if (!row) return res.status(404).json({ error: 'کاربر مدیریتی یافت نشد.' });

  const nextDisplayName =
    typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2
      ? req.body.displayName.trim().slice(0, 120)
      : row.display_name;

  let nextUsername = row.username;
  if (typeof req.body?.username === 'string' && req.body.username.trim().length > 0) {
    const normalized = normalizeUsername(req.body.username);
    if (!normalized) {
      return res.status(400).json({ error: 'نام کاربری باید ۳ تا ۴۰ کاراکتر انگلیسی (حروف، اعداد، نقطه، خط تیره یا زیرخط) باشد.' });
    }
    const conflict = db
      .prepare('SELECT uid FROM admin_users WHERE LOWER(username) = ? AND uid != ?')
      .get(normalized, row.uid) as { uid: string } | undefined;
    if (conflict) {
      return res.status(409).json({ error: 'این نام کاربری قبلاً استفاده شده است.' });
    }
    nextUsername = normalized;
  }

  const nextRole =
    typeof req.body?.role === 'string' && ['owner', 'designer', 'production'].includes(req.body.role)
      ? (req.body.role as AdminRole)
      : row.role;

  const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : row.active === 1;

  if (row.uid === admin.uid && !nextActive) {
    return res.status(400).json({ error: 'نمی‌توانید حساب فعال خودتان را غیرفعال کنید.' });
  }
  if (row.uid === admin.uid && nextRole !== 'owner') {
    return res.status(400).json({ error: 'نمی‌توانید نقش مالک را از حساب خودتان بردارید.' });
  }

  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  let nextHash = row.code_hash;
  if (newPassword.length > 0) {
    if (newPassword.length < 4 || newPassword.length > 128) {
      return res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.' });
    }
    nextHash = hashAccessCode(newPassword);
  }

  const bumpSession =
    newPassword.length > 0 || nextRole !== row.role || nextActive !== (row.active === 1) || nextUsername !== row.username;
  const nextSv = bumpSession ? row.session_version + 1 : row.session_version;
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE admin_users SET username = ?, display_name = ?, role = ?, code_hash = ?, active = ?, session_version = ?, updated_at = ? WHERE uid = ?'
  ).run(nextUsername, nextDisplayName, nextRole, nextHash, nextActive ? 1 : 0, nextSv, now, row.uid);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'admin_user_updated',
    targetCollection: 'adminUsers',
    targetId: row.uid,
    summary: `به‌روزرسانی اطلاعات/رمز عبور ${nextDisplayName} (${nextUsername}) — وضعیت: ${nextActive ? 'فعال' : 'غیرفعال'}`,
    createdAt: now,
  });

  return res.json({
    staffMember: {
      uid: row.uid,
      username: nextUsername,
      displayName: nextDisplayName,
      role: nextRole,
      active: nextActive,
      createdAt: row.created_at,
      updatedAt: now,
      lastLoginAt: row.last_login_at,
    },
  });
});

app.patch('/api/admin/staff/:uid/toggle', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز است.' });
  }
  if (req.params.uid === admin.uid) {
    return res.status(400).json({ error: 'نمی‌توانید حساب فعال خودتان را غیرفعال کنید.' });
  }

  const row = db
    .prepare('SELECT uid, display_name, active FROM admin_users WHERE uid = ?')
    .get(req.params.uid) as { uid: string; display_name: string; active: number } | undefined;
  if (!row) return res.status(404).json({ error: 'کاربر مدیریتی یافت نشد.' });

  const nextActive = row.active === 1 ? 0 : 1;
  const now = new Date().toISOString();
  db.prepare('UPDATE admin_users SET active = ?, session_version = session_version + 1, updated_at = ? WHERE uid = ?').run(
    nextActive,
    now,
    row.uid
  );

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: nextActive ? 'admin_user_enabled' : 'admin_user_disabled',
    targetCollection: 'adminUsers',
    targetId: row.uid,
    summary: `${nextActive ? 'فعال‌سازی' : 'غیرفعال‌سازی'} دسترسی ${row.display_name}`,
    createdAt: now,
  });

  return res.json({ ok: true, active: nextActive === 1 });
});

app.get('/api/admin/settings', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  return res.json(getSettings());
});

app.put('/api/admin/settings', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به تغییر تنظیمات است.' });
  }

  const current = getSettings();
  const body = req.body || {};
  const requiredFormFields = Array.isArray(body.requiredFormFields)
    ? body.requiredFormFields.filter((f: unknown) => typeof f === 'string' && f in FORM_FIELD_LABELS)
    : current.requiredFormFields;

  const updated: StoreSettings = {
    storeName: typeof body.storeName === 'string' && body.storeName.trim() ? body.storeName.trim().slice(0, 120) : current.storeName,
    urgentDaysThreshold: Math.max(1, Math.min(90, Math.floor(Number(body.urgentDaysThreshold) || current.urgentDaysThreshold))),
    requiredFormFields,
    updatedAt: new Date().toISOString(),
  };
  saveSettings(updated);

  appendAuditLog({
    id: `aud_${crypto.randomBytes(8).toString('hex')}`,
    actorUid: admin.uid,
    actorName: admin.displayName,
    actorRole: admin.role,
    action: 'settings_updated',
    targetCollection: 'settings',
    targetId: 'default',
    summary: 'به‌روزرسانی تنظیمات فیلدهای اجباری و آستانه هشدار زمان مراسم',
    createdAt: updated.updatedAt,
  });

  return res.json(updated);
});

app.get('/api/admin/notifications', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  return res.json({ notifications: listNotifications('admin') });
});

app.post('/api/admin/notifications/:id/read', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin) return res.status(401).json({ error: 'دسترسی غیرمجاز.' });
  return res.json({ ok: markNotificationRead(req.params.id, 'admin') });
});

app.get('/api/admin/audit-logs', (req, res) => {
  const admin = getAdminFromRequest(req);
  if (!admin || admin.role !== 'owner') {
    return res.status(403).json({ error: 'فقط مدیر/مالک مجاز به مشاهده گزارش امنیتی است.' });
  }
  return res.json({ logs: listAuditLogs(200) });
});

// ============================================================================
// Vite / Static Frontend Serving
// ============================================================================

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'مسیر API یافت نشد.' });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        port: PORT,
        middlewareMode: { server: httpServer },
        hmr: isHmrDisabled ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
