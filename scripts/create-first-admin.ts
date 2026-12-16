import crypto from 'node:crypto';
import { db } from '../server/db.ts';
import { hashAccessCode, normalizeUsername } from '../server/auth.ts';

const username = normalizeUsername(process.argv[2] || '');
const password = process.argv[3] || '';
const displayName = process.argv[4]?.trim() || 'مدیر فروشگاه';

if (!username || password.length < 4) {
  console.error('نحوه استفاده: npx tsx scripts/create-first-admin.ts <username> <password> [displayName]');
  process.exit(1);
}

const existing = db.prepare('SELECT uid FROM admin_users WHERE LOWER(username) = ?').get(username);
if (existing) {
  console.error(`نام کاربری "${username}" قبلاً ثبت شده است.`);
  process.exit(1);
}

const uid = `adm_${crypto.randomBytes(6).toString('hex')}`;
const passwordHash = hashAccessCode(password);
const now = new Date().toISOString();

db.prepare(
  'INSERT INTO admin_users (uid, username, display_name, role, code_hash, active, session_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)'
).run(uid, username, displayName, 'owner', passwordHash, now, now);

console.log(`مدیر "${displayName}" با نام کاربری "${username}" ایجاد و فعال شد.`);
