export type AdminRole = 'owner' | 'designer' | 'production';

export type OrderStatus =
  | 'new_order'
  | 'needs_info'
  | 'awaiting_quote'
  | 'awaiting_payment'
  | 'in_design'
  | 'proof_ready'
  | 'revision_requested'
  | 'approved_for_print'
  | 'in_print'
  | 'ready_to_ship'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'quote_pending' | 'paid' | 'refunded';

export type PricingMode = 'fixed' | 'quote_required';

export interface ProductOptionChoice {
  label: string;
  priceDelta: number;
}

export interface ProductOptionGroup {
  id: string;
  name: string;
  required: boolean;
  choices: ProductOptionChoice[];
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  pricingMode: PricingMode;
  unitPrice: number | null;
  minOrderQty: number;
  estimatedPrepDays: number;
  images: string[];
  options: ProductOptionGroup[];
  active: boolean;
  isDemoSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  cartItemId: string;
  productId: string;
  quantity: number;
  selectedOptions: Record<string, string>;
  itemNotes: string;
}

export interface CeremonyInfo {
  brideName: string;
  groomName: string;
  hostsName: string;
  weddingDateJalali: string;
  weddingDateIso: string;
  ceremonyTime: string;
  venueName: string;
  venueAddress: string;
}

export interface CardTextFields {
  frontText: string;
  insideText: string;
  backText: string;
  hostText: string;
  poemOrVerse: string;
  designStyle: string;
  suggestedColors: string;
  cardLanguage: string;
  preferredFont: string;
  desiredMood: string;
  designerNotes: string;
  desiredDeliveryJalali: string;
}

export interface DeliveryInfo {
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  postalCode: string;
  deliveryNotes: string;
}

export interface OrderItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  category: string;
  image: string;
  pricingMode: PricingMode;
  baseUnitPrice: number | null;
  selectedOptions: Record<string, string>;
  optionsDeltaPerUnit: number;
  unitPriceWithOptions: number | null;
  quantity: number;
  lineTotal: number | null;
  estimatedPrepDays: number;
  itemNotes: string;
  isDemoSample: boolean;
}

export interface OrderAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

export interface DesignProofVersion {
  version: number;
  fileId: string;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  designerNote: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedAt: string;
  customerDecision?: 'pending' | 'approved' | 'revision_requested';
  customerFeedback?: string;
  decisionAt?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  note: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  overrideReason?: string;
}

export interface OrderNoteEntry {
  id: string;
  visibility: 'internal' | 'customer';
  authorUid: string;
  authorName: string;
  authorRole: string;
  message: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerUid: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentNote: string;
  priceBreakdownNote: string;
  totalAmount: number | null;
  hasQuoteItems: boolean;
  isUrgentWedding: boolean;
  urgencyWarning: string;
  proofApprovedByCustomer: boolean;
  assignedDesignerUid: string | null;
  assignedDesignerName: string | null;
  assignedProductionUid: string | null;
  assignedProductionName: string | null;
  ceremonyInfo: CeremonyInfo;
  cardText: CardTextFields;
  deliveryInfo: DeliveryInfo;
  items: OrderItemSnapshot[];
  attachments: OrderAttachment[];
  designVersions: DesignProofVersion[];
  statusHistory: OrderStatusHistoryEntry[];
  notes: OrderNoteEntry[];
  customerInfoRequest: string | null;
  customerInfoReply: string | null;
  aiInternalBrief: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  uid: string;
  phone: string;
  fullName: string;
  email: string;
  phoneVerified: boolean;
  authProvider: 'password' | 'otp' | 'firebase_phone' | 'firebase_google';
}

export interface AdminSession {
  uid: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
}

export interface AdminUserRecord {
  uid: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface NotificationItem {
  id: string;
  targetScope: 'admin' | 'customer';
  targetUid: string;
  orderId: string;
  orderNumber: string;
  title: string;
  message: string;
  channel: 'in_app' | 'sms' | 'email';
  deliveryStatus: 'recorded' | 'sent' | 'failed' | 'not_configured';
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  urgentDaysThreshold: number;
  requiredFormFields: string[];
  updatedAt: string;
}

export interface SystemIntegrationStatus {
  smsConfigured: boolean;
  smsProviderName: string | null;
  smsTestMode: boolean;
  emailConfigured: boolean;
  paymentGatewayConfigured: boolean;
  paymentGatewayName: string | null;
  geminiConfigured: boolean;
  scheduledReminderConfigured: boolean;
  adminBootstrapRequired: boolean;
  firebaseProjectId: string | null;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new_order: 'سفارش جدید',
  needs_info: 'نیازمند تکمیل اطلاعات',
  awaiting_quote: 'در انتظار اعلام قیمت',
  awaiting_payment: 'در انتظار پرداخت',
  in_design: 'در حال طراحی',
  proof_ready: 'طرح آماده تأیید',
  revision_requested: 'درخواست اصلاح',
  approved_for_print: 'تأییدشده برای چاپ',
  in_print: 'در حال چاپ',
  ready_to_ship: 'آماده ارسال',
  shipped: 'ارسال‌شده',
  completed: 'تکمیل‌شده',
  cancelled: 'لغوشده',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'پرداخت‌نشده',
  quote_pending: 'در انتظار اعلام قیمت',
  paid: 'پرداخت‌شده',
  refunded: 'مرجوع‌شده',
};

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'مدیر / مالک فروشگاه',
  designer: 'طراح کارت',
  production: 'مسئول تولید و چاپ',
};

export const FORM_FIELD_LABELS: Record<string, string> = {
  customerName: 'نام و نام خانوادگی سفارش‌دهنده',
  customerEmail: 'ایمیل سفارش‌دهنده',
  brideName: 'نام عروس',
  groomName: 'نام داماد',
  hostsName: 'نام میزبان یا میزبانان',
  weddingDateJalali: 'تاریخ شمسی مراسم',
  ceremonyTime: 'ساعت مراسم',
  venueName: 'نام تالار یا محل برگزاری',
  venueAddress: 'آدرس کامل محل مراسم',
  frontText: 'متن روی کارت',
  insideText: 'متن داخل کارت',
  backText: 'متن پشت کارت',
  hostText: 'متن میزبان / شعر / آیه',
  desiredDeliveryJalali: 'تاریخ موردنیاز تحویل',
  recipientName: 'نام تحویل‌گیرنده',
  recipientPhone: 'شماره تماس تحویل‌گیرنده',
  deliveryAddress: 'آدرس کامل ارسال سفارش',
  postalCode: 'کد پستی',
};
