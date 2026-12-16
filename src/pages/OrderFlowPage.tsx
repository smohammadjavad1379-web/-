import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Lock, Paperclip, Trash2 } from 'lucide-react';
import { JalaliDateInput } from '../components/JalaliDateInput.tsx';
import { api } from '../lib/api.ts';
import { daysUntilJalaliDate, formatToman, toPersianDigits } from '../lib/jalali.ts';
import type {
  CartItem,
  Order,
  OrderAttachment,
  Product,
  StoreSettings,
  SystemIntegrationStatus,
  UserSession,
} from '../types.ts';
import { FORM_FIELD_LABELS } from '../types.ts';

export interface OrderDraftState {
  customerName: string;
  customerEmail: string;
  brideName: string;
  groomName: string;
  hostsName: string;
  weddingDateJalali: string;
  ceremonyTime: string;
  venueName: string;
  venueAddress: string;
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
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  postalCode: string;
  deliveryNotes: string;
  attachments: OrderAttachment[];
}

interface OrderFlowPageProps {
  mode: 'form' | 'review' | 'confirmed';
  user: UserSession | null;
  cart: CartItem[];
  products: Product[];
  settings: StoreSettings | null;
  systemStatus: SystemIntegrationStatus | null;
  draft: OrderDraftState;
  setDraft: React.Dispatch<React.SetStateAction<OrderDraftState>>;
  confirmedOrder: Order | null;
  onOrderCreated: (order: Order) => void;
  onRequireAuth: () => void;
  onNavigate: (path: string) => void;
}

export const OrderFlowPage: React.FC<OrderFlowPageProps> = ({
  mode,
  user,
  cart,
  products,
  settings,
  systemStatus,
  draft,
  setDraft,
  confirmedOrder,
  onOrderCreated,
  onRequireAuth,
  onNavigate,
}) => {
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `idk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

  const requiredSet = useMemo(
    () => new Set(settings?.requiredFormFields || []),
    [settings?.requiredFormFields]
  );

  const isReq = (field: string) => requiredSet.has(field);

  const safeCart = Array.isArray(cart) ? cart : [];
  const safeProducts = Array.isArray(products) ? products : [];
  const safeAttachments = Array.isArray(draft?.attachments) ? draft.attachments : [];

  const enrichedCart = useMemo(() => {
    return safeCart
      .map((item) => {
        const product = safeProducts.find((p) => p.id === item.productId);
        if (!product) return null;
        const productOptions = Array.isArray(product.options) ? product.options : [];
        const selectedOpts = item.selectedOptions || {};
        const delta = productOptions.reduce((s, g) => {
          const m = (Array.isArray(g.choices) ? g.choices : []).find((c) => c.label === selectedOpts[g.id]);
          return s + (m?.priceDelta || 0);
        }, 0);
        const unit = product.pricingMode === 'fixed' && product.unitPrice !== null ? product.unitPrice + delta : null;
        return { item, product, unit, lineTotal: unit !== null ? unit * item.quantity : null };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [safeCart, safeProducts]);

  const maxPrepDays = enrichedCart.reduce((m, e) => Math.max(m, e.product.estimatedPrepDays), 0);
  const daysLeft = draft.weddingDateJalali ? daysUntilJalaliDate(draft.weddingDateJalali) : null;
  const urgentThreshold = Math.max(settings?.urgentDaysThreshold || 14, maxPrepDays + 3);
  const isUrgent = daysLeft !== null && daysLeft <= urgentThreshold;

  const hasQuoteItems = enrichedCart.some((e) => e.lineTotal === null);
  const totalFixed = enrichedCart.reduce((s, e) => s + (e.lineTotal ?? 0), 0);

  if (mode === 'confirmed' && confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="bg-white border border-[#B8D4C8] rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-8 h-8 text-[#143D33] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#143D33]">
                سفارش شما با موفقیت ثبت شد
              </h1>
              <p className="text-sm text-[#4E5E57]">
                اطلاعات سفارش در پایگاه داده ذخیره گردید و در پنل طراحی فروشگاه قابل مشاهده است.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0] p-4">
            <div>
              <span className="block text-xs text-[#4E5E57]">شماره پیگیری سفارش</span>
              <span className="text-base font-bold font-mono text-[#143D33]" dir="ltr">
                {confirmedOrder.orderNumber}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#4E5E57]">وضعیت فعلی</span>
              <span className="text-sm font-semibold text-[#142620]">
                {confirmedOrder.hasQuoteItems ? 'در انتظار اعلام قیمت' : 'سفارش جدید'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#4E5E57]">مبلغ سفارش</span>
              <span className="text-sm font-bold text-[#143D33] tabular-nums">
                {confirmedOrder.totalAmount !== null
                  ? formatToman(confirmedOrder.totalAmount)
                  : 'نیازمند اعلام قیمت'}
              </span>
            </div>
          </div>

          {confirmedOrder.isUrgentWedding && (
            <div className="rounded-lg border border-[#E8D5B7] bg-[#FDF8EF] p-3 text-xs text-[#7B4B19] leading-6">
              <strong>هشدار نزدیکی تاریخ مراسم:</strong> {confirmedOrder.urgencyWarning}
            </div>
          )}

          <div className="rounded-lg border border-[#E5DDD0] bg-[#FBF8F3] p-4 text-xs text-[#4E5E57] leading-6 space-y-1">
            <p className="font-semibold text-[#142620]">وضعیت اعلان‌ها و پرداخت:</p>
            <p>{confirmedOrder.paymentNote}</p>
            {!systemStatus?.smsConfigured && (
              <p>سرویس ارسال پیامک/ایمیل بیرونی هنوز پیکربندی نشده است؛ تمام اعلان‌ها و پیش‌طرح‌ها داخل حساب کاربری شما ثبت می‌شوند.</p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate(`/account/orders/${confirmedOrder.id}`)}
              className="px-5 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
            >
              مشاهده و پیگیری سفارش
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/account')}
              className="px-5 py-2.5 rounded-lg border border-[#D8CFC0] text-sm text-[#142620] hover:bg-[#F4EDE2]"
            >
              فهرست سفارش‌های من
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user || !user.phoneVerified) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E5DDD0] rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-8 h-8 text-[#143D33] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#143D33]">برای ثبت سفارش ابتدا وارد حساب کاربری شوید</h1>
          <p className="text-sm text-[#4E5E57] leading-7">
            با ورود از طریق شماره موبایل و رمز عبور، سفارش به‌صورت امن به حساب شما متصل می‌شود و می‌توانید پیش‌طرح نهایی را تأیید یا اصلاح کنید. اقلام سبد خرید شما حفظ شده‌اند.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-6 py-3 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
          >
            ورود یا ثبت‌نام با شماره موبایل و رمز عبور
          </button>
        </div>
      </div>
    );
  }

  if (enrichedCart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E5DDD0] rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#143D33]">هنوز محصولی در سبد خرید انتخاب نشده است</h1>
          <p className="text-sm text-[#4E5E57]">ابتدا یک یا چند کارت عروسی را از کاتالوگ انتخاب کنید.</p>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="px-6 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium"
          >
            مشاهده محصولات
          </button>
        </div>
      </div>
    );
  }

  const validateAllSteps = (): string | null => {
    const fieldValues: Record<string, string> = {
      customerName: draft.customerName,
      customerEmail: draft.customerEmail,
      brideName: draft.brideName,
      groomName: draft.groomName,
      hostsName: draft.hostsName,
      weddingDateJalali: draft.weddingDateJalali,
      ceremonyTime: draft.ceremonyTime,
      venueName: draft.venueName,
      venueAddress: draft.venueAddress,
      frontText: draft.frontText,
      insideText: draft.insideText,
      backText: draft.backText,
      hostText: draft.hostText,
      desiredDeliveryJalali: draft.desiredDeliveryJalali,
      recipientName: draft.recipientName,
      recipientPhone: draft.recipientPhone,
      deliveryAddress: draft.deliveryAddress,
      postalCode: draft.postalCode,
    };

    for (const f of settings?.requiredFormFields || []) {
      if (!fieldValues[f] || !fieldValues[f].trim()) {
        return `لطفاً فیلد الزامی «${FORM_FIELD_LABELS[f] || f}» را تکمیل کنید.`;
      }
    }
    return null;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 5 * 1024 * 1024) {
      setError('حجم فایل پیوست نباید بیشتر از ۵ مگابایت باشد.');
      return;
    }
    setUploading(true);
    try {
      const res = await api.uploadFile(file, 'customer_ref');
      setDraft((prev) => ({
        ...prev,
        attachments: [...prev.attachments, res.attachment],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری فایل ناموفق بود.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleGoReview = () => {
    const msg = validateAllSteps();
    if (msg) {
      setError(msg);
      return;
    }
    setError(null);
    onNavigate('/order/review');
  };

  const handleFinalSubmit = async () => {
    const msg = validateAllSteps();
    if (msg) {
      setError(msg);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        customerName: draft.customerName,
        customerEmail: draft.customerEmail,
        items: enrichedCart.map((e) => ({
          productId: e.product.id,
          quantity: e.item.quantity,
          selectedOptions: e.item.selectedOptions,
          itemNotes: e.item.itemNotes,
        })),
        ceremonyInfo: {
          brideName: draft.brideName,
          groomName: draft.groomName,
          hostsName: draft.hostsName,
          weddingDateJalali: draft.weddingDateJalali,
          ceremonyTime: draft.ceremonyTime,
          venueName: draft.venueName,
          venueAddress: draft.venueAddress,
        },
        cardText: {
          frontText: draft.frontText,
          insideText: draft.insideText,
          backText: draft.backText,
          hostText: draft.hostText,
          poemOrVerse: draft.poemOrVerse,
          designStyle: draft.designStyle,
          suggestedColors: draft.suggestedColors,
          cardLanguage: draft.cardLanguage,
          preferredFont: draft.preferredFont,
          desiredMood: draft.desiredMood,
          designerNotes: draft.designerNotes,
          desiredDeliveryJalali: draft.desiredDeliveryJalali,
        },
        deliveryInfo: {
          recipientName: draft.recipientName,
          recipientPhone: draft.recipientPhone,
          deliveryAddress: draft.deliveryAddress,
          postalCode: draft.postalCode,
          deliveryNotes: draft.deliveryNotes,
        },
        attachmentIds: draft.attachments.map((a) => a.id),
      };

      const res = await api.createOrder(payload, idempotencyKey);
      onOrderCreated(res.order);
      onNavigate(`/order/confirmed/${res.order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت سفارش با خطا مواجه شد.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'review') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="space-y-2 border-b border-[#E5DDD0] pb-4">
          <p className="text-xs text-[#8C7B65]">گام پایانی پیش از ثبت در پایگاه داده</p>
          <h1 className="font-display text-3xl font-bold text-[#143D33]">بازبینی دقیق اطلاعات سفارش</h1>
          <p className="text-sm text-[#4E5E57]">
            لطفاً املای نام عروس و داماد، تاریخ شمسی مراسم، متن قابل چاپ و نشانی ارسال را به‌دقت بررسی کنید.
          </p>
        </div>

        {isUrgent && (
          <div className="rounded-xl border border-[#E8D5B7] bg-[#FDF8EF] p-4 flex items-start gap-3 text-xs text-[#7B4B19] leading-6">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <strong>هشدار نزدیکی تاریخ مراسم:</strong> تا تاریخ مراسم ({toPersianDigits(draft.weddingDateJalali)}) حدود{' '}
              {toPersianDigits(daysLeft ?? 0)} روز باقی مانده است، در حالی که زمان آماده‌سازی حدود {toPersianDigits(maxPrepDays)} روز کاری است.
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E5DDD0] rounded-xl p-5 space-y-2 text-sm">
            <h2 className="font-bold text-[#143D33] border-b border-[#F0EAE0] pb-2">اطلاعات سفارش‌دهنده و مراسم</h2>
            <p>سفارش‌دهنده: <strong>{draft.customerName}</strong></p>
            <p className="tabular-nums">موبایل تأییدشده: <strong dir="ltr">{user.phone}</strong></p>
            {draft.customerEmail && <p>ایمیل: {draft.customerEmail}</p>}
            <p>عروس و داماد: <strong>{draft.brideName} و {draft.groomName}</strong></p>
            <p>میزبانان: {draft.hostsName}</p>
            <p className="tabular-nums">تاریخ و ساعت مراسم: {toPersianDigits(draft.weddingDateJalali)} · ساعت {toPersianDigits(draft.ceremonyTime)}</p>
            <p>تالار / محل مراسم: {draft.venueName}</p>
            <p className="text-xs text-[#4E5E57]">آدرس محل مراسم: {draft.venueAddress}</p>
          </div>

          <div className="bg-white border border-[#E5DDD0] rounded-xl p-5 space-y-2 text-sm">
            <h2 className="font-bold text-[#143D33] border-b border-[#F0EAE0] pb-2">اطلاعات تحویل سفارش (جدا از محل مراسم)</h2>
            <p>تحویل‌گیرنده: <strong>{draft.recipientName}</strong></p>
            <p className="tabular-nums">تلفن تحویل‌گیرنده: <strong dir="ltr">{draft.recipientPhone}</strong></p>
            <p>آدرس ارسال: {draft.deliveryAddress}</p>
            {draft.postalCode && <p className="tabular-nums">کد پستی: {draft.postalCode}</p>}
            {draft.deliveryNotes && <p className="text-xs text-[#4E5E57]">توضیح تحویل: {draft.deliveryNotes}</p>}
          </div>
        </div>

        {/* Exact Printable Card Text Preview */}
        <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EAE0] pb-3">
            <h2 className="font-bold text-[#143D33]">متن عینی ذخیره‌شده برای چاپ</h2>
            <span className="text-xs text-[#8C1D1D]">
              توجه: پیش‌نمایش طرح نهایی چاپ نیست و طرح نهایی پس از آماده‌سازی باید توسط شما تأیید شود.
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3 space-y-1">
              <span className="text-xs font-semibold text-[#8C7B65]">متن روی کارت:</span>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#142620]">{draft.frontText || '—'}</pre>
            </div>
            <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3 space-y-1">
              <span className="text-xs font-semibold text-[#8C7B65]">متن داخل کارت:</span>
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#142620]">{draft.insideText || '—'}</pre>
            </div>
            {draft.backText && (
              <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3 space-y-1">
                <span className="text-xs font-semibold text-[#8C7B65]">متن پشت کارت:</span>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#142620]">{draft.backText}</pre>
              </div>
            )}
            {(draft.hostText || draft.poemOrVerse) && (
              <div className="bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3 space-y-1">
                <span className="text-xs font-semibold text-[#8C7B65]">متن میزبان و شعر/آیه:</span>
                <pre className="whitespace-pre-wrap font-sans text-sm leading-7 text-[#142620]">
                  {[draft.hostText, draft.poemOrVerse].filter(Boolean).join('\n\n')}
                </pre>
              </div>
            )}
          </div>
          {draft.designerNotes && (
            <div className="rounded-lg border border-[#E5DDD0] bg-[#F4EDE2]/50 p-3 text-xs text-[#4E5E57]">
              <strong>یادداشت جداگانه طراح (روی کارت چاپ نمی‌شود):</strong> {draft.designerNotes}
            </div>
          )}
        </div>

        {/* Items & Pricing Summary */}
        <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-4">
          <h2 className="font-bold text-[#143D33]">اقلام انتخاب‌شده و وضعیت مالی</h2>
          <div className="divide-y divide-[#F0EAE0] text-sm">
            {enrichedCart.map((e) => (
              <div key={e.item.cartItemId} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{e.product.name}</span>{' '}
                  <span className="text-xs text-[#8C7B65] tabular-nums" dir="ltr">
                    ({e.product.sku})
                  </span>
                  <div className="text-xs text-[#4E5E57]">
                    تعداد: {toPersianDigits(e.item.quantity)} عدد ·{' '}
                    {Object.values(e.item.selectedOptions).join(' / ')}
                  </div>
                </div>
                <div className="font-bold text-[#143D33] tabular-nums">
                  {e.lineTotal !== null ? formatToman(e.lineTotal) : 'نیازمند اعلام قیمت'}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-[#E5DDD0] pt-4 flex items-center justify-between text-base font-bold text-[#143D33]">
            <span>مبلغ کل سفارش:</span>
            <span className="tabular-nums">{hasQuoteItems ? 'در انتظار اعلام قیمت مدیر' : formatToman(totalFixed)}</span>
          </div>
          {!systemStatus?.paymentGatewayConfigured && (
            <p className="text-xs text-[#4E5E57] bg-[#FBF8F3] border border-[#E5DDD0] rounded-lg p-3">
              پرداخت آنلاین در حال حاضر متصل نیست؛ سفارش با وضعیت پرداخت «پرداخت‌نشده / در انتظار هماهنگی» ثبت می‌شود.
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-sm text-[#8C1D1D]">{error}</div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/order')}
            className="px-5 py-2.5 rounded-lg border border-[#D8CFC0] text-sm text-[#142620] hover:bg-[#F4EDE2]"
          >
            ویرایش اطلاعات
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleFinalSubmit}
            className="px-7 py-3 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-semibold hover:bg-[#1B4D3E] disabled:opacity-60"
          >
            {submitting ? 'در حال ثبت نهایی در سرور...' : 'تأیید و ثبت نهایی سفارش'}
          </button>
        </div>
      </div>
    );
  }

  // Multi-Step Form Mode
  const steps = [
    { id: 1, title: 'اطلاعات مشتری' },
    { id: 2, title: 'اطلاعات مراسم' },
    { id: 3, title: 'متن کارت و طراحی' },
    { id: 4, title: 'نشانی تحویل' },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#143D33]">فرم مرحله‌ای ثبت سفارش کارت عروسی</h1>
        <p className="text-sm text-[#4E5E57]">
          شماره موبایل تأییدشده حساب شما: <strong dir="ltr">{user.phone}</strong>
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {steps.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`p-3 rounded-xl border text-right text-xs font-medium transition-colors ${
              step === s.id
                ? 'border-[#143D33] bg-[#143D33] text-[#FBF8F3]'
                : 'border-[#E5DDD0] bg-white text-[#4E5E57] hover:border-[#8C7B65]'
            }`}
          >
            <span className="block opacity-75 tabular-nums">مرحله ۰{toPersianDigits(s.id)}</span>
            <span className="font-bold text-sm">{s.title}</span>
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E5DDD0] rounded-2xl p-6 sm:p-8 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#143D33]">۱. اطلاعات سفارش‌دهنده</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  نام و نام خانوادگی {isReq('customerName') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  value={draft.customerName}
                  onChange={(e) => setDraft((p) => ({ ...p, customerName: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm focus:border-[#143D33] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">شماره موبایل تأییدشده</label>
                <input
                  type="text"
                  dir="ltr"
                  value={user.phone}
                  readOnly
                  className="w-full rounded-lg border border-[#E5DDD0] bg-[#FBF8F3] px-3 py-2.5 text-sm text-left text-[#4E5E57] tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                ایمیل (اختیاری) {isReq('customerEmail') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <input
                type="email"
                dir="ltr"
                value={draft.customerEmail}
                onChange={(e) => setDraft((p) => ({ ...p, customerEmail: e.target.value }))}
                placeholder="example@mail.com"
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm text-left focus:border-[#143D33] focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#143D33]">۲. اطلاعات مراسم عروسی</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  نام عروس {isReq('brideName') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  value={draft.brideName}
                  onChange={(e) => setDraft((p) => ({ ...p, brideName: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  نام داماد {isReq('groomName') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  value={draft.groomName}
                  onChange={(e) => setDraft((p) => ({ ...p, groomName: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                نام میزبان یا میزبانان {isReq('hostsName') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <input
                type="text"
                value={draft.hostsName}
                onChange={(e) => setDraft((p) => ({ ...p, hostsName: e.target.value }))}
                placeholder="مثلاً: خانواده‌های محترم رضایی و کریمی"
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <JalaliDateInput
                id="wedding-date"
                label="تاریخ شمسی مراسم"
                required={isReq('weddingDateJalali')}
                value={draft.weddingDateJalali}
                onChange={(v) => setDraft((p) => ({ ...p, weddingDateJalali: v }))}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  ساعت مراسم {isReq('ceremonyTime') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  value={draft.ceremonyTime}
                  onChange={(e) => setDraft((p) => ({ ...p, ceremonyTime: e.target.value }))}
                  placeholder="مثلاً: ۱۸:۳۰ الی ۲۳:۰۰"
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            {isUrgent && (
              <div className="rounded-lg border border-[#E8D5B7] bg-[#FDF8EF] p-3 text-xs text-[#7B4B19] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  هشدار: فاصله تاریخ انتخاب‌شده تا مراسم ({toPersianDigits(daysLeft ?? 0)} روز) به زمان آماده‌سازی محصولات ({toPersianDigits(maxPrepDays)} روز کاری) نزدیک است.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                نام تالار یا محل برگزاری {isReq('venueName') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <input
                type="text"
                value={draft.venueName}
                onChange={(e) => setDraft((p) => ({ ...p, venueName: e.target.value }))}
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                آدرس کامل محل مراسم (جهت چاپ روی کارت) {isReq('venueAddress') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <textarea
                rows={2}
                value={draft.venueAddress}
                onChange={(e) => setDraft((p) => ({ ...p, venueAddress: e.target.value }))}
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#143D33]">۳. متن دقیق چاپ و توضیحات طراحی</h2>
              <p className="text-xs text-[#7B4B19] bg-[#FDF8EF] border border-[#E8D5B7] rounded-lg p-3 leading-6">
                تمامی متن‌های این بخش (املای نام‌ها، ترتیب خطوط و علائم نگارشی) عیناً بدون ویرایش خودکار ذخیره می‌شوند. یادداشت‌های مربوط به طراح را فقط در فیلد «توضیحات جداگانه برای طراح» بنویسید تا روی کارت چاپ نشوند.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                متن روی کارت یا جلد {isReq('frontText') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <textarea
                rows={3}
                value={draft.frontText}
                onChange={(e) => setDraft((p) => ({ ...p, frontText: e.target.value }))}
                placeholder="نام عروس و داماد یا عبارت روی جلد یا کارت اصلی..."
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm leading-7"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                متن داخل کارت {isReq('insideText') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <textarea
                rows={5}
                value={draft.insideText}
                onChange={(e) => setDraft((p) => ({ ...p, insideText: e.target.value }))}
                placeholder="متن کامل دعوت، نام خانواده‌ها، زمان و نشانی تالار با ترتیب خطوط دلخواه..."
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm leading-7"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  متن پشت کارت (اختیاری) {isReq('backText') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <textarea
                  rows={2}
                  value={draft.backText}
                  onChange={(e) => setDraft((p) => ({ ...p, backText: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  متن میزبان / نام والدین {isReq('hostText') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <textarea
                  rows={2}
                  value={draft.hostText}
                  onChange={(e) => setDraft((p) => ({ ...p, hostText: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">شعر، آیه یا عبارت دلخواه (اختیاری)</label>
              <textarea
                rows={2}
                value={draft.poemOrVerse}
                onChange={(e) => setDraft((p) => ({ ...p, poemOrVerse: e.target.value }))}
                placeholder="به‌نام آنکه جان را فکرت آموخت..."
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
              />
            </div>

            {/* Design Preferences (Not printed) */}
            <div className="border-t border-[#E5DDD0] pt-5 space-y-4">
              <h3 className="text-sm font-bold text-[#143D33]">راهنمای طراح (روی کارت چاپ نمی‌شود)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="سبک طراحی (کلاسیک، مدرن...)"
                  value={draft.designStyle}
                  onChange={(e) => setDraft((p) => ({ ...p, designStyle: e.target.value }))}
                  className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="رنگ‌های پیشنهادی"
                  value={draft.suggestedColors}
                  onChange={(e) => setDraft((p) => ({ ...p, suggestedColors: e.target.value }))}
                  className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="فونت یا خط مورد نظر (نستعلیق، ثلث...)"
                  value={draft.preferredFont}
                  onChange={(e) => setDraft((p) => ({ ...p, preferredFont: e.target.value }))}
                  className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="زبان متن (فارسی، انگلیسی، دوزبانه)"
                  value={draft.cardLanguage}
                  onChange={(e) => setDraft((p) => ({ ...p, cardLanguage: e.target.value }))}
                  className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="حال‌وهوای کلی (رسمی، صمیمی...)"
                  value={draft.desiredMood}
                  onChange={(e) => setDraft((p) => ({ ...p, desiredMood: e.target.value }))}
                  className="rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
                />
                <JalaliDateInput
                  value={draft.desiredDeliveryJalali}
                  onChange={(v) => setDraft((p) => ({ ...p, desiredDeliveryJalali: v }))}
                />
              </div>

              <textarea
                rows={3}
                value={draft.designerNotes}
                onChange={(e) => setDraft((p) => ({ ...p, designerNotes: e.target.value }))}
                placeholder="توضیحات تکمیلی برای طراح (روی کارت چاپ نمی‌شود)..."
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
              />

              {/* File Upload */}
              <div className="rounded-xl border border-dashed border-[#C7BBA7] bg-[#FBF8F3] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-[#4E5E57]">
                    <strong>پیوست تصویر مرجع یا فایل توضیحات</strong> (مجاز: JPG، PNG، WEBP، PDF تا ۵ مگابایت)
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#1B4D3E]">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>{uploading ? 'در حال بارگذاری...' : 'انتخاب فایل'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      onChange={handleFileUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                </div>
                {safeAttachments.length > 0 && (
                  <ul className="space-y-1.5 text-xs">
                    {safeAttachments.map((att) => (
                      <li
                        key={att.id}
                        className="flex items-center justify-between bg-white border border-[#E5DDD0] rounded-lg px-3 py-2"
                      >
                        <span className="flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5 text-[#143D33]" />
                          {att.originalName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              attachments: (Array.isArray(p.attachments) ? p.attachments : []).filter((x) => x.id !== att.id),
                            }))
                          }
                          className="text-[#8C1D1D] hover:underline inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          حذف
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Non-final text preview */}
              <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF5EC] p-5 text-center space-y-2">
                <p className="text-[11px] text-[#8C1D1D] font-medium">
                  پیش‌نمایش غیرنهایی چیدمان متن — این پیش‌نمایش طرح نهایی چاپ نیست و طرح نهایی باید پس از ارسال طراح تأیید شود.
                </p>
                <div className="font-display text-lg text-[#143D33] whitespace-pre-wrap">
                  {draft.frontText || `${draft.brideName || 'عروس'} و ${draft.groomName || 'داماد'}`}
                </div>
                <div className="text-xs text-[#4E5E57] whitespace-pre-wrap leading-7">
                  {draft.insideText || 'متن داخل کارت در اینجا نمایش داده می‌شود.'}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#143D33]">۴. اطلاعات تحویل مرسوله</h2>
              <p className="text-xs text-[#4E5E57]">
                آدرس ارسال کارت‌ها به‌صورت مجزا از آدرس تالار نگهداری می‌شود.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  نام تحویل‌گیرنده {isReq('recipientName') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  value={draft.recipientName}
                  onChange={(e) => setDraft((p) => ({ ...p, recipientName: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  شماره تماس تحویل‌گیرنده {isReq('recipientPhone') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={draft.recipientPhone}
                  onChange={(e) => setDraft((p) => ({ ...p, recipientPhone: e.target.value }))}
                  placeholder="09123456789"
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm text-left tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium">
                آدرس کامل ارسال {isReq('deliveryAddress') && <span className="text-[#9B2C2C]">*</span>}
              </label>
              <textarea
                rows={3}
                value={draft.deliveryAddress}
                onChange={(e) => setDraft((p) => ({ ...p, deliveryAddress: e.target.value }))}
                className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">
                  کد پستی (اختیاری) {isReq('postalCode') && <span className="text-[#9B2C2C]">*</span>}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.postalCode}
                  onChange={(e) => setDraft((p) => ({ ...p, postalCode: e.target.value }))}
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm text-left tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">توضیحات تحویل (اختیاری)</label>
                <input
                  type="text"
                  value={draft.deliveryNotes}
                  onChange={(e) => setDraft((p) => ({ ...p, deliveryNotes: e.target.value }))}
                  placeholder="مثلاً: ارسال با پیک در بازه عصر"
                  className="w-full rounded-lg border border-[#D8CFC0] px-3 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-sm text-[#8C1D1D]">{error}</div>
        )}

        <div className="pt-4 border-t border-[#F0EAE0] flex items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-5 py-2.5 rounded-lg border border-[#D8CFC0] text-sm text-[#142620] hover:bg-[#F4EDE2]"
            >
              مرحله قبل
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/cart')}
              className="px-5 py-2.5 rounded-lg border border-[#D8CFC0] text-sm text-[#142620] hover:bg-[#F4EDE2]"
            >
              بازگشت به سبد
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="px-6 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
            >
              مرحله بعد
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGoReview}
              className="px-6 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E]"
            >
              بازبینی نهایی اطلاعات
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
