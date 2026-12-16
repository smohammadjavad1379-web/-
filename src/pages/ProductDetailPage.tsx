import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ShoppingBag } from 'lucide-react';
import { SafeImage } from '../components/SafeImage.tsx';
import { formatToman, toPersianDigits } from '../lib/jalali.ts';
import type { CartItem, Product } from '../types.ts';

interface ProductDetailPageProps {
  product: Product | null;
  loading: boolean;
  onAddToCart: (item: CartItem) => Promise<void>;
  onNavigate: (path: string) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  loading,
  onAddToCart,
  onNavigate,
}) => {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(50);
  const [itemNotes, setItemNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [addedBanner, setAddedBanner] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedImageIdx(0);
    setQuantity(product.minOrderQty || 1);
    const defaults: Record<string, string> = {};
    for (const opt of Array.isArray(product.options) ? product.options : []) {
      if (opt.choices?.[0]) {
        defaults[opt.id] = opt.choices[0].label;
      }
    }
    setSelectedOptions(defaults);
    setItemNotes('');
    setAddedBanner(false);
  }, [product?.id]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-96 bg-white border border-[#E5DDD0] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#143D33]">محصول مورد نظر یافت نشد</h1>
        <p className="text-sm text-[#4E5E57]">ممکن است این مدل غیرفعال شده باشد یا کد کالا صحیح نباشد.</p>
        <button
          type="button"
          onClick={() => onNavigate('/products')}
          className="px-5 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium"
        >
          بازگشت به کاتالوگ
        </button>
      </div>
    );
  }

  const productImages = Array.isArray(product.images) ? product.images : [];
  const productOptions = Array.isArray(product.options) ? product.options : [];

  const optionsDelta = productOptions.reduce((sum, group) => {
    const chosen = selectedOptions[group.id];
    const match = (Array.isArray(group.choices) ? group.choices : []).find((c) => c.label === chosen);
    return sum + (match?.priceDelta || 0);
  }, 0);

  const effectiveUnitPrice =
    product.pricingMode === 'fixed' && product.unitPrice !== null ? product.unitPrice + optionsDelta : null;
  const lineEstimate = effectiveUnitPrice !== null ? effectiveUnitPrice * quantity : null;

  const handleAdd = async (goToCheckout: boolean) => {
    setSaving(true);
    try {
      const safeQty = Math.max(product.minOrderQty, Math.floor(quantity || product.minOrderQty));
      await onAddToCart({
        cartItemId: `ci_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        productId: product.id,
        quantity: safeQty,
        selectedOptions,
        itemNotes: itemNotes.trim(),
      });
      setAddedBanner(true);
      if (goToCheckout) {
        onNavigate('/cart');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('/products')}
        className="inline-flex items-center gap-1.5 text-sm text-[#4E5E57] hover:text-[#143D33]"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت به فهرست محصولات</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-3 lg:sticky lg:top-24">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#E5DDD0] bg-[#F4EDE2]">
            <SafeImage
              src={productImages[selectedImageIdx] || productImages[0]}
              alt={product.name}
              fallbackLabel={product.sku}
              className="w-full h-full object-cover"
            />
          </div>
          {productImages.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {productImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border transition-colors shrink-0 ${
                    selectedImageIdx === idx ? 'border-[#143D33] ring-1 ring-[#143D33]' : 'border-[#E5DDD0]'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-[#E5DDD0] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-[#F0EAE0] pb-5">
            <div className="flex items-center flex-wrap gap-2 text-xs text-[#8C7B65] tabular-nums">
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-mono">
                {product.sku}
              </span>
              {product.isDemoSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#9B5B1E] font-semibold">نمونه آزمایشی</span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#143D33]">{product.name}</h1>
            <p className="text-sm text-[#4E5E57] leading-7">{product.description}</p>
          </div>

          {product.isDemoSample && (
            <div className="rounded-lg border border-[#E8D5B7] bg-[#FDF8EF] p-3 text-xs text-[#7B4B19] leading-6">
              این محصول به‌عنوان <strong>نمونه آزمایشی</strong> جهت بررسی امکانات کاتالوگ و فرم سفارش ثبت شده است و مبلغ نمایش‌داده‌شده قیمت نهایی فروشگاه نیست.
            </div>
          )}

          {/* Price & Lead Time */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-3 px-4 rounded-xl bg-[#FBF8F3] border border-[#E5DDD0]">
            <div>
              <span className="block text-xs text-[#4E5E57]">قیمت هر عدد</span>
              <span className="text-base font-bold text-[#143D33] tabular-nums">
                {effectiveUnitPrice !== null ? formatToman(effectiveUnitPrice) : 'نیازمند اعلام قیمت'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#4E5E57]">حداقل سفارش</span>
              <span className="text-base font-bold text-[#142620] tabular-nums">
                {toPersianDigits(product.minOrderQty)} عدد
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#4E5E57]">زمان آماده‌سازی</span>
              <span className="text-base font-bold text-[#142620] tabular-nums">
                حدود {toPersianDigits(product.estimatedPrepDays)} روز کاری
              </span>
            </div>
          </div>

          {/* Options */}
          {productOptions.length > 0 && (
            <div className="space-y-4">
              {productOptions.map((group) => (
                <div key={group.id} className="space-y-2">
                  <label className="block text-sm font-semibold text-[#142620]">
                    {group.name} {group.required && <span className="text-[#9B2C2C]">*</span>}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Array.isArray(group.choices) ? group.choices : []).map((choice) => {
                      const active = selectedOptions[group.id] === choice.label;
                      return (
                        <button
                          key={choice.label}
                          type="button"
                          onClick={() =>
                            setSelectedOptions((prev) => ({
                              ...prev,
                              [group.id]: choice.label,
                            }))
                          }
                          className={`p-3 rounded-lg border text-right text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'border-[#143D33] bg-[#EEF6F2] text-[#143D33] font-semibold'
                              : 'border-[#D8CFC0] bg-white text-[#4E5E57] hover:border-[#8C7B65]'
                          }`}
                        >
                          <span>{choice.label}</span>
                          {choice.priceDelta > 0 && product.pricingMode === 'fixed' && (
                            <span className="tabular-nums text-[11px] text-[#8C7B65]">
                              +{formatToman(choice.priceDelta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quantity & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="qty-input" className="block text-sm font-semibold text-[#142620]">
                تعداد سفارش (حداقل {toPersianDigits(product.minOrderQty)})
              </label>
              <input
                id="qty-input"
                type="number"
                min={product.minOrderQty}
                max={10000}
                step={5}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2.5 text-sm tabular-nums focus:border-[#143D33] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-sm font-semibold text-[#142620]">برآورد این ردیف</span>
              <div className="rounded-lg border border-[#E5DDD0] bg-[#FBF8F3] px-3 py-2.5 text-sm font-bold text-[#143D33] tabular-nums">
                {lineEstimate !== null ? formatToman(lineEstimate) : 'پس از بررسی مدیر اعلام می‌شود'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-notes" className="block text-sm font-semibold text-[#142620]">
              توضیحات اختصاصی برای این کارت (اختیاری)
            </label>
            <textarea
              id="item-notes"
              rows={2}
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              placeholder="مثلاً: پاکت‌ها به دو رنگ متفاوت تقسیم شوند یا توضیح خاص متریال..."
              className="w-full rounded-lg border border-[#D8CFC0] bg-white px-3 py-2 text-sm focus:border-[#143D33] focus:outline-none"
            />
          </div>

          {addedBanner && (
            <div className="rounded-lg border border-[#B8D4C8] bg-[#EEF6F2] p-3 text-xs text-[#143D33] flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <Check className="w-4 h-4" />
                محصول با موفقیت به سبد خرید اضافه شد.
              </span>
              <button type="button" onClick={() => onNavigate('/cart')} className="underline font-bold">
                مشاهده سبد و ثبت سفارش
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleAdd(true)}
              className="flex-1 py-3 px-5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{saving ? 'در حال ثبت...' : 'افزودن و ادامه ثبت سفارش'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleAdd(false)}
              className="py-3 px-5 rounded-lg border border-[#143D33] text-[#143D33] text-sm font-medium hover:bg-[#F4EDE2] disabled:opacity-60 transition-colors"
            >
              افزودن به سبد خرید
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
