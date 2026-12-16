import type {
  AdminSession,
  AdminUserRecord,
  AuditLogEntry,
  CartItem,
  NotificationItem,
  Order,
  OrderAttachment,
  OrderStatus,
  PaymentStatus,
  Product,
  StoreSettings,
  SystemIntegrationStatus,
  UserSession,
} from '../types.ts';

let customerMemoryToken: string | null = null;
let adminMemoryToken: string | null = null;

export function setCustomerMemoryToken(token: string | null) {
  customerMemoryToken = token;
}

export function setAdminMemoryToken(token: string | null) {
  adminMemoryToken = token;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (customerMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${customerMemoryToken}`);
  }
  if (adminMemoryToken && !headers.has('X-Admin-Authorization')) {
    headers.set('X-Admin-Authorization', `Bearer ${adminMemoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');

  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `خطای ارتباط با سرور (${res.status})`;
    const err = new Error(errMsg) as Error & { code?: string; status?: number };
    if (typeof data === 'object' && data && 'code' in data) {
      err.code = String((data as { code: unknown }).code);
    }
    err.status = res.status;
    throw err;
  }

  if (!isJson || !data || typeof data !== 'object') {
    throw new Error('پاسخ نامعتبر از سرور دریافت شد. لطفاً دوباره تلاش کنید.');
  }

  return data as T;
}

export const api = {
  getSystemStatus: () => apiFetch<SystemIntegrationStatus>('/api/system/status'),
  getSettings: () => apiFetch<StoreSettings>('/api/settings'),

  getProducts: (params?: { sku?: string; category?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.sku) sp.set('sku', params.sku);
    if (params?.category) sp.set('category', params.category);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return apiFetch<{ products: Product[] }>(`/api/products${qs ? `?${qs}` : ''}`);
  },
  getProduct: (idOrSku: string) => apiFetch<{ product: Product }>(`/api/products/${encodeURIComponent(idOrSku)}`),

  getCart: () => apiFetch<{ items: CartItem[] }>('/api/cart'),
  saveCart: (items: CartItem[]) =>
    apiFetch<{ items: CartItem[] }>('/api/cart', {
      method: 'PUT',
      body: JSON.stringify({ items }),
    }),

  // Customer auth (mobile phone + password)
  registerCustomer: (phone: string, password: string, fullName?: string) =>
    apiFetch<{ token: string; user: UserSession }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone, password, fullName }),
    }),
  loginCustomer: (phone: string, password: string) =>
    apiFetch<{ token: string; user: UserSession }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    }),
  changeCustomerPassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  loginWithFirebasePhone: (idToken: string) =>
    apiFetch<{ token: string; user: UserSession }>('/api/auth/firebase-phone', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),
  loginWithFirebaseGoogle: (idToken: string, phone: string) =>
    apiFetch<{ token: string; user: UserSession }>('/api/auth/firebase-google', {
      method: 'POST',
      body: JSON.stringify({ idToken, phone }),
    }),
  getMe: () => apiFetch<{ user: UserSession }>('/api/auth/me'),
  updateMe: (fullName: string, email: string) =>
    apiFetch<{ user: UserSession }>('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify({ fullName, email }),
    }),
  logoutCustomer: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // File upload
  uploadFile: (file: File, scope: 'customer_ref' | 'proof' = 'customer_ref', orderId?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('scope', scope);
    if (orderId) fd.append('orderId', orderId);
    return apiFetch<{ attachment: OrderAttachment }>('/api/uploads', {
      method: 'POST',
      body: fd,
    });
  },

  // Customer orders
  createOrder: (payload: unknown, idempotencyKey: string) =>
    apiFetch<{ order: Order }>('/api/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    }),
  getMyOrders: () => apiFetch<{ orders: Order[] }>('/api/orders'),
  getMyOrder: (id: string) => apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`),
  replyToOrder: (id: string, reply: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    }),
  submitProofDecision: (id: string, decision: 'approved' | 'revision_requested', feedback: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}/proof-decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, feedback }),
    }),
  getCustomerNotifications: () => apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),
  markCustomerNotificationRead: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),

  // Admin auth
  loginAdmin: (username: string, password: string) =>
    apiFetch<{ token: string; admin: AdminSession }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  changeAdminOwnPassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean; token: string }>('/api/admin/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getAdminMe: () => apiFetch<{ admin: AdminSession }>('/api/admin/me'),
  logoutAdmin: () => apiFetch<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }),

  // Admin dashboard & orders
  getAdminDashboard: () =>
    apiFetch<{ counts: Record<string, number>; unreadNotifications: number }>('/api/admin/dashboard'),
  getAdminOrders: (params?: { status?: string; q?: string; sku?: string; weddingDate?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    if (params?.sku) sp.set('sku', params.sku);
    if (params?.weddingDate) sp.set('weddingDate', params.weddingDate);
    const qs = sp.toString();
    return apiFetch<{ orders: Order[] }>(`/api/admin/orders${qs ? `?${qs}` : ''}`);
  },
  getAdminOrder: (id: string) => apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}`),
  assignOrderStaff: (id: string, assignedDesignerUid: string | null, assignedProductionUid: string | null) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedDesignerUid, assignedProductionUid }),
    }),
  setOrderQuote: (id: string, totalAmount: number, priceBreakdownNote: string, customerMessage: string) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/quote`, {
      method: 'PATCH',
      body: JSON.stringify({ totalAmount, priceBreakdownNote, customerMessage }),
    }),
  updateOrderStatus: (
    id: string,
    status: OrderStatus,
    note: string,
    paymentStatus?: PaymentStatus,
    overrideReason?: string
  ) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note, paymentStatus, overrideReason }),
    }),
  addOrderNote: (id: string, visibility: 'internal' | 'customer', message: string, requestInfo = false) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      body: JSON.stringify({ visibility, message, requestInfo }),
    }),
  attachOrderProof: (id: string, fileId: string, designerNote: string) =>
    apiFetch<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/proofs`, {
      method: 'POST',
      body: JSON.stringify({ fileId, designerNote }),
    }),
  generateAiBrief: (id: string) =>
    apiFetch<{ brief: string }>(`/api/admin/orders/${encodeURIComponent(id)}/ai-brief`, {
      method: 'POST',
    }),

  // Admin products, staff, settings, notifications, audit logs
  getAdminProducts: () => apiFetch<{ products: Product[] }>('/api/admin/products'),
  createProduct: (payload: Partial<Product>) =>
    apiFetch<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProduct: (id: string, payload: Partial<Product>) =>
    apiFetch<{ product: Product }>(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminStaff: () => apiFetch<{ staff: AdminUserRecord[] }>('/api/admin/staff'),
  createAdminStaff: (payload: {
    displayName: string;
    username: string;
    password: string;
    role: 'owner' | 'designer' | 'production';
    active: boolean;
  }) =>
    apiFetch<{ staffMember: AdminUserRecord }>('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminStaff: (
    uid: string,
    payload: {
      displayName?: string;
      username?: string;
      password?: string;
      role?: 'owner' | 'designer' | 'production';
      active?: boolean;
    }
  ) =>
    apiFetch<{ staffMember: AdminUserRecord }>(`/api/admin/staff/${encodeURIComponent(uid)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  toggleAdminStaff: (uid: string) =>
    apiFetch<{ ok: boolean; active: boolean }>(`/api/admin/staff/${encodeURIComponent(uid)}/toggle`, {
      method: 'PATCH',
    }),
  getAdminSettings: () => apiFetch<StoreSettings>('/api/admin/settings'),
  updateAdminSettings: (payload: Partial<StoreSettings>) =>
    apiFetch<StoreSettings>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminNotifications: () => apiFetch<{ notifications: NotificationItem[] }>('/api/admin/notifications'),
  markAdminNotificationRead: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  getAuditLogs: () => apiFetch<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs'),
};
