import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Bell, CheckCircle2, FileText, LogOut, MessageSquare } from 'lucide-react';
import { api, setCustomerMemoryToken } from '../lib/api.ts';
import { formatTehranDateTime, formatToman, toPersianDigits } from '../lib/jalali.ts';
import type { NotificationItem, Order, UserSession } from '../types.ts';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '../types.ts';

interface CustomerPortalProps {
  user: UserSession | null;
  selectedOrderId: string | null;
  onUserUpdated: (user: UserSession | null) => void;
  onRequireAuth: () => void;
  onNavigate: (path: string) => void;
}

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  user,
  selectedOrderId,
  onUserUpdated,
  onRequireAuth,
  onNavigate,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fullNameEdit, setFullNameEdit] = useState('');
  const [emailEdit, setEmailEdit] = useState('');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [infoReply, setInfoReply] = useState('');
  const [revisionNote, setRevisionNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullNameEdit(user.fullName || '');
    setEmailEdit(user.email || '');
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        if (selectedOrderId) {
          const res = await api.getMyOrder(selectedOrderId);
          if (!cancelled) setActiveOrder(res?.order ?? null);
        } else {
          const [ordRes, ntfRes] = await Promise.all([api.getMyOrders(), api.getCustomerNotifications()]);
          if (!cancelled) {
            setOrders(Array.isArray(ordRes?.orders) ? ordRes.orders : []);
            setNotifications(Array.isArray(ntfRes?.notifications) ? ntfRes.notifications : []);
            setActiveOrder(null);
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, selectedOrderId]);

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-[#143D33]">حساب کاربری و پیگیری سفارش</h1>
        <p className="text-sm text-[#4E5E57] leading-7">
          برای مشاهده سفارش‌های ثبت‌شده، پاسخ به پیام طراح و تأیید پیش‌طرح نهایی با شماره موبایل خود وارد شوید.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-3 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
        >
          ورود به حساب کاربری
        </button>
      </div>
    );
  }

  const handleLogout = async () => {
    await api.logoutCustomer();
    setCustomerMemoryToken(null);
    onUserUpdated(null);
    onNavigate('/');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await api.updateMe(fullNameEdit, emailEdit);
    onUserUpdated(res.user);
    setProfileMsg('مشخصات حساب با موفقیت ذخیره شد.');
  };

  const handleSendInfoReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !infoReply.trim()) return;
    setActionLoading(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await api.replyToOrder(activeOrder.id, infoReply.trim());
      setActiveOrder(res.order);
      setInfoReply('');
      setActionMsg('پاسخ شما ثبت شد و برای طراح و مدیر ارسال گردید.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت پاسخ ناموفق بود.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleProofDecision = async (decision: 'approved' | 'revision_requested') => {
    if (!activeOrder) return;
    setActionLoading(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await api.submitProofDecision(activeOrder.id, decision, revisionNote.trim());
      setActiveOrder(res.order);
      setRevisionNote('');
      setActionMsg(
        decision === 'approved'
          ? 'طرح نهایی برای چاپ تأیید شد. سفارش شما آماده ورود به مرحله چاپ است.'
          : 'درخواست اصلاح شما برای طراح ثبت شد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت تصمیم ناموفق بود.');
    } finally {
      setActionLoading(false);
    }
  };

  if (selectedOrderId) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/account')}
          className="inline-flex items-center gap-1.5 text-sm text-[#4E5E57] hover:text-[#143D33]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست سفارش‌ها</span>
        </button>

        {loading ? (
          <div className="h-80 bg-white border border-[#E5DDD0] rounded-2xl animate-pulse" />
        ) : !activeOrder ? (
          <div className="bg-white border border-[#E5DDD0] rounded-2xl p-8 text-center space-y-3">
            <p className="text-base font-bold text-[#8C1D1D]">{error || 'سفارش یافت نشد.'}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Summary */}
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0EAE0] pb-4">
                <div>
                  <p className="text-xs text-[#8C7B65]">جزئیات و پیگیری سفارش</p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#143D33] font-mono" dir="ltr">
                    {activeOrder.orderNumber}
                  </h1>
                  <p className="text-xs text-[#4E5E57] mt-1 tabular-nums">
                    ثبت‌شده در {formatTehranDateTime(activeOrder.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div className="px-3 py-1.5 rounded-lg border border-[#B8D4C8] bg-[#EEF6F2] text-[#143D33] font-semibold">
                    وضعیت سفارش: {ORDER_STATUS_LABELS[activeOrder.status]}
                  </div>
                  <div className="px-3 py-1.5 rounded-lg border border-[#E5DDD0] bg-[#FBF8F3] text-[#142620] font-medium">
                    پرداخت: {PAYMENT_STATUS_LABELS[activeOrder.paymentStatus]}
                  </div>
                </div>
              </div>

              {activeOrder.isUrgentWedding && (
                <div className="rounded-lg border border-[#E8D5B7] bg-[#FDF8EF] p-3 text-xs text-[#7B4B19] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activeOrder.urgencyWarning}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#8C7B65] block">مبلغ کل</span>
                  <strong className="text-[#143D33] tabular-nums">
                    {activeOrder.totalAmount !== null
                      ? formatToman(activeOrder.totalAmount)
                      : 'در انتظار اعلام قیمت مدیر'}
                  </strong>
                  {activeOrder.priceBreakdownNote && (
                    <span className="block text-xs text-[#4E5E57] mt-0.5">{activeOrder.priceBreakdownNote}</span>
                  )}
                </div>
                <div>
                  <span className="text-xs text-[#8C7B65] block">مراسم عروس و داماد</span>
                  <strong>
                    {activeOrder.ceremonyInfo.brideName} و {activeOrder.ceremonyInfo.groomName}
                  </strong>
                  <span className="block text-xs text-[#4E5E57] tabular-nums">
                    {toPersianDigits(activeOrder.ceremonyInfo.weddingDateJalali)} · ساعت{' '}
                    {toPersianDigits(activeOrder.ceremonyInfo.ceremonyTime)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#8C7B65] block">تأیید طرح نهایی برای چاپ</span>
                  <strong className={activeOrder.proofApprovedByCustomer ? 'text-[#143D33]' : 'text-[#7B4B19]'}>
                    {activeOrder.proofApprovedByCustomer ? 'تأییدشده توسط شما' : 'هنوز تأیید نشده است'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Info Request Box */}
            {(activeOrder.status === 'needs_info' || activeOrder.customerInfoRequest) && (
              <div className="bg-[#FDF8EF] border border-[#E8D5B7] rounded-2xl p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#7B4B19] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4" />
                    درخواست تکمیل اطلاعات از سوی فروشگاه
                  </h2>
                  <p className="text-sm text-[#142620]">{activeOrder.customerInfoRequest}</p>
                  {activeOrder.customerInfoReply && (
                    <p className="text-xs text-[#143D33] bg-white border border-[#E5DDD0] rounded-lg p-3 mt-2">
                      <strong>پاسخ قبلی شما:</strong> {activeOrder.customerInfoReply}
                    </p>
                  )}
                </div>
                <form onSubmit={handleSendInfoReply} className="space-y-3">
                  <textarea
                    rows={3}
                    value={infoReply}
                    onChange={(e) => setInfoReply(e.target.value)}
                    placeholder="اطلاعات یا توضیحات تکمیلی درخواستی را اینجا بنویسید..."
                    className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2 text-sm"
                    required
                  />
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-5 py-2 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
                  >
                    {actionLoading ? 'در حال ارسال...' : 'ثبت پاسخ و ارسال به فروشگاه'}
                  </button>
                </form>
              </div>
            )}

            {/* Design Proof Versions & Customer Approval */}
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#143D33]">نسخه‌های پیش‌طرح و تأیید نهایی چاپ</h2>
              {(activeOrder.designVersions || []).length === 0 ? (
                <p className="text-sm text-[#4E5E57]">
                  هنوز نمونه پیش‌طرحی توسط طراح بارگذاری نشده است. پس از آماده‌سازی، پیش‌طرح در همین بخش برای بررسی و تأیید شما نمایش داده می‌شود.
                </p>
              ) : (
                <div className="space-y-4">
                  {(activeOrder.designVersions || []).map((ver) => (
                    <div
                      key={ver.version}
                      className="border border-[#E5DDD0] rounded-xl p-4 bg-[#FBF8F3] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#143D33] tabular-nums">
                          نسخه {toPersianDigits(ver.version)} · {ver.fileName}
                        </span>
                        <span className="text-[#4E5E57] tabular-nums">
                          ارسال توسط {ver.uploadedByName} در {formatTehranDateTime(ver.uploadedAt)}
                        </span>
                      </div>
                      {ver.designerNote && <p className="text-xs text-[#4E5E57]">توضیح طراح: {ver.designerNote}</p>}
                      {ver.mimeType.startsWith('image/') ? (
                        <div className="max-w-lg rounded-lg overflow-hidden border border-[#E5DDD0] bg-white">
                          <img src={ver.fileUrl} alt={`پیش‌طرح نسخه ${ver.version}`} className="w-full h-auto" />
                        </div>
                      ) : (
                        <a
                          href={ver.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#143D33] underline"
                        >
                          <FileText className="w-4 h-4" />
                          مشاهده فایل PDF پیش‌طرح
                        </a>
                      )}
                      {ver.customerDecision && ver.customerDecision !== 'pending' && (
                        <div className="text-xs text-[#142620] pt-1">
                          تصمیم شما:{' '}
                          <strong>
                            {ver.customerDecision === 'approved' ? 'تأییدشده برای چاپ' : 'درخواست اصلاح'}
                          </strong>
                          {ver.customerFeedback ? ` — ${ver.customerFeedback}` : ''}
                        </div>
                      )}
                    </div>
                  ))}

                  {activeOrder.status === 'proof_ready' && (
                    <div className="border-t border-[#E5DDD0] pt-4 space-y-3">
                      <p className="text-xs text-[#7B4B19]">
                        لطفاً املای نام‌ها، تاریخ، ساعت و نشانی را در آخرین پیش‌طرح به‌دقت بررسی کنید. پس از تأیید نهایی، کارت وارد مرحله چاپ می‌شود.
                      </p>
                      <textarea
                        rows={2}
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                        placeholder="در صورت نیاز به اصلاح، موارد دقیق را بنویسید (برای تأیید نهایی اختیاری است)..."
                        className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                      />
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleProofDecision('approved')}
                          className="px-5 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] inline-flex items-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>تأیید نهایی طرح برای چاپ</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleProofDecision('revision_requested')}
                          className="px-5 py-2.5 rounded-lg border border-[#8C1D1D] text-[#8C1D1D] text-sm font-medium hover:bg-[#FDF2F2]"
                        >
                          درخواست اصلاح طرح
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {actionMsg && (
                <div className="rounded-lg border border-[#B8D4C8] bg-[#EEF6F2] p-3 text-xs text-[#143D33]">
                  {actionMsg}
                </div>
              )}
              {error && (
                <div className="rounded-lg border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-xs text-[#8C1D1D]">
                  {error}
                </div>
              )}
            </div>

            {/* Items, Exact Texts, Ceremony & Delivery */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-3 text-sm">
                <h2 className="font-bold text-[#143D33] border-b border-[#F0EAE0] pb-2">اقلام سفارش</h2>
                {(activeOrder.items || []).map((item, idx) => (
                  <div key={idx} className="pb-3 border-b border-[#F0EAE0] last:border-b-0 space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{item.name}</span>
                      <span className="tabular-nums">{toPersianDigits(item.quantity)} عدد</span>
                    </div>
                    <p className="text-xs text-[#8C7B65] tabular-nums" dir="ltr">
                      {item.sku}
                    </p>
                    <p className="text-xs text-[#4E5E57]">{Object.values(item.selectedOptions || {}).join(' · ')}</p>
                    <p className="text-xs font-medium text-[#143D33] tabular-nums">
                      {item.lineTotal !== null ? formatToman(item.lineTotal) : 'نیازمند اعلام قیمت'}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-3 text-sm">
                <h2 className="font-bold text-[#143D33] border-b border-[#F0EAE0] pb-2">نشانی مراسم و نشانی تحویل</h2>
                <p>
                  <strong>تالار مراسم:</strong> {activeOrder.ceremonyInfo.venueName} — {activeOrder.ceremonyInfo.venueAddress}
                </p>
                <p className="pt-2 border-t border-[#F0EAE0]">
                  <strong>تحویل‌گیرنده:</strong> {activeOrder.deliveryInfo.recipientName} (
                  <span dir="ltr">{activeOrder.deliveryInfo.recipientPhone}</span>)
                </p>
                <p>
                  <strong>آدرس ارسال سفارش:</strong> {activeOrder.deliveryInfo.deliveryAddress}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
              <h2 className="font-bold text-[#143D33]">متن دقیق ثبت‌شده روی کارت</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3">
                  <span className="text-xs text-[#8C7B65] block mb-1">متن روی کارت:</span>
                  <pre className="whitespace-pre-wrap font-sans leading-7">{activeOrder.cardText.frontText || '—'}</pre>
                </div>
                <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3">
                  <span className="text-xs text-[#8C7B65] block mb-1">متن داخل کارت:</span>
                  <pre className="whitespace-pre-wrap font-sans leading-7">{activeOrder.cardText.insideText || '—'}</pre>
                </div>
              </div>
            </div>

            {/* Messages & Status History */}
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 space-y-4">
              <h2 className="font-bold text-[#143D33]">تاریخچه وضعیت و پیام‌های فروشگاه</h2>
              <div className="space-y-3">
                {(activeOrder.statusHistory || []).map((h, i) => (
                  <div key={i} className="flex flex-wrap items-start justify-between gap-2 text-xs border-b border-[#F0EAE0] pb-2.5">
                    <div>
                      <span className="font-bold text-[#143D33]">{ORDER_STATUS_LABELS[h.status]}</span>
                      <span className="text-[#4E5E57]"> — {h.note}</span>
                    </div>
                    <span className="text-[#8C7B65] tabular-nums">{formatTehranDateTime(h.timestamp)}</span>
                  </div>
                ))}
              </div>
              {(activeOrder.notes || []).length > 0 && (
                <div className="pt-2 space-y-2">
                  <h3 className="text-xs font-bold text-[#8C7B65]">پیام‌های ثبت‌شده:</h3>
                  {(activeOrder.notes || []).map((n) => (
                    <div key={n.id} className="rounded-lg bg-[#FBF8F3] border border-[#E5DDD0] p-3 text-xs space-y-1">
                      <div className="flex justify-between text-[#8C7B65]">
                        <span>{n.authorName}</span>
                        <span className="tabular-nums">{formatTehranDateTime(n.createdAt)}</span>
                      </div>
                      <p className="text-[#142620]">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DDD0] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#143D33]">حساب کاربری و سفارش‌های من</h1>
          <p className="text-sm text-[#4E5E57] mt-1 tabular-nums">
            شماره موبایل تأییدشده: <strong dir="ltr">{user.phone}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="px-4 py-2 rounded-lg border border-[#D8CFC0] text-xs font-medium text-[#8C1D1D] hover:bg-[#FDF2F2] inline-flex items-center gap-1.5"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج از حساب</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#143D33]">فهرست سفارش‌های شما</h2>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="text-xs font-semibold text-[#143D33] underline"
            >
              ثبت سفارش جدید
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-28 bg-white border border-[#E5DDD0] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : (orders || []).length === 0 ? (
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#142620]">هنوز سفارشی با این شماره موبایل ثبت نکرده‌اید.</p>
              <button
                type="button"
                onClick={() => onNavigate('/products')}
                className="px-5 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium"
              >
                مشاهده کارت‌های عروسی
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {(orders || []).map((order) => (
                <div
                  key={order.id}
                  className="bg-white border border-[#E5DDD0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8C7B65] tabular-nums">
                      <span className="font-mono font-bold text-[#143D33]" dir="ltr">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>مراسم: {toPersianDigits(order.ceremonyInfo?.weddingDateJalali || '—')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{toPersianDigits((order.items || []).length)} ردیف</span>
                    </div>
                    <h3 className="text-base font-bold text-[#142620]">
                      {order.ceremonyInfo.brideName} و {order.ceremonyInfo.groomName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-semibold text-[#143D33]">
                        وضعیت: {ORDER_STATUS_LABELS[order.status]}
                      </span>
                      <span className="text-[#4E5E57]">
                        پرداخت: {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                      </span>
                      <span className="font-bold text-[#142620] tabular-nums">
                        {order.totalAmount !== null ? formatToman(order.totalAmount) : 'نیازمند اعلام قیمت'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/account/orders/${order.id}`)}
                    className="px-4 py-2 rounded-lg bg-[#143D33] text-[#FBF8F3] text-xs font-medium hover:bg-[#1B4D3E] whitespace-nowrap self-start sm:self-center"
                  >
                    جزئیات و پیگیری
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-6">
          {/* Profile Form */}
          <form onSubmit={handleSaveProfile} className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[#143D33]">مشخصات حساب</h2>
            <div className="space-y-1">
              <label className="block text-xs text-[#4E5E57]">نام و نام خانوادگی</label>
              <input
                type="text"
                value={fullNameEdit}
                onChange={(e) => setFullNameEdit(e.target.value)}
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[#4E5E57]">ایمیل (اختیاری)</label>
              <input
                type="email"
                dir="ltr"
                value={emailEdit}
                onChange={(e) => setEmailEdit(e.target.value)}
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm text-left"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-lg border border-[#143D33] text-[#143D33] text-xs font-semibold hover:bg-[#F4EDE2]"
            >
              ذخیره مشخصات
            </button>
            {profileMsg && <p className="text-xs text-[#143D33]">{profileMsg}</p>}
          </form>

          {/* Notifications */}
          <div className="bg-white border border-[#E5DDD0] rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#143D33] flex items-center gap-2">
              <Bell className="w-4 h-4" />
              اعلان‌های سفارش
            </h2>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#4E5E57]">اعلان جدیدی ثبت نشده است.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {(notifications || []).map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      n.read ? 'border-[#E5DDD0] bg-white' : 'border-[#B8D4C8] bg-[#EEF6F2]'
                    }`}
                  >
                    <div className="flex justify-between gap-2 font-semibold text-[#142620]">
                      <span>{n.title}</span>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.markCustomerNotificationRead(n.id);
                            setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                          }}
                          className="text-[#143D33] underline shrink-0"
                        >
                          خوانده شد
                        </button>
                      )}
                    </div>
                    <p className="text-[#4E5E57] leading-5">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
