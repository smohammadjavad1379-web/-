import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AdminUserRecord,
  AuditLogEntry,
  NotificationItem,
  Order,
  Product,
  StoreSettings,
} from '../src/types.ts';

function hashPasswordScrypt(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export const db = new DatabaseSync(path.join(DATA_DIR, 'store.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    data TEXT NOT NULL,
    active INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    phone TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL DEFAULT '',
    phone_verified INTEGER NOT NULL DEFAULT 1,
    auth_provider TEXT NOT NULL DEFAULT 'password',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    uid TEXT PRIMARY KEY,
    username TEXT,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    session_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS otp_challenges (
    id TEXT PRIMARY KEY,
    phone_hash TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    order_number TEXT UNIQUE NOT NULL,
    customer_uid TEXT NOT NULL,
    assigned_designer_uid TEXT,
    status TEXT NOT NULL,
    wedding_date_jalali TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    target_scope TEXT NOT NULL,
    target_uid TEXT NOT NULL,
    order_id TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_uid TEXT NOT NULL,
    action TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS idempotency_keys (
    key TEXT PRIMARY KEY,
    customer_uid TEXT NOT NULL,
    order_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS uploaded_files (
    id TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL,
    order_id TEXT,
    scope TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS carts (
    cart_id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rate_limits (
    bucket TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at INTEGER NOT NULL
  );
`);

function runSchemaMigrations() {
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'password_hash')) {
    db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';");
  }

  const adminCols = db.prepare('PRAGMA table_info(admin_users)').all() as Array<{ name: string }>;
  if (!adminCols.some((c) => c.name === 'username')) {
    db.exec('ALTER TABLE admin_users ADD COLUMN username TEXT;');
  }

  const unnamedAdmins = db
    .prepare("SELECT uid FROM admin_users WHERE username IS NULL OR TRIM(username) = '' ORDER BY created_at ASC")
    .all() as Array<{ uid: string }>;
  for (const row of unnamedAdmins) {
    const adminTaken = db.prepare("SELECT uid FROM admin_users WHERE LOWER(username) = 'admin'").get();
    const fallbackUsername = !adminTaken ? 'admin' : row.uid.toLowerCase();
    db.prepare('UPDATE admin_users SET username = ? WHERE uid = ?').run(fallbackUsername, row.uid);
  }

  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_username ON admin_users(LOWER(username));');
}

runSchemaMigrations();

export function seedInitialData() {
  const now = new Date().toISOString();

  const adminCountRow = db.prepare('SELECT COUNT(*) AS count FROM admin_users').get() as { count: number };
  if (adminCountRow.count === 0) {
    const defaultAdminPassword = process.env.ADMIN_DEFAULT_PASSWORD?.trim() || 'admin';
    db.prepare(
      'INSERT INTO admin_users (uid, username, display_name, role, code_hash, active, session_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, 1, ?, ?)'
    ).run(
      'adm_owner_default',
      'admin',
      'مدیر کل فروشگاه',
      'owner',
      hashPasswordScrypt(defaultAdminPassword),
      now,
      now
    );
  }

  const productCountRow = db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number };
  if (productCountRow.count === 0) {
    const sampleProducts: Product[] = [
      {
        id: 'prod_velvet_emerald',
        sku: 'KAB-VEL-101',
        name: 'کارت عروسی مخمل زمردی و قاب طلاکوب',
        category: 'مخمل و لوکس',
        description:
          'نمونه آزمایشی جهت بررسی رابط کاربری — پاکت مخمل جیر سبز تیره با مهر موم برنجی و کارت داخلی کتان ۳۰۰ گرم عاجی همراه با حاشیه طلاکوب ظریف.',
        pricingMode: 'fixed',
        unitPrice: 95000,
        minOrderQty: 50,
        estimatedPrepDays: 12,
        images: ['/src/assets/images/card_emerald_gold_1797433824689.jpg'],
        options: [
          {
            id: 'paper',
            name: 'نوع کاغذ داخلی',
            required: true,
            choices: [
              { label: 'کتان عاجی ۳۰۰ گرم', priceDelta: 0 },
              { label: 'فابریانو بافت‌دار ایتالیایی', priceDelta: 12000 },
            ],
          },
          {
            id: 'seal',
            name: 'بسته‌بندی و مهر موم',
            required: true,
            choices: [
              { label: 'مهر موم طلایی با طرح برگ', priceDelta: 0 },
              { label: 'مهر موم اختصاصی با حروف اول نام عروس و داماد', priceDelta: 15000 },
            ],
          },
          {
            id: 'size',
            name: 'ابعاد کارت',
            required: true,
            choices: [
              { label: 'استاندارد ۱۵×۲۱ سانتی‌متر', priceDelta: 0 },
              { label: 'بزرگ ۱۷×۲۴ سانتی‌متر', priceDelta: 9000 },
            ],
          },
        ],
        active: true,
        isDemoSample: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prod_ivory_floral',
        sku: 'KAB-COT-204',
        name: 'کارت کتان عاجی برجسته با پاکت صورتی ملایم',
        category: 'کتان و برجسته',
        description:
          'نمونه آزمایشی جهت بررسی رابط کاربری — کارت دست‌ساز کتان عاجی با حاشیه گل‌برگ برجسته (لترپرس) و پاکت صورتی ملایم همراه با نخ کنفی و مهر موم.',
        pricingMode: 'fixed',
        unitPrice: 78000,
        minOrderQty: 50,
        estimatedPrepDays: 10,
        images: ['/src/assets/images/card_ivory_floral_1797433828230.jpg'],
        options: [
          {
            id: 'envelope',
            name: 'رنگ پاکت',
            required: true,
            choices: [
              { label: 'صورتی ملایم پودری', priceDelta: 0 },
              { label: 'عاجی گرم کلاسیک', priceDelta: 0 },
              { label: 'سبز یشمی تیره', priceDelta: 5000 },
            ],
          },
          {
            id: 'print',
            name: 'نوع چاپ متن',
            required: true,
            choices: [
              { label: 'چاپ دیجیتال مخملی', priceDelta: 0 },
              { label: 'طلاکوب یا مس‌کوب حرارتی', priceDelta: 18000 },
            ],
          },
        ],
        active: true,
        isDemoSample: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prod_acrylic_arch',
        sku: 'KAB-ACR-309',
        name: 'کارت پلکسی مات طلاکوب با پاکت لنین',
        category: 'پلکسی و مدرن',
        description:
          'نمونه آزمایشی جهت بررسی رابط کاربری — کارت شفاف/مات پلکسی گلس با قوس هندسی طلایی و پاکت لنین کرم. به‌دلیل سفارشی‌بودن ضخامت و برش لیزری، قیمت پس از بررسی اعلام می‌شود.',
        pricingMode: 'quote_required',
        unitPrice: null,
        minOrderQty: 30,
        estimatedPrepDays: 15,
        images: ['/src/assets/images/card_acrylic_luxury_1797433828208.jpg'],
        options: [
          {
            id: 'acrylic',
            name: 'جنس و ضخامت پلکسی',
            required: true,
            choices: [
              { label: 'مات یخی ۲ میلی‌متر', priceDelta: 0 },
              { label: 'شفاف کریستالی ۳ میلی‌متر', priceDelta: 0 },
            ],
          },
          {
            id: 'envelope_color',
            name: 'پاکت همراه',
            required: true,
            choices: [
              { label: 'لنین کرم با آستر طلایی', priceDelta: 0 },
              { label: 'مخمل سبز تیره', priceDelta: 0 },
            ],
          },
        ],
        active: true,
        isDemoSample: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prod_linen_gatefold',
        sku: 'KAB-LIN-412',
        name: 'کارت سه‌لت لنین کرم لبه‌طلایی با روبان سبز',
        category: 'سه‌لت و مینیمال',
        description:
          'نمونه آزمایشی جهت بررسی رابط کاربری — طراحی دو لنگه (گیت‌فولد) با لبه ورق‌طلا و روبان ساتن سبز تیره؛ مناسب متن‌های دوزبانه یا شعر بلند.',
        pricingMode: 'fixed',
        unitPrice: 64000,
        minOrderQty: 100,
        estimatedPrepDays: 9,
        images: ['/src/assets/images/card_minimal_linen_1797433827777.jpg'],
        options: [
          {
            id: 'ribbon',
            name: 'رنگ روبان ساتن',
            required: true,
            choices: [
              { label: 'سبز تیره زمردی', priceDelta: 0 },
              { label: 'صورتی چرک ملایم', priceDelta: 0 },
              { label: 'طلایی شامپاینی', priceDelta: 3000 },
            ],
          },
          {
            id: 'edge',
            name: 'حاشیه کارت',
            required: true,
            choices: [
              { label: 'برش صاف کلاسیک', priceDelta: 0 },
              { label: 'دکله‌دار دستی با ورق طلا', priceDelta: 14000 },
            ],
          },
        ],
        active: true,
        isDemoSample: true,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const insertProd = db.prepare(
      'INSERT INTO products (id, sku, data, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const p of sampleProducts) {
      insertProd.run(p.id, p.sku, JSON.stringify(p), p.active ? 1 : 0, p.createdAt, p.updatedAt);
    }
  }

  const settingsRow = db.prepare("SELECT id FROM settings WHERE id = 'default'").get();
  if (!settingsRow) {
    const defaultSettings: StoreSettings = {
      storeName: 'کارت عروسی برتر',
      urgentDaysThreshold: 14,
      requiredFormFields: [
        'customerName',
        'brideName',
        'groomName',
        'hostsName',
        'weddingDateJalali',
        'ceremonyTime',
        'venueName',
        'venueAddress',
        'frontText',
        'insideText',
        'recipientName',
        'recipientPhone',
        'deliveryAddress',
      ],
      updatedAt: now,
    };
    db.prepare('INSERT INTO settings (id, data, updated_at) VALUES (?, ?, ?)').run(
      'default',
      JSON.stringify(defaultSettings),
      now
    );
  }
}

export function getSettings(): StoreSettings {
  const row = db.prepare("SELECT data FROM settings WHERE id = 'default'").get() as { data: string } | undefined;
  if (!row) {
    seedInitialData();
    return getSettings();
  }
  return JSON.parse(row.data) as StoreSettings;
}

export function saveSettings(settings: StoreSettings): void {
  db.prepare('UPDATE settings SET data = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(settings),
    settings.updatedAt,
    'default'
  );
}

export function listProducts(includeInactive = false): Product[] {
  const rows = (
    includeInactive
      ? db.prepare('SELECT data FROM products ORDER BY created_at DESC').all()
      : db.prepare('SELECT data FROM products WHERE active = 1 ORDER BY created_at DESC').all()
  ) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as Product);
}

export function getProductById(id: string): Product | null {
  const row = db.prepare('SELECT data FROM products WHERE id = ?').get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as Product) : null;
}

export function getProductBySku(sku: string): Product | null {
  const row = db.prepare('SELECT data FROM products WHERE sku = ?').get(sku.toUpperCase()) as
    | { data: string }
    | undefined;
  return row ? (JSON.parse(row.data) as Product) : null;
}

export function saveProduct(product: Product): void {
  db.prepare(
    `INSERT INTO products (id, sku, data, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET sku = excluded.sku, data = excluded.data, active = excluded.active, updated_at = excluded.updated_at`
  ).run(product.id, product.sku, JSON.stringify(product), product.active ? 1 : 0, product.createdAt, product.updatedAt);
}

export function getOrderById(id: string): Order | null {
  const row = db.prepare('SELECT data FROM orders WHERE id = ?').get(id) as { data: string } | undefined;
  return row ? (JSON.parse(row.data) as Order) : null;
}

export function listOrdersByCustomer(customerUid: string): Order[] {
  const rows = db
    .prepare('SELECT data FROM orders WHERE customer_uid = ? ORDER BY created_at DESC LIMIT 100')
    .all(customerUid) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as Order);
}

export function listOrdersForAdmin(role: string, adminUid: string): Order[] {
  if (role === 'designer') {
    const rows = db
      .prepare('SELECT data FROM orders WHERE assigned_designer_uid = ? ORDER BY created_at DESC LIMIT 200')
      .all(adminUid) as Array<{ data: string }>;
    return rows.map((r) => JSON.parse(r.data) as Order);
  }
  const rows = db.prepare('SELECT data FROM orders ORDER BY created_at DESC LIMIT 300').all() as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as Order);
}

export function saveOrder(order: Order): void {
  db.prepare(
    `INSERT INTO orders (id, order_number, customer_uid, assigned_designer_uid, status, wedding_date_jalali, data, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       assigned_designer_uid = excluded.assigned_designer_uid,
       status = excluded.status,
       wedding_date_jalali = excluded.wedding_date_jalali,
       data = excluded.data,
       updated_at = excluded.updated_at`
  ).run(
    order.id,
    order.orderNumber,
    order.customerUid,
    order.assignedDesignerUid,
    order.status,
    order.ceremonyInfo.weddingDateJalali,
    JSON.stringify(order),
    order.createdAt,
    order.updatedAt
  );
}

export function createNotification(n: NotificationItem): void {
  db.prepare(
    'INSERT INTO notifications (id, target_scope, target_uid, order_id, is_read, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(n.id, n.targetScope, n.targetUid, n.orderId, n.read ? 1 : 0, JSON.stringify(n), n.createdAt);
}

export function listNotifications(scope: 'admin' | 'customer', targetUid?: string): NotificationItem[] {
  const rows = (
    scope === 'admin'
      ? db.prepare("SELECT data FROM notifications WHERE target_scope = 'admin' ORDER BY created_at DESC LIMIT 100").all()
      : db
          .prepare("SELECT data FROM notifications WHERE target_scope = 'customer' AND target_uid = ? ORDER BY created_at DESC LIMIT 100")
          .all(targetUid ?? '')
  ) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as NotificationItem);
}

export function markNotificationRead(id: string, scope: 'admin' | 'customer', targetUid?: string): boolean {
  const row = db.prepare('SELECT data, target_scope, target_uid FROM notifications WHERE id = ?').get(id) as
    | { data: string; target_scope: string; target_uid: string }
    | undefined;
  if (!row) return false;
  if (row.target_scope !== scope) return false;
  if (scope === 'customer' && row.target_uid !== targetUid) return false;
  const item = JSON.parse(row.data) as NotificationItem;
  item.read = true;
  db.prepare('UPDATE notifications SET is_read = 1, data = ? WHERE id = ?').run(JSON.stringify(item), id);
  return true;
}

export function appendAuditLog(entry: AuditLogEntry): void {
  db.prepare('INSERT INTO audit_logs (id, actor_uid, action, data, created_at) VALUES (?, ?, ?, ?, ?)').run(
    entry.id,
    entry.actorUid,
    entry.action,
    JSON.stringify(entry),
    entry.createdAt
  );
}

export function listAuditLogs(limit = 150): AuditLogEntry[] {
  const rows = db
    .prepare('SELECT data FROM audit_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{ data: string }>;
  return rows.map((r) => JSON.parse(r.data) as AuditLogEntry);
}

export function listAdminUsers(): AdminUserRecord[] {
  const rows = db
    .prepare('SELECT uid, username, display_name, role, active, created_at, updated_at, last_login_at FROM admin_users ORDER BY created_at ASC')
    .all() as Array<{
    uid: string;
    username: string | null;
    display_name: string;
    role: 'owner' | 'designer' | 'production';
    active: number;
    created_at: string;
    updated_at: string;
    last_login_at: string | null;
  }>;
  return rows.map((r) => ({
    uid: r.uid,
    username: r.username || '',
    displayName: r.display_name,
    role: r.role,
    active: r.active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    lastLoginAt: r.last_login_at,
  }));
}

seedInitialData();
