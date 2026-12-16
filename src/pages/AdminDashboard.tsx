import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileUp,
  LogOut,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, setAdminMemoryToken } from '../lib/api.ts';
import { formatTehranDateTime, formatToman, toPersianDigits } from '../lib/jalali.ts';
import type {
  AdminRole,
  AdminSession,
  AdminUserRecord,
  AuditLogEntry,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  StoreSettings,
  SystemIntegrationStatus,
} from '../types.ts';
import {
  ADMIN_ROLE_LABELS,
  FORM_FIELD_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../types.ts';

interface AdminDashboardProps {
  admin: AdminSession | null;
  systemStatus: SystemIntegrationStatus | null;
  onAdminChanged: (admin: AdminSession | null) => void;
  onProductsChanged: () => void;
  onNavigate: (path: string) => void;
}

type AdminTab = 'dashboard' | 'orders' | 'products' | 'staff' | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  admin,
  systemStatus,
  onAdminChanged,
  onProductsChanged,
  onNavigate,
}) => {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [staff, setStaff] = useState<AdminUserRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [weddingFilter, setWeddingFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Order detail form states
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [quoteCustomerMsg, setQuoteCustomerMsg] = useState('');
  const [nextStatus, setNextStatus] = useState<OrderStatus>('in_design');
  const [nextPaymentStatus, setNextPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [statusNote, setStatusNote] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [noteMessage, setNoteMessage] = useState('');
  const [noteVisibility, setNoteVisibility] = useState<'internal' | 'customer'>('internal');
  const [requestCustomerInfo, setRequestCustomerInfo] = useState(false);
  const [proofNote, setProofNote] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  // Staff creation & editing (username + password + active)
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffUsername, setNewStaffUsername] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [showNewStaffPass, setShowNewStaffPass] = useState(false);
  const [newStaffRole, setNewStaffRole] = useState<AdminRole>('designer');
  const [newStaffActive, setNewStaffActive] = useState(true);

  const [editingStaffUid, setEditingStaffUid] = useState<string | null>(null);
  const [editStaffName, setEditStaffName] = useState('');
  const [editStaffUsername, setEditStaffUsername] = useState('');
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [editStaffRole, setEditStaffRole] = useState<AdminRole>('designer');
  const [editStaffActive, setEditStaffActive] = useState(true);

  const [ownCurrPass, setOwnCurrPass] = useState('');
  const [ownNewPass, setOwnNewPass] = useState('');

  // Product editor state
  const [editingProd, setEditingProd] = useState<Partial<Product> | null>(null);

  useEffect(() => {
    if (!admin) {
      onNavigate('/admin/login');
      return;
    }
    loadDashboardData();
  }, [admin?.uid]);

  const loadDashboardData = async () => {
    if (!admin) return;
    setLoading(true);
    try {
      const [dashRes, ordRes, ntfRes, staffRes] = await Promise.all([
        api.getAdminDashboard(),
        api.getAdminOrders(),
        api.getAdminNotifications(),
        api.getAdminStaff(),
      ]);
      setCounts(dashRes?.counts && typeof dashRes.counts === 'object' ? dashRes.counts : {});
      setOrders(Array.isArray(ordRes?.orders) ? ordRes.orders : []);
      setNotifications(Array.isArray(ntfRes?.notifications) ? ntfRes.notifications : []);
      setStaff(Array.isArray(staffRes?.staff) ? staffRes.staff : []);
      if (admin.role === 'owner') {
        const [prodRes, setRes, logRes] = await Promise.all([
          api.getAdminProducts(),
          api.getAdminSettings(),
          api.getAuditLogs(),
        ]);
        setProducts(Array.isArray(prodRes?.products) ? prodRes.products : []);
        setSettings(setRes && typeof setRes === 'object' ? setRes : null);
        setAuditLogs(Array.isArray(logRes?.logs) ? logRes.logs : []);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در بارگذاری پنل مدیریت.');
    } finally {
      setLoading(false);
    }
  };

  const refreshOrders = async () => {
    const res = await api.getAdminOrders({
      status: statusFilter,
      q: searchQuery,
      weddingDate: weddingFilter,
    });
    setOrders(Array.isArray(res?.orders) ? res.orders : []);
  };

  useEffect(() => {
    if (admin && tab === 'orders') {
      refreshOrders().catch(() => {});
    }
  }, [statusFilter, searchQuery, weddingFilter, tab]);

  if (!admin) return null;

  const openOrder = async (orderId: string) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const res = await api.getAdminOrder(orderId);
    setSelectedOrder(res.order);
    setNextStatus(res.order.status);
    setNextPaymentStatus(res.order.paymentStatus);
    setQuoteAmount(res.order.totalAmount !== null ? String(res.order.totalAmount) : '');
    setQuoteNote(res.order.priceBreakdownNote || '');
    setOverrideReason('');
    setStatusNote('');
    setTab('orders');
  };

  const handleLogout = async () => {
    await api.logoutAdmin();
    setAdminMemoryToken(null);
    onAdminChanged(null);
    onNavigate('/admin/login');
  };

  const buildDesignSheetPlainText = (o: Order) => {
    const lines = [
      `=== برگه طراحی کارت عروسی برتر ===`,
      `شماره سفارش: ${o.orderNumber}`,
      `وضعیت فعلی: ${ORDER_STATUS_LABELS[o.status]}`,
      `مشتری: ${o.customerName} (${o.customerPhone})`,
      `عروس و داماد: ${o.ceremonyInfo.brideName} و ${o.ceremonyInfo.groomName}`,
      `میزبانان: ${o.ceremonyInfo.hostsName}`,
      `تاریخ و ساعت مراسم: ${o.ceremonyInfo.weddingDateJalali} - ساعت ${o.ceremonyInfo.ceremonyTime}`,
      `تالار مراسم: ${o.ceremonyInfo.venueName}`,
      `آدرس محل مراسم: ${o.ceremonyInfo.venueAddress}`,
      o.isUrgentWedding ? `*** هشدار فوری: ${o.urgencyWarning} ***` : '',
      `--- اقلام سفارش ---`,
      ...o.items.map(
        (it) =>
          `* ${it.name} [${it.sku}] | تعداد: ${it.quantity} | گزینه‌ها: ${Object.values(it.selectedOptions).join(' / ')}${
            it.itemNotes ? ` | توضیح: ${it.itemNotes}` : ''
          }`
      ),
      `--- متن عینی قابل چاپ (بدون تغییر) ---`,
      `[روی کارت]:\n${o.cardText.frontText || '—'}`,
      `[داخل کارت]:\n${o.cardText.insideText || '—'}`,
      `[پشت کارت]:\n${o.cardText.backText || '—'}`,
      `[متن میزبان]:\n${o.cardText.hostText || '—'}`,
      `[شعر / آیه]:\n${o.cardText.poemOrVerse || '—'}`,
      `--- راهنمای طراح (چاپ نمی‌شود) ---`,
      `سبک: ${o.cardText.designStyle || '—'} | رنگ: ${o.cardText.suggestedColors || '—'} | فونت: ${o.cardText.preferredFont || '—'} | زبان: ${o.cardText.cardLanguage || '—'}`,
      `حال‌وهوا: ${o.cardText.desiredMood || '—'} | تاریخ تحویل درخواستی: ${o.cardText.desiredDeliveryJalali || '—'}`,
      `توضیحات طراح: ${o.cardText.designerNotes || '—'}`,
    ];
    return lines.filter(Boolean).join('\n');
  };

  const downloadDesignSheet = (o: Order) => {
    const content = buildDesignSheetPlainText(o);
    const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `design-sheet-${o.orderNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAssignStaff = async (designerUid: string, productionUid: string) => {
    if (!selectedOrder) return;
    setErrorMsg(null);
    try {
      const res = await api.assignOrderStaff(
        selectedOrder.id,
        designerUid || null,
        productionUid || null
      );
      setSelectedOrder(res.order);
      setFeedbackMsg('مسئول طراحی و تولید سفارش به‌روزرسانی شد.');
      refreshOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ارجاع سفارش.');
    }
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setErrorMsg(null);
    try {
      const res = await api.setOrderQuote(
        selectedOrder.id,
        Number(quoteAmount),
        quoteNote,
        quoteCustomerMsg
      );
      setSelectedOrder(res.order);
      setQuoteCustomerMsg('');
      setFeedbackMsg('قیمت نهایی و پیام برای مشتری ثبت شد.');
      loadDashboardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ثبت قیمت.');
    }
  };

  const handleChangeStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setErrorMsg(null);
    try {
      const res = await api.updateOrderStatus(
        selectedOrder.id,
        nextStatus,
        statusNote,
        admin.role === 'owner' ? nextPaymentStatus : undefined,
        overrideReason
      );
      setSelectedOrder(res.order);
      setStatusNote('');
      setOverrideReason('');
      setFeedbackMsg(`وضعیت سفارش به «${ORDER_STATUS_LABELS[res.order.status]}» تغییر یافت.`);
      loadDashboardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تغییر وضعیت انجام نشد.');
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !noteMessage.trim()) return;
    setErrorMsg(null);
    try {
      const res = await api.addOrderNote(
        selectedOrder.id,
        noteVisibility,
        noteMessage.trim(),
        noteVisibility === 'customer' && requestCustomerInfo
      );
      setSelectedOrder(res.order);
      setNoteMessage('');
      setRequestCustomerInfo(false);
      setFeedbackMsg(
        noteVisibility === 'internal' ? 'یادداشت داخلی ثبت شد.' : 'پیام برای مشتری ارسال شد.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ثبت پیام ناموفق بود.');
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedOrder) return;
    setErrorMsg(null);
    setUploadingProof(true);
    try {
      const up = await api.uploadFile(file, 'proof', selectedOrder.id);
      const res = await api.attachOrderProof(selectedOrder.id, up.attachment.id, proofNote.trim());
      setSelectedOrder(res.order);
      setProofNote('');
      setFeedbackMsg('نمونه پیش‌طرح بارگذاری و برای تأیید مشتری ارسال شد.');
      loadDashboardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'بارگذاری پیش‌طرح ناموفق بود.');
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleGenerateAiBrief = async () => {
    if (!selectedOrder) return;
    setErrorMsg(null);
    setAiLoading(true);
    try {
      const res = await api.generateAiBrief(selectedOrder.id);
      setSelectedOrder((prev) => (prev ? { ...prev, aiInternalBrief: res.brief } : prev));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تولید خلاصه هوشمند انجام نشد.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    setErrorMsg(null);
    try {
      if (editingProd.id) {
        await api.updateProduct(editingProd.id, editingProd);
      } else {
        await api.createProduct(editingProd);
      }
      setEditingProd(null);
      setFeedbackMsg('اطلاعات محصول ذخیره شد.');
      loadDashboardData();
      onProductsChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ذخیره محصول ناموفق بود.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await api.createAdminStaff({
        displayName: newStaffName.trim(),
        username: newStaffUsername.trim(),
        password: newStaffPassword,
        role: newStaffRole,
        active: newStaffActive,
      });
      setFeedbackMsg(
        `حساب مدیریتی «${res.staffMember.displayName}» با نام کاربری ${res.staffMember.username} ایجاد و ${
          res.staffMember.active ? 'فعال' : 'به‌صورت غیرفعال ذخیره'
        } شد.`
      );
      setNewStaffName('');
      setNewStaffUsername('');
      setNewStaffPassword('');
      setNewStaffActive(true);
      loadDashboardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ایجاد کاربر مدیریتی ناموفق بود.');
    }
  };

  const startEditStaff = (s: AdminUserRecord) => {
    setEditingStaffUid(s.uid);
    setEditStaffName(s.displayName);
    setEditStaffUsername(s.username);
    setEditStaffPassword('');
    setEditStaffRole(s.role);
    setEditStaffActive(s.active);
    setErrorMsg(null);
    setFeedbackMsg(null);
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffUid) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await api.updateAdminStaff(editingStaffUid, {
        displayName: editStaffName.trim(),
        username: editStaffUsername.trim(),
        role: editStaffRole,
        active: editStaffActive,
        ...(editStaffPassword.length > 0 ? { password: editStaffPassword } : {}),
      });
      setFeedbackMsg(`مشخصات و دسترسی «${res.staffMember.displayName}» با موفقیت به‌روزرسانی شد.`);
      setEditingStaffUid(null);
      setEditStaffPassword('');
      loadDashboardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ویرایش کاربر مدیریتی ناموفق بود.');
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await api.changeAdminOwnPassword(ownCurrPass, ownNewPass);
      setAdminMemoryToken(res.token);
      setOwnCurrPass('');
      setOwnNewPass('');
      setFeedbackMsg('رمز عبور حساب شما با موفقیت تغییر یافت.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تغییر رمز عبور ناموفق بود.');
    }
  };

  const designers = staff.filter((s) => s.active && (s.role === 'designer' || s.role === 'owner'));
  const producers = staff.filter((s) => s.active && (s.role === 'production' || s.role === 'owner'));

  const kpiCards: Array<{ key: string; label: string }> = [
    { key: 'new_order', label: 'سفارش جدید' },
    { key: 'needs_info', label: 'نیازمند تکمیل اطلاعات' },
    { key: 'awaiting_quote', label: 'در انتظار اعلام قیمت' },
    { key: 'in_design', label: 'در حال طراحی' },
    { key: 'proof_ready', label: 'منتظر تأیید مشتری' },
    { key: 'in_print', label: 'در حال چاپ' },
    { key: 'ready_to_ship', label: 'آماده ارسال' },
    { key: 'urgent', label: 'فوری (مراسم نزدیک)' },
  ];

  return (
    <div className="min-h-screen bg-[#F7F3EC] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="no-print w-full lg:w-64 bg-[#143D33] text-[#FBF8F3] p-5 flex flex-col justify-between gap-6 shrink-0">
        <div className="space-y-6">
          <div className="space-y-1 border-b border-white/15 pb-4">
            <h1 className="font-display text-xl font-bold">پنل مدیریت کارت عروسی برتر</h1>
            <p className="text-xs text-white/75">
              {admin.displayName} · {ADMIN_ROLE_LABELS[admin.role]}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1">
            {[
              { id: 'dashboard', label: 'داشبورد و اعلانات' },
              { id: 'orders', label: 'سفارش‌ها و برگه طراحی' },
              ...(admin.role === 'owner'
                ? [
                    { id: 'products', label: 'محصولات و قیمت‌ها' },
                    { id: 'staff', label: 'کاربران مدیریتی' },
                    { id: 'settings', label: 'تنظیمات و گزارش امنیتی' },
                  ]
                : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id as AdminTab);
                  if (item.id !== 'orders') setSelectedOrder(null);
                }}
                className={`px-3.5 py-2.5 rounded-lg text-right text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === item.id ? 'bg-white text-[#143D33] font-bold' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex lg:flex-col gap-2 pt-4 border-t border-white/15">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-3 py-2 rounded-lg border border-white/25 text-xs text-white/90 hover:bg-white/10 text-center"
          >
            نمایش فروشگاه
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-2 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج از پنل</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-8 space-y-6 overflow-x-hidden">
        {feedbackMsg && (
          <div className="no-print rounded-xl border border-[#B8D4C8] bg-[#EEF6F2] p-3 text-xs text-[#143D33] flex items-center justify-between">
            <span>{feedbackMsg}</span>
            <button type="button" onClick={() => setFeedbackMsg(null)} className="underline">
              بستن
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="no-print rounded-xl border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-xs text-[#8C1D1D] flex items-center justify-between">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="underline">
              بستن
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-[#143D33]">نمای کلی عملیات سفارش‌ها</h2>
              <button
                type="button"
                onClick={loadDashboardData}
                className="px-3 py-2 rounded-lg border border-[#D8CFC0] bg-white text-xs text-[#142620] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>به‌روزرسانی</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {kpiCards.map((k) => (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(k.key === 'urgent' ? 'all' : k.key);
                    setTab('orders');
                  }}
                  className="bg-white border border-[#E5DDD0] rounded-xl p-4 text-right hover:border-[#143D33] transition-colors"
                >
                  <span className="block text-xs text-[#4E5E57]">{k.label}</span>
                  <span className="text-2xl font-bold text-[#143D33] tabular-nums mt-1 block">
                    {toPersianDigits(counts[k.key] || 0)}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-[#E5DDD0] rounded-xl p-5 space-y-4">
                <h3 className="font-bold text-[#143D33] flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  اعلان‌های سفارش‌های اخیر
                </h3>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#4E5E57]">اعلان جدیدی ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2.5 max-h-96 overflow-y-auto">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 rounded-lg border text-xs space-y-1 ${
                          n.read ? 'border-[#E5DDD0] bg-white' : 'border-[#B8D4C8] bg-[#EEF6F2]'
                        }`}
                      >
                        <div className="flex justify-between gap-2 font-semibold">
                          <button
                            type="button"
                            onClick={() => openOrder(n.orderId)}
                            className="text-[#143D33] hover:underline text-right"
                          >
                            {n.title}
                          </button>
                          <span className="text-[#8C7B65] tabular-nums">{formatTehranDateTime(n.createdAt)}</span>
                        </div>
                        <p className="text-[#4E5E57]">{n.message}</p>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.markAdminNotificationRead(n.id);
                              setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                            }}
                            className="text-[11px] text-[#143D33] underline"
                          >
                            علامت‌گذاری به‌عنوان خوانده‌شده
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white border border-[#E5DDD0] rounded-xl p-5 space-y-3 text-xs">
                <h3 className="font-bold text-[#143D33] text-sm">وضعیت سرویس‌های بیرونی</h3>
                <div className="divide-y divide-[#F0EAE0]">
                  <div className="py-2.5 flex justify-between">
                    <span>سرویس پیامک اطلاع‌رسانی سفارش</span>
                    <strong className={systemStatus?.smsConfigured ? 'text-[#143D33]' : 'text-[#9B5B1E]'}>
                      {systemStatus?.smsConfigured ? `متصل (${systemStatus.smsProviderName})` : 'تنظیم‌نشده'}
                    </strong>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span>ارسال ایمیل (SMTP / Webhook)</span>
                    <strong className={systemStatus?.emailConfigured ? 'text-[#143D33]' : 'text-[#9B5B1E]'}>
                      {systemStatus?.emailConfigured ? 'متصل' : 'تنظیم‌نشده'}
                    </strong>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span>درگاه پرداخت آنلاین</span>
                    <strong className={systemStatus?.paymentGatewayConfigured ? 'text-[#143D33]' : 'text-[#9B5B1E]'}>
                      {systemStatus?.paymentGatewayConfigured ? systemStatus.paymentGatewayName : 'تنظیم‌نشده'}
                    </strong>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span>خلاصه‌ساز داخلی طراحی (Gemini)</span>
                    <strong className={systemStatus?.geminiConfigured ? 'text-[#143D33]' : 'text-[#4E5E57]'}>
                      {systemStatus?.geminiConfigured ? 'فعال (سمت سرور)' : 'تنظیم‌نشده (اختیاری)'}
                    </strong>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <span>یادآور زمان‌بندی‌شده (Cloud Functions)</span>
                    <strong className="text-[#4E5E57]">نیازمند استقرار در Firebase Blaze</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ORDERS & ORDER DETAIL + DESIGN SHEET */}
        {tab === 'orders' && !selectedOrder && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold text-[#143D33]">مدیریت سفارش‌ها</h2>
              <a
                href="/api/admin/orders/export/csv"
                className="px-4 py-2 rounded-lg border border-[#143D33] text-[#143D33] text-xs font-medium hover:bg-white inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>خروجی CSV سفارش‌ها</span>
              </a>
            </div>

            <div className="bg-white border border-[#E5DDD0] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="relative sm:col-span-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جست‌وجو: شماره سفارش، کد کالا، نام یا موبایل..."
                  className="w-full rounded-lg border border-[#D8CFC0] pr-9 pl-3 py-2 text-xs"
                />
                <Search className="w-4 h-4 text-[#8C7B65] absolute right-3 top-2.5" />
              </div>
              <input
                type="text"
                value={weddingFilter}
                onChange={(e) => setWeddingFilter(e.target.value)}
                placeholder="فیلتر تاریخ مراسم (مثلاً ۱۴۰۵/۰۴)"
                className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs bg-white"
              >
                <option value="all">همه وضعیت‌ها</option>
                {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white border border-[#E5DDD0] rounded-xl overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#FBF8F3] border-b border-[#E5DDD0] text-[#4E5E57]">
                  <tr>
                    <th className="p-3.5">شماره سفارش</th>
                    <th className="p-3.5">مشتری</th>
                    <th className="p-3.5">عروس و داماد / مراسم</th>
                    <th className="p-3.5">کد کالاها</th>
                    <th className="p-3.5">مبلغ</th>
                    <th className="p-3.5">وضعیت</th>
                    <th className="p-3.5">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAE0]">
                  {(orders || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-[#4E5E57]">
                        سفارشی با این فیلتر یافت نشد.
                      </td>
                    </tr>
                  ) : (
                    (orders || []).map((o) => (
                      <tr key={o.id} className="hover:bg-[#FBF8F3]">
                        <td className="p-3.5 font-mono font-bold text-[#143D33]" dir="ltr">
                          {o.orderNumber}
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-[#142620]">{o.customerName}</div>
                          <div className="text-[#8C7B65] tabular-nums" dir="ltr">
                            {o.customerPhone}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div>
                            {o.ceremonyInfo?.brideName} و {o.ceremonyInfo?.groomName}
                          </div>
                          <div className="text-[#8C7B65] tabular-nums">
                            {toPersianDigits(o.ceremonyInfo?.weddingDateJalali || '—')}
                            {o.isUrgentWedding && (
                              <span className="text-[#8C1D1D] font-bold mr-1"> (فوری)</span>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5 tabular-nums">
                          {(o.items || []).map((i) => `${i.sku} (${toPersianDigits(i.quantity)})`).join('، ')}
                        </td>
                        <td className="p-3.5 font-semibold tabular-nums">
                          {o.totalAmount !== null ? formatToman(o.totalAmount) : 'استعلام قیمت'}
                        </td>
                        <td className="p-3.5 font-semibold text-[#143D33]">{ORDER_STATUS_LABELS[o.status]}</td>
                        <td className="p-3.5">
                          <button
                            type="button"
                            onClick={() => openOrder(o.id)}
                            className="px-3 py-1.5 rounded-md bg-[#143D33] text-white hover:bg-[#1B4D3E]"
                          >
                            بررسی و طراحی
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ORDER DETAIL & PRINTABLE DESIGN SHEET */}
        {tab === 'orders' && selectedOrder && (
          <div className="space-y-6">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-sm font-medium text-[#143D33] hover:underline"
              >
                ← بازگشت به فهرست سفارش‌ها
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ برگه طراحی</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(buildDesignSheetPlainText(selectedOrder));
                    setFeedbackMsg('متن برگه طراحی در حافظه کپی شد.');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-[#D8CFC0] bg-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>کپی برگه طراحی</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadDesignSheet(selectedOrder)}
                  className="px-3.5 py-2 rounded-lg border border-[#D8CFC0] bg-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>دانلود فایل برگه طراحی</span>
                </button>
              </div>
            </div>

            {/* PRINTABLE DESIGN SHEET */}
            <section className="bg-white border border-[#E5DDD0] rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5DDD0] pb-4">
                <div>
                  <p className="text-xs text-[#8C7B65]">برگه طراحی کارت عروسی برتر</p>
                  <h2 className="text-2xl font-bold font-mono text-[#143D33]" dir="ltr">
                    {selectedOrder.orderNumber}
                  </h2>
                  <p className="text-xs text-[#4E5E57] tabular-nums">
                    زمان ثبت: {formatTehranDateTime(selectedOrder.createdAt)}
                  </p>
                </div>
                <div className="text-xs space-y-1 text-left">
                  <div className="font-bold text-[#143D33]">وضعیت: {ORDER_STATUS_LABELS[selectedOrder.status]}</div>
                  <div>پرداخت: {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus]}</div>
                  <div>
                    تأیید طرح مشتری:{' '}
                    <strong className={selectedOrder.proofApprovedByCustomer ? 'text-[#143D33]' : 'text-[#8C1D1D]'}>
                      {selectedOrder.proofApprovedByCustomer ? 'تأییدشده' : 'تأییدنشده'}
                    </strong>
                  </div>
                </div>
              </div>

              {selectedOrder.isUrgentWedding && (
                <div className="rounded-lg border border-[#E8D5B7] bg-[#FDF8EF] p-3 text-xs text-[#7B4B19] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{selectedOrder.urgencyWarning}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0] space-y-1.5">
                  <h3 className="font-bold text-[#143D33]">مشتری</h3>
                  <p>نام: {selectedOrder.customerName}</p>
                  <p className="tabular-nums">موبایل: <span dir="ltr">{selectedOrder.customerPhone}</span></p>
                  {selectedOrder.customerEmail && <p>ایمیل: {selectedOrder.customerEmail}</p>}
                </div>
                <div className="p-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0] space-y-1.5">
                  <h3 className="font-bold text-[#143D33]">اطلاعات مراسم</h3>
                  <p>عروس و داماد: <strong>{selectedOrder.ceremonyInfo.brideName} و {selectedOrder.ceremonyInfo.groomName}</strong></p>
                  <p>میزبانان: {selectedOrder.ceremonyInfo.hostsName}</p>
                  <p className="tabular-nums">تاریخ و ساعت: {toPersianDigits(selectedOrder.ceremonyInfo.weddingDateJalali)} · {toPersianDigits(selectedOrder.ceremonyInfo.ceremonyTime)}</p>
                  <p>محل: {selectedOrder.ceremonyInfo.venueName} — {selectedOrder.ceremonyInfo.venueAddress}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0] space-y-1.5">
                  <h3 className="font-bold text-[#143D33]">اطلاعات تحویل</h3>
                  <p>تحویل‌گیرنده: {selectedOrder.deliveryInfo.recipientName}</p>
                  <p className="tabular-nums">تلفن: <span dir="ltr">{selectedOrder.deliveryInfo.recipientPhone}</span></p>
                  <p>آدرس ارسال: {selectedOrder.deliveryInfo.deliveryAddress}</p>
                  {selectedOrder.deliveryInfo.postalCode && <p>کد پستی: {selectedOrder.deliveryInfo.postalCode}</p>}
                </div>
              </div>

              {/* Items */}
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#143D33]">اقلام کارت و گزینه‌های تولید</h3>
                <div className="divide-y divide-[#F0EAE0] border border-[#E5DDD0] rounded-xl text-xs">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="p-3.5 flex flex-wrap justify-between gap-2">
                      <div className="space-y-1">
                        <div className="font-bold text-[#142620]">
                          {item.name} — <span className="font-mono" dir="ltr">{item.sku}</span>
                        </div>
                        <div className="text-[#4E5E57]">
                          تعداد: <strong>{toPersianDigits(item.quantity)}</strong> · گزینه‌ها:{' '}
                          {Object.values(item.selectedOptions).join(' / ')}
                        </div>
                        {item.itemNotes && <div className="text-[#7B4B19]">توضیح ردیف: {item.itemNotes}</div>}
                      </div>
                      <div className="font-bold text-[#143D33] tabular-nums">
                        {item.lineTotal !== null ? formatToman(item.lineTotal) : 'نیازمند قیمت'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verbatim Print Texts */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#143D33]">متن عینی قابل چاپ (بدون تغییر خودکار)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {[
                    { title: 'متن روی کارت', val: selectedOrder.cardText.frontText },
                    { title: 'متن داخل کارت', val: selectedOrder.cardText.insideText },
                    { title: 'متن پشت کارت', val: selectedOrder.cardText.backText },
                    { title: 'متن میزبان', val: selectedOrder.cardText.hostText },
                    { title: 'شعر یا آیه', val: selectedOrder.cardText.poemOrVerse },
                  ].map((box) => (
                    <div key={box.title} className="p-3 rounded-lg bg-[#FBF8F3] border border-[#E5DDD0]">
                      <span className="font-semibold text-[#8C7B65] block mb-1">{box.title}:</span>
                      <pre className="whitespace-pre-wrap font-sans leading-6 text-[#142620]">{box.val || '—'}</pre>
                    </div>
                  ))}
                </div>
              </div>

              {/* Designer Preferences & Optional AI Brief */}
              <div className="p-4 rounded-xl border border-[#E5DDD0] bg-[#F4EDE2]/50 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-[#143D33]">توضیحات طراحی (روی کارت چاپ نمی‌شود)</h3>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleGenerateAiBrief}
                    className="no-print px-3 py-1.5 rounded-lg border border-[#143D33] text-[#143D33] bg-white hover:bg-[#EEF6F2] inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiLoading ? 'در حال خلاصه‌سازی...' : 'خلاصه‌سازی داخلی نکات طراحی'}</span>
                  </button>
                </div>
                <p>
                  سبک: {selectedOrder.cardText.designStyle || '—'} · رنگ‌ها: {selectedOrder.cardText.suggestedColors || '—'} · فونت:{' '}
                  {selectedOrder.cardText.preferredFont || '—'} · زبان: {selectedOrder.cardText.cardLanguage || '—'} · حال‌وهوا:{' '}
                  {selectedOrder.cardText.desiredMood || '—'}
                </p>
                <p>زمان تحویل درخواستی: {selectedOrder.cardText.desiredDeliveryJalali || '—'}</p>
                <p className="text-[#142620]">یادداشت مشتری برای طراح: {selectedOrder.cardText.designerNotes || '—'}</p>
                {(selectedOrder.attachments || []).length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-2">
                    {(selectedOrder.attachments || []).map((att) => (
                      <a
                        key={att.id}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded bg-white border border-[#D8CFC0] text-[#143D33] underline"
                      >
                        فایل پیوست: {att.originalName}
                      </a>
                    ))}
                  </div>
                )}
                {selectedOrder.aiInternalBrief && (
                  <div className="mt-2 p-3 rounded-lg bg-white border border-[#B8D4C8] space-y-1">
                    <span className="text-[11px] font-bold text-[#143D33] block">
                      خلاصه داخلی هوش مصنوعی (جایگزین متن دقیق چاپ یا طرح نهایی نیست):
                    </span>
                    <p className="whitespace-pre-wrap leading-6 text-[#142620]">{selectedOrder.aiInternalBrief}</p>
                  </div>
                )}
              </div>
            </section>

            {/* Operational Controls (Non-print) */}
            <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Staff Assignment + Quote Pricing */}
              <div className="space-y-6">
                {['owner', 'production'].includes(admin.role) && (
                  <div className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-4">
                    <h3 className="font-bold text-[#143D33]">اختصاص طراح و مسئول تولید</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[#4E5E57]">طراح اختصاص‌یافته</label>
                        <select
                          value={selectedOrder.assignedDesignerUid || ''}
                          onChange={(e) =>
                            handleAssignStaff(e.target.value, selectedOrder.assignedProductionUid || '')
                          }
                          className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                        >
                          <option value="">انتخاب نشده</option>
                          {designers.map((d) => (
                            <option key={d.uid} value={d.uid}>
                              {d.displayName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[#4E5E57]">مسئول تولید</label>
                        <select
                          value={selectedOrder.assignedProductionUid || ''}
                          onChange={(e) =>
                            handleAssignStaff(selectedOrder.assignedDesignerUid || '', e.target.value)
                          }
                          className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                        >
                          <option value="">انتخاب نشده</option>
                          {producers.map((p) => (
                            <option key={p.uid} value={p.uid}>
                              {p.displayName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {admin.role === 'owner' && (
                  <form onSubmit={handleSaveQuote} className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-3">
                    <h3 className="font-bold text-[#143D33]">ثبت قیمت نهایی و پیام به مشتری</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input
                        type="number"
                        placeholder="مبلغ نهایی به تومان"
                        value={quoteAmount}
                        onChange={(e) => setQuoteAmount(e.target.value)}
                        required
                        className="rounded-lg border border-[#D8CFC0] px-3 py-2 tabular-nums"
                      />
                      <input
                        type="text"
                        placeholder="توضیحات قیمت (هزینه چاپ، پاکت...)"
                        value={quoteNote}
                        onChange={(e) => setQuoteNote(e.target.value)}
                        className="rounded-lg border border-[#D8CFC0] px-3 py-2"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="پیام اختیاری برای مشتری هنگام اعلام قیمت..."
                      value={quoteCustomerMsg}
                      onChange={(e) => setQuoteCustomerMsg(e.target.value)}
                      className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium"
                    >
                      ثبت قیمت نهایی
                    </button>
                  </form>
                )}

                {/* Status Transition */}
                <form onSubmit={handleChangeStatus} className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-3">
                  <h3 className="font-bold text-[#143D33]">تغییر وضعیت سفارش و پرداخت</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                      className="rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                    >
                      {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    {admin.role === 'owner' && (
                      <select
                        value={nextPaymentStatus}
                        onChange={(e) => setNextPaymentStatus(e.target.value as PaymentStatus)}
                        className="rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                      >
                        {(Object.keys(PAYMENT_STATUS_LABELS) as PaymentStatus[]).map((ps) => (
                          <option key={ps} value={ps}>
                            پرداخت: {PAYMENT_STATUS_LABELS[ps]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="یادداشت مرتبط با تغییر وضعیت..."
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
                  />
                  {['in_print', 'ready_to_ship', 'shipped', 'completed'].includes(nextStatus) &&
                    !selectedOrder.proofApprovedByCustomer && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-bold text-[#8C1D1D]">
                          مشتری هنوز طرح را تأیید نکرده است؛ برای ورود استثنایی به چاپ ثبت دلیل الزامی است:
                        </label>
                        <input
                          type="text"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="دلیل نادیده‌گرفتن تأیید مشتری (مثلاً هماهنگی تلفنی و تایید حضوری)..."
                          className="w-full rounded-lg border border-[#E2B4B4] px-3 py-2 text-xs"
                        />
                      </div>
                    )}
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium"
                  >
                    ثبت تغییر وضعیت
                  </button>
                </form>
              </div>

              {/* Design Proofs Upload + Notes (Internal vs Customer) */}
              <div className="space-y-6">
                <div className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-3">
                  <h3 className="font-bold text-[#143D33]">ارسال نسخه پیش‌طرح برای تأیید مشتری</h3>
                  <input
                    type="text"
                    placeholder="توضیح طراح برای این نسخه (اختیاری)..."
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
                  />
                  <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium">
                    <FileUp className="w-4 h-4" />
                    <span>{uploadingProof ? 'در حال بارگذاری...' : 'بارگذاری فایل پیش‌طرح (JPG/PNG/PDF)'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      onChange={handleUploadProof}
                      disabled={uploadingProof}
                      className="hidden"
                    />
                  </label>

                  {(selectedOrder.designVersions || []).length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#F0EAE0] text-xs">
                      {(selectedOrder.designVersions || []).map((v) => (
                        <div key={v.version} className="p-2.5 rounded-lg bg-[#FBF8F3] border border-[#E5DDD0] flex justify-between gap-2">
                          <div>
                            <strong>نسخه {toPersianDigits(v.version)}</strong> ({v.fileName}) —{' '}
                            {v.customerDecision === 'approved'
                              ? 'تأییدشده'
                              : v.customerDecision === 'revision_requested'
                              ? `نیازمند اصلاح: ${v.customerFeedback}`
                              : 'منتظر بررسی مشتری'}
                          </div>
                          <a href={v.fileUrl} target="_blank" rel="noreferrer" className="text-[#143D33] underline shrink-0">
                            مشاهده
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleAddNote} className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-3">
                  <h3 className="font-bold text-[#143D33]">یادداشت تیم و پیام به مشتری</h3>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4EDE2] rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setNoteVisibility('internal')}
                      className={`py-1.5 rounded-md ${noteVisibility === 'internal' ? 'bg-white font-bold text-[#143D33]' : ''}`}
                    >
                      یادداشت داخلی (محرمانه تیم)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoteVisibility('customer')}
                      className={`py-1.5 rounded-md ${noteVisibility === 'customer' ? 'bg-white font-bold text-[#143D33]' : ''}`}
                    >
                      پیام قابل مشاهده برای مشتری
                    </button>
                  </div>

                  {noteVisibility === 'customer' && (
                    <label className="flex items-center gap-2 text-xs text-[#7B4B19]">
                      <input
                        type="checkbox"
                        checked={requestCustomerInfo}
                        onChange={(e) => setRequestCustomerInfo(e.target.checked)}
                      />
                      تغییر وضعیت به «نیازمند تکمیل اطلاعات» برای پاسخ مشتری
                    </label>
                  )}

                  <textarea
                    rows={3}
                    value={noteMessage}
                    onChange={(e) => setNoteMessage(e.target.value)}
                    placeholder={
                      noteVisibility === 'internal'
                        ? 'یادداشت داخلی برای هماهنگی چاپ و طراحی...'
                        : 'متن پیام یا درخواست تکمیل اطلاعات از مشتری...'
                    }
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
                    required
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium">
                    ثبت پیام
                  </button>

                  {(selectedOrder.notes || []).length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-[#F0EAE0] max-h-56 overflow-y-auto text-xs">
                      {(selectedOrder.notes || []).map((n) => (
                        <div key={n.id} className="p-2.5 rounded-lg border border-[#E5DDD0] bg-[#FBF8F3] space-y-1">
                          <div className="flex justify-between text-[#8C7B65]">
                            <span>
                              {n.authorName} ({n.visibility === 'internal' ? 'یادداشت داخلی' : 'پیام مشتری'})
                            </span>
                            <span className="tabular-nums">{formatTehranDateTime(n.createdAt)}</span>
                          </div>
                          <p className="text-[#142620]">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PRODUCTS */}
        {tab === 'products' && admin.role === 'owner' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-[#143D33]">مدیریت محصولات و کاتالوگ</h2>
              <button
                type="button"
                onClick={() =>
                  setEditingProd({
                    sku: '',
                    name: '',
                    category: 'کلاسیک',
                    description: '',
                    pricingMode: 'fixed',
                    unitPrice: 70000,
                    minOrderQty: 50,
                    estimatedPrepDays: 10,
                    images: ['/src/assets/images/card_emerald_gold_1797433824689.jpg'],
                    options: [],
                    active: true,
                    isDemoSample: false,
                  })
                }
                className="px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs font-medium"
              >
                افزودن محصول جدید
              </button>
            </div>

            {editingProd && (
              <form onSubmit={handleSaveProduct} className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-[#143D33]">{editingProd.id ? 'ویرایش محصول' : 'تعریف محصول جدید'}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    placeholder="کد کالا یکتا (مثل KAB-550)"
                    dir="ltr"
                    value={editingProd.sku || ''}
                    onChange={(e) => setEditingProd((p) => ({ ...p, sku: e.target.value.toUpperCase() }))}
                    required
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-left font-mono"
                  />
                  <input
                    type="text"
                    placeholder="نام محصول"
                    value={editingProd.name || ''}
                    onChange={(e) => setEditingProd((p) => ({ ...p, name: e.target.value }))}
                    required
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2"
                  />
                  <input
                    type="text"
                    placeholder="دسته‌بندی"
                    value={editingProd.category || ''}
                    onChange={(e) => setEditingProd((p) => ({ ...p, category: e.target.value }))}
                    required
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2"
                  />
                  <select
                    value={editingProd.pricingMode || 'fixed'}
                    onChange={(e) =>
                      setEditingProd((p) => ({
                        ...p,
                        pricingMode: e.target.value as 'fixed' | 'quote_required',
                      }))
                    }
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                  >
                    <option value="fixed">قیمت ثابت هر عدد</option>
                    <option value="quote_required">نیازمند اعلام قیمت</option>
                  </select>
                  {editingProd.pricingMode !== 'quote_required' && (
                    <input
                      type="number"
                      placeholder="قیمت هر عدد (تومان)"
                      value={editingProd.unitPrice ?? 0}
                      onChange={(e) => setEditingProd((p) => ({ ...p, unitPrice: Number(e.target.value) }))}
                      className="rounded-lg border border-[#D8CFC0] px-3 py-2 tabular-nums"
                    />
                  )}
                  <input
                    type="number"
                    placeholder="حداقل سفارش"
                    value={editingProd.minOrderQty ?? 50}
                    onChange={(e) => setEditingProd((p) => ({ ...p, minOrderQty: Number(e.target.value) }))}
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2 tabular-nums"
                  />
                  <input
                    type="number"
                    placeholder="زمان آماده‌سازی (روز)"
                    value={editingProd.estimatedPrepDays ?? 10}
                    onChange={(e) => setEditingProd((p) => ({ ...p, estimatedPrepDays: Number(e.target.value) }))}
                    className="rounded-lg border border-[#D8CFC0] px-3 py-2 tabular-nums"
                  />
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={editingProd.active !== false}
                      onChange={(e) => setEditingProd((p) => ({ ...p, active: e.target.checked }))}
                    />
                    محصول فعال باشد
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProd.isDemoSample)}
                      onChange={(e) => setEditingProd((p) => ({ ...p, isDemoSample: e.target.checked }))}
                    />
                    برچسب نمونه آزمایشی
                  </label>
                </div>
                <textarea
                  rows={2}
                  placeholder="توضیحات محصول..."
                  value={editingProd.description || ''}
                  onChange={(e) => setEditingProd((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#143D33] text-white text-xs">
                    ذخیره محصول
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProd(null)}
                    className="px-4 py-2 rounded-lg border border-[#D8CFC0] text-xs"
                  >
                    انصراف
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {products.map((p) => (
                <div key={p.id} className="bg-white border border-[#E5DDD0] rounded-xl p-4 flex justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-mono text-[#8C7B65]" dir="ltr">
                      {p.sku} {p.isDemoSample ? '(نمونه آزمایشی)' : ''}
                    </div>
                    <div className="font-bold text-sm text-[#142620]">{p.name}</div>
                    <div className="text-[#4E5E57]">
                      {p.category} · {p.pricingMode === 'quote_required' ? 'نیازمند قیمت' : formatToman(p.unitPrice)} ·{' '}
                      {p.active ? 'فعال' : 'غیرفعال'}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingProd(p)}
                      className="px-3 py-1.5 rounded border border-[#D8CFC0] hover:bg-[#F4EDE2]"
                    >
                      ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateProduct(p.id, { active: !p.active });
                        loadDashboardData();
                        onProductsChanged();
                      }}
                      className="px-3 py-1.5 rounded border border-[#D8CFC0] text-[#143D33]"
                    >
                      {p.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: STAFF MANAGEMENT */}
        {tab === 'staff' && admin.role === 'owner' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-[#143D33]">مدیریت مدیران، یوزرنیم و رمز عبور همکاران</h2>

            <form onSubmit={handleCreateStaff} className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4 text-xs">
              <h3 className="font-bold text-sm text-[#143D33]">افزودن مدیر یا همکار جدید و فعال‌سازی نام کاربری و رمز عبور</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block font-medium text-[#142620]">نام نمایشی</label>
                  <input
                    type="text"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="مثلاً: طراح اول"
                    required
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-[#142620]">نام کاربری (Username)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={newStaffUsername}
                    onChange={(e) => setNewStaffUsername(e.target.value)}
                    placeholder="designer1"
                    required
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-left font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-[#142620]">رمز عبور (Password)</label>
                  <div className="relative">
                    <input
                      type={showNewStaffPass ? 'text' : 'password'}
                      dir="ltr"
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      placeholder="حداقل ۴ کاراکتر"
                      required
                      minLength={4}
                      className="w-full rounded-lg border border-[#D8CFC0] pl-8 pr-3 py-2 text-left font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewStaffPass((v) => !v)}
                      className="absolute left-2 top-2 text-[#4E5E57] hover:text-[#142620]"
                      aria-label="نمایش رمز عبور"
                    >
                      {showNewStaffPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-[#142620]">نقش دسترسی</label>
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as AdminRole)}
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 bg-white"
                  >
                    <option value="designer">طراح کارت</option>
                    <option value="production">مسئول تولید</option>
                    <option value="owner">مدیر / مالک</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-[#142620]">
                  <input
                    type="checkbox"
                    checked={newStaffActive}
                    onChange={(e) => setNewStaffActive(e.target.checked)}
                  />
                  <span>یوزر و رمز عبور بلافاصله برای این همکار فعال شود</span>
                </label>
                <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#143D33] text-white font-medium hover:bg-[#1B4D3E]">
                  ثبت و فعال‌سازی مدیر جدید
                </button>
              </div>
            </form>

            <div className="bg-white border border-[#E5DDD0] rounded-2xl divide-y divide-[#F0EAE0] text-xs">
              {staff.map((s) => (
                <div key={s.uid} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#142620]">{s.displayName}</span>
                        <span className="font-mono bg-[#F4EDE2] text-[#143D33] px-2 py-0.5 rounded" dir="ltr">
                          {s.username}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            s.active ? 'bg-[#EEF6F2] text-[#143D33]' : 'bg-[#FDF2F2] text-[#8C1D1D]'
                          }`}
                        >
                          {s.active ? 'فعال' : 'غیرفعال'}
                        </span>
                      </div>
                      <div className="text-[#4E5E57]">
                        {ADMIN_ROLE_LABELS[s.role]}
                        {s.lastLoginAt ? ` · آخرین ورود: ${formatTehranDateTime(s.lastLoginAt)}` : ' · هنوز وارد نشده'}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => (editingStaffUid === s.uid ? setEditingStaffUid(null) : startEditStaff(s))}
                        className="px-3 py-1.5 rounded border border-[#D8CFC0] hover:bg-[#F4EDE2]"
                      >
                        {editingStaffUid === s.uid ? 'بستن ویرایش' : 'تنظیم یوزر و پسورد'}
                      </button>
                      {s.uid !== admin.uid && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAdminStaff(s.uid);
                            loadDashboardData();
                          }}
                          className={`px-3 py-1.5 rounded border ${
                            s.active
                              ? 'border-[#E2B4B4] text-[#8C1D1D]'
                              : 'border-[#B8D4C8] bg-[#EEF6F2] text-[#143D33] font-semibold'
                          }`}
                        >
                          {s.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}
                        </button>
                      )}
                    </div>
                  </div>

                  {editingStaffUid === s.uid && (
                    <form onSubmit={handleUpdateStaff} className="p-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="block font-medium">نام نمایشی</label>
                          <input
                            type="text"
                            value={editStaffName}
                            onChange={(e) => setEditStaffName(e.target.value)}
                            required
                            className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block font-medium">نام کاربری (Username)</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={editStaffUsername}
                            onChange={(e) => setEditStaffUsername(e.target.value)}
                            required
                            className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2 text-left font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block font-medium">رمز عبور جدید (در صورت نیاز به تغییر)</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={editStaffPassword}
                            onChange={(e) => setEditStaffPassword(e.target.value)}
                            placeholder="خالی بگذارید اگر تغییر نمی‌کند"
                            className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2 text-left font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block font-medium">نقش</label>
                          <select
                            value={editStaffRole}
                            onChange={(e) => setEditStaffRole(e.target.value as AdminRole)}
                            disabled={s.uid === admin.uid}
                            className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2 disabled:opacity-60"
                          >
                            <option value="designer">طراح کارت</option>
                            <option value="production">مسئول تولید</option>
                            <option value="owner">مدیر / مالک</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        {s.uid !== admin.uid ? (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={editStaffActive}
                              onChange={(e) => setEditStaffActive(e.target.checked)}
                            />
                            <span>حساب فعال باشد</span>
                          </label>
                        ) : (
                          <span className="text-[#4E5E57]">حساب جاری شما (همیشه فعال)</span>
                        )}
                        <div className="flex gap-2">
                          <button type="submit" className="px-4 py-2 rounded-lg bg-[#143D33] text-white font-medium">
                            ذخیره تغییرات
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingStaffUid(null)}
                            className="px-4 py-2 rounded-lg border border-[#D8CFC0] bg-white"
                          >
                            انصراف
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleChangeOwnPassword} className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-3 text-xs">
              <h3 className="font-bold text-sm text-[#143D33]">تغییر رمز عبور حساب فعلی شما ({admin.username})</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block font-medium">رمز عبور فعلی</label>
                  <input
                    type="password"
                    dir="ltr"
                    value={ownCurrPass}
                    onChange={(e) => setOwnCurrPass(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-left font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium">رمز عبور جدید</label>
                  <input
                    type="password"
                    dir="ltr"
                    minLength={4}
                    value={ownNewPass}
                    onChange={(e) => setOwnNewPass(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-left font-mono"
                  />
                </div>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#143D33] text-white font-medium">
                  تغییر رمز عبور من
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 5: SETTINGS & AUDIT LOGS */}
        {tab === 'settings' && admin.role === 'owner' && settings && (
          <div className="space-y-8">
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-5">
              <h2 className="text-xl font-bold text-[#143D33]">تنظیمات فیلدهای اجباری فرم سفارش</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {Object.entries(FORM_FIELD_LABELS).map(([fieldKey, label]) => {
                  const currentRequired = Array.isArray(settings.requiredFormFields) ? settings.requiredFormFields : [];
                  const checked = currentRequired.includes(fieldKey);
                  return (
                    <label key={fieldKey} className="flex items-center gap-2 p-2.5 rounded-lg border border-[#E5DDD0]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...currentRequired, fieldKey]
                            : currentRequired.filter((f) => f !== fieldKey);
                          setSettings({ ...settings, requiredFormFields: next });
                        }}
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="font-medium">آستانه هشدار نزدیکی تاریخ مراسم (روز):</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={settings.urgentDaysThreshold}
                  onChange={(e) =>
                    setSettings({ ...settings, urgentDaysThreshold: Number(e.target.value) || 14 })
                  }
                  className="w-24 rounded-lg border border-[#D8CFC0] px-3 py-2 tabular-nums"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const updated = await api.updateAdminSettings(settings);
                    setSettings(updated);
                    setFeedbackMsg('تنظیمات با موفقیت ذخیره شد.');
                  }}
                  className="px-5 py-2 rounded-lg bg-[#143D33] text-white font-medium"
                >
                  ذخیره تنظیمات
                </button>
              </div>
            </div>

            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-bold text-[#143D33]">گزارش امنیتی و تغییرات (Audit Logs)</h2>
              <div className="divide-y divide-[#F0EAE0] text-xs max-h-96 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                    <div>
                      <strong className="text-[#143D33]">{log.actorName}</strong> ({log.actorRole}) — {log.summary}
                    </div>
                    <span className="text-[#8C7B65] tabular-nums">{formatTehranDateTime(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
