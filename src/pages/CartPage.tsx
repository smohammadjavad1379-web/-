import React from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { SafeImage } from '../components/SafeImage.tsx';
import { formatToman, toPersianDigits } from '../lib/jalali.ts';
import type { CartItem, Product } from '../types.ts';

interface CartPageProps {
  cart: CartItem[];
  products: Product[];
  onUpdateCart: (next: CartItem[]) => Promise<void>;
  onNavigate: (path: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ cart, products, onUpdateCart, onNavigate }) => {
  const safeCart = Array.isArray(cart) ? cart : [];
  const safeProducts = Array.isArray(products) ? products : [];

  const enriched = safeCart
    .map((item) => {
      const product = safeProducts.find((p) => p.id === item.productId);
      if (!product) return null;
      const productOptions = Array.isArray(product.options) ? product.options : [];
      const selectedOpts = item.selectedOptions || {};
      const optionsDelta = productOptions.reduce((sum, g) => {
        const chosen = selectedOpts[g.id];
        const m = (Array.isArray(g.choices) ? g.choices : []).find((c) => c.label === chosen);
        return sum + (m?.priceDelta || 0);
      }, 0);
      const unitPrice =
        product.pricingMode === 'fixed' && product.unitPrice !== null ? product.unitPrice + optionsDelta : null;
      const lineTotal = unitPrice !== null ? unitPrice * item.quantity : null;
      return { item, product, unitPrice, lineTotal };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const hasQuoteItems = enriched.some((e) => e.lineTotal === null);
  const fixedSubtotal = enriched.reduce((sum, e) => sum + (e.lineTotal ?? 0), 0);

  const updateQty = (cartItemId: string, minQty: number, nextQty: number) => {
    const safe = Math.max(minQty, Math.min(10000, Math.floor(nextQty || minQty)));
    onUpdateCart(safeCart.map((c) => (c.cartItemId === cartItemId ? { ...c, quantity: safe } : c)));
  };

  const removeItem = (cartItemId: string) => {
    onUpdateCart(safeCart.filter((c) => c.cartItemId !== cartItemId));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#143D33]">سبد خرید و آماده‌سازی سفارش</h1>
          <p className="text-sm text-[#4E5E57] mt-1">
            می‌توانید چند مدل کارت را با تعداد مجزا در یک سفارش واحد ثبت کنید.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/products')}
          className="text-sm font-medium text-[#143D33] hover:underline whitespace-nowrap"
        >
          افزودن محصول دیگر
        </button>
      </div>

      {enriched.length === 0 ? (
        <div className="bg-white border border-[#E5DDD0] rounded-2xl p-12 text-center space-y-4">
          <p className="text-lg font-semibold text-[#142620]">سبد خرید شما در حال حاضر خالی است.</p>
          <p className="text-sm text-[#4E5E57]">از کاتالوگ کارت‌های عروسی، مدل دلخواه خود را انتخاب کنید.</p>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="px-6 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium"
          >
            مشاهده محصولات
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-4">
            {enriched.map(({ item, product, unitPrice, lineTotal }) => (
              <div
                key={item.cartItemId}
                className="bg-white border border-[#E5DDD0] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4"
              >
                <div className="w-full sm:w-32 h-24 rounded-lg overflow-hidden bg-[#F4EDE2] shrink-0">
                  <SafeImage src={product.images?.[0]} alt={product.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#8C7B65] tabular-nums">
                        <span dir="ltr">{product.sku}</span>
                        {product.isDemoSample && ' · نمونه آزمایشی'}
                      </p>
                      <h2 className="text-base font-bold text-[#142620]">{product.name}</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.cartItemId)}
                      aria-label="حذف از سبد"
                      className="p-1.5 text-[#8C1D1D] hover:bg-[#FDF2F2] rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-xs text-[#4E5E57] flex flex-wrap gap-x-3 gap-y-1">
                    {Object.entries(item.selectedOptions || {}).map(([k, v]) => {
                      const groupName = (Array.isArray(product.options) ? product.options : []).find((o) => o.id === k)?.name || k;
                      return (
                        <span key={k}>
                          {groupName}: <strong className="text-[#142620]">{v}</strong>
                        </span>
                      );
                    })}
                  </div>

                  {item.itemNotes && (
                    <p className="text-xs text-[#4E5E57] bg-[#FBF8F3] rounded px-2.5 py-1.5">
                      توضیح محصول: {item.itemNotes}
                    </p>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-[#4E5E57]">تعداد:</label>
                      <input
                        type="number"
                        min={product.minOrderQty}
                        max={10000}
                        step={5}
                        value={item.quantity}
                        onChange={(e) => updateQty(item.cartItemId, product.minOrderQty, Number(e.target.value))}
                        className="w-24 rounded-lg border border-[#D8CFC0] px-2.5 py-1.5 text-sm tabular-nums"
                      />
                      <span className="text-xs text-[#8C7B65] tabular-nums">
                        (حداقل {toPersianDigits(product.minOrderQty)})
                      </span>
                    </div>

                    <div className="text-sm font-bold text-[#143D33] tabular-nums">
                      {lineTotal !== null ? (
                        <>
                          {formatToman(lineTotal)}{' '}
                          <span className="text-xs font-normal text-[#4E5E57]">
                            ({formatToman(unitPrice)} × {toPersianDigits(item.quantity)})
                          </span>
                        </>
                      ) : (
                        'نیازمند اعلام قیمت'
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-5">
            <h2 className="text-lg font-bold text-[#143D33]">خلاصه سبد خرید</h2>
            <div className="space-y-2 text-sm border-y border-[#F0EAE0] py-4">
              <div className="flex justify-between">
                <span className="text-[#4E5E57]">تعداد اقلام:</span>
                <span className="font-semibold tabular-nums">{toPersianDigits(enriched.length)} مدل</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4E5E57]">جمع کل برآوردی:</span>
                <span className="font-bold text-[#143D33] tabular-nums">
                  {hasQuoteItems ? 'نیازمند اعلام قیمت' : formatToman(fixedSubtotal)}
                </span>
              </div>
            </div>
            {hasQuoteItems && (
              <p className="text-xs text-[#7B4B19] bg-[#FDF8EF] border border-[#E8D5B7] rounded-lg p-3 leading-6">
                به‌دلیل وجود محصول نیازمند استعلام، پس از ثبت فرم سفارش، قیمت نهایی توسط مدیر در حساب شما اعلام خواهد شد.
              </p>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/order')}
              className="w-full py-3 px-4 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] transition-colors flex items-center justify-center gap-2"
            >
              <span>تکمیل فرم اطلاعات و ثبت سفارش</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
