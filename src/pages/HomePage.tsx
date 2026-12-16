import React, { useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { SafeImage } from '../components/SafeImage.tsx';
import { formatToman, toPersianDigits } from '../lib/jalali.ts';
import type { Product } from '../types.ts';

interface HomePageProps {
  products: Product[];
  loading: boolean;
  onNavigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ products, loading, onNavigate }) => {
  const safeProducts = Array.isArray(products) ? products : [];
  const [skuSearch, setSkuSearch] = useState('');

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = skuSearch.trim();
    onNavigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  return (
    <div className="space-y-20 pb-16">
      {/* Section 1: Hero Editorial Split */}
      <section className="border-b border-[#E5DDD0] bg-[#F4EDE2]/55">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-5">
              <p className="text-xs text-[#8C7B65] tracking-wide">
                استودیو تخصصی طراحی، طلاکوب و چاپ کارت عروسی · تهران
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#143D33] leading-[1.35] text-balance">
                دعوت‌نامه‌ای ماندگار برای آغاز زیباترین فصل زندگی شما
              </h1>
              <p className="text-base text-[#4E5E57] leading-8 max-w-xl">
                از انتخاب کاغذ کتان و مخمل تا صفحه‌آرایی خط‌به‌خط متن دعوت، بازبینی آنلاین پیش‌طرح و ارسال مطمئن به سراسر کشور. هیچ کارتی بدون تأیید نهایی شما چاپ نمی‌شود.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/products')}
                  className="px-6 py-3 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>مشاهده مجموعه کارت‌ها</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/account')}
                  className="px-5 py-3 rounded-lg border border-[#143D33]/30 text-[#143D33] text-sm font-medium hover:bg-white transition-colors whitespace-nowrap"
                >
                  پیگیری سفارش‌ها
                </button>
              </div>

              <form onSubmit={handleQuickSearch} className="flex items-center gap-2 max-w-md pt-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={skuSearch}
                    onChange={(e) => setSkuSearch(e.target.value)}
                    placeholder="جست‌وجوی سریع با کد کالا (مثلاً KAB-VEL-101)"
                    className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-3 py-2.5 text-sm text-[#142620] focus:border-[#143D33] focus:outline-none"
                  />
                  <Search className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-[#EFE7DA] text-[#143D33] text-sm font-medium hover:bg-[#E5DAC8] transition-colors whitespace-nowrap"
                >
                  جست‌وجو
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[380px] rounded-2xl overflow-hidden border border-[#E5DDD0] bg-[#EFE5D5]">
              <SafeImage
                src="/src/assets/images/hero_wedding_suite_1797433824172.jpg"
                alt="مجموعه کارت عروسی لوکس با پاکت سبز زمردی و مهر موم طلایی"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Catalog */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5DDD0] pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143D33]">مجموعه منتخب کارت‌های عروسی</h2>
            <p className="text-sm text-[#4E5E57]">
              امکان انتخاب چند مدل در یک سفارش، شخصی‌سازی نوع کاغذ و پاکت و ثبت متن دقیق چاپ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="text-sm font-medium text-[#143D33] hover:underline whitespace-nowrap self-start sm:self-auto"
          >
            مشاهده همه مدل‌ها
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white border border-[#E5DDD0] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#EFE7DA]" />
                <div className="p-4 space-y-3">
                  <div className="h-3 bg-[#EFE7DA] rounded w-1/2" />
                  <div className="h-5 bg-[#EFE7DA] rounded w-5/6" />
                  <div className="h-4 bg-[#EFE7DA] rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : safeProducts.length === 0 ? (
          <div className="bg-white border border-[#E5DDD0] rounded-xl p-10 text-center space-y-3">
            <p className="text-base font-medium text-[#142620]">در حال حاضر محصول فعالی برای نمایش وجود ندارد.</p>
            <p className="text-sm text-[#4E5E57]">لطفاً کمی بعد مراجعه کنید یا از طریق بخش تماس با ما در ارتباط باشید.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {safeProducts.slice(0, 4).map((product) => (
              <article
                key={product.id}
                className="group bg-white border border-[#E5DDD0] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(`/products/${product.id}`)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F4EDE2] text-right"
                >
                  <SafeImage
                    src={product.images?.[0]}
                    alt={product.name}
                    fallbackLabel={product.sku}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#8C7B65] tabular-nums">
                      <span>{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr">{product.sku}</span>
                      {product.isDemoSample && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#9B5B1E] font-medium">نمونه آزمایشی</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#142620] leading-6">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${product.id}`)}
                        className="text-right hover:text-[#143D33] transition-colors"
                      >
                        {product.name}
                      </button>
                    </h3>
                  </div>

                  <div className="pt-2 border-t border-[#F0EAE0] flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[#143D33] tabular-nums">
                      {product.pricingMode === 'quote_required' ? 'نیازمند اعلام قیمت' : formatToman(product.unitPrice)}
                    </div>
                    <span className="text-xs text-[#4E5E57] tabular-nums">
                      حداقل {toPersianDigits(product.minOrderQty)} عدد
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Craftsmanship & Transparent Workflow */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-white border border-[#E5DDD0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[260px]">
            <SafeImage
              src="/src/assets/images/craftsmanship_foil_1797433826640.jpg"
              alt="میز کار طراحی و مهر موم برنجی و کاغذ کتان در استودیو کارت عروسی برتر"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-6">
            <div className="space-y-2">
              <p className="text-xs text-[#8C7B65]">فرآیند شفاف از سفارش تا تحویل</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#143D33]">
                دقت در املای نام‌ها و کنترل کامل پیش از چاپ
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#143D33]">۰۱. ثبت دقیق سفارش</p>
                <p className="text-xs text-[#4E5E57] leading-6">
                  انتخاب کارت، مشخصات مراسم با تاریخ شمسی و ثبت متن عیناً به شکل دلخواه شما بدون تغییر خودکار.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#143D33]">۰۲. طراحی و تأیید پیش‌طرح</p>
                <p className="text-xs text-[#4E5E57] leading-6">
                  طراح اختصاصی پیش‌طرح را در حساب شما بارگذاری می‌کند و تا زمان تأیید نهایی یا اصلاح، چاپی انجام نمی‌شود.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#143D33]">۰۳. تولید و ارسال مطمئن</p>
                <p className="text-xs text-[#4E5E57] leading-6">
                  چاپ، طلاکوب و بسته‌بندی دقیق با امکان پیگیری لحظه‌ای وضعیت تا تحویل به نشانی ارسال.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
