import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { SafeImage } from '../components/SafeImage.tsx';
import { formatToman, toPersianDigits } from '../lib/jalali.ts';
import type { Product } from '../types.ts';

interface ProductsPageProps {
  products: Product[];
  loading: boolean;
  initialQuery?: string;
  onNavigate: (path: string) => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({
  products,
  loading,
  initialQuery = '',
  onNavigate,
}) => {
  const safeProducts = Array.isArray(products) ? products : [];
  const [search, setSearch] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState('همه');

  const categories = useMemo(() => {
    const set = new Set<string>();
    safeProducts.forEach((p) => {
      if (p?.category) set.add(p.category);
    });
    return ['همه', ...Array.from(set)];
  }, [safeProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeProducts.filter((p) => {
      if (selectedCategory !== 'همه' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        (p.sku || '').toLowerCase().includes(q) ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [safeProducts, search, selectedCategory]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2 border-b border-[#E5DDD0] pb-6">
        <p className="text-xs text-[#8C7B65]">کاتالوگ محصولات</p>
        <h1 className="font-display text-3xl font-bold text-[#143D33]">فهرست کارت‌های عروسی</h1>
        <p className="text-sm text-[#4E5E57]">
          محصولاتی که برچسب «نمونه آزمایشی» دارند جهت بررسی فرآیند طراحی و ثبت سفارش قرار گرفته‌اند و قیمت‌های آن‌ها قیمت قطعی فروشگاه نیست.
        </p>
      </div>

      {/* Filters & SKU Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4EDE2] rounded-lg">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-white text-[#143D33] shadow-sm'
                  : 'text-[#4E5E57] hover:text-[#142620]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجو بر اساس کد کالا (SKU) یا نام..."
            className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-3 py-2 text-sm text-[#142620] focus:border-[#143D33] focus:outline-none"
          />
          <Search className="w-4 h-4 text-[#8C7B65] absolute right-3 top-2.5" />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#E5DDD0] rounded-xl h-80 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E5DDD0] rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#142620]">محصولی با این مشخصات یافت نشد.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('همه');
            }}
            className="px-4 py-2 rounded-lg border border-[#D8CFC0] text-sm text-[#143D33] hover:bg-[#F4EDE2]"
          >
            نمایش همه محصولات
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((product) => (
            <article
              key={product.id}
              className="bg-white border border-[#E5DDD0] rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/products/${product.id}`)}
                  className="aspect-[4/3] w-full overflow-hidden bg-[#F4EDE2] block"
                >
                  <SafeImage
                    src={product.images?.[0]}
                    alt={product.name}
                    fallbackLabel={product.sku}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="p-5 space-y-2">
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
                  <h2 className="text-lg font-bold text-[#142620]">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/products/${product.id}`)}
                      className="text-right hover:text-[#143D33]"
                    >
                      {product.name}
                    </button>
                  </h2>
                  <p className="text-xs text-[#4E5E57] leading-6 line-clamp-2">{product.description}</p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-[#F0EAE0] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#143D33] tabular-nums">
                    {product.pricingMode === 'quote_required' ? 'نیازمند اعلام قیمت' : formatToman(product.unitPrice)}
                  </div>
                  <div className="text-xs text-[#4E5E57] tabular-nums">
                    حداقل {toPersianDigits(product.minOrderQty)} عدد · حدود {toPersianDigits(product.estimatedPrepDays)} روز
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/products/${product.id}`)}
                  className="px-4 py-2 rounded-lg bg-[#143D33] text-[#FBF8F3] text-xs font-medium hover:bg-[#1B4D3E] whitespace-nowrap"
                >
                  انتخاب و سفارش
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
