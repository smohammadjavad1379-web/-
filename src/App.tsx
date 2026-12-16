import { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { CustomerAuthModal } from './components/CustomerAuthModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { api } from './lib/api.ts';
import { testFirestoreConnection } from './lib/firebase.ts';
import { toPersianDigits } from './lib/jalali.ts';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AdminLoginPage } from './pages/AdminLoginPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CustomerPortal } from './pages/CustomerPortal.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { InfoPages } from './pages/InfoPages.tsx';
import { OrderFlowPage, type OrderDraftState } from './pages/OrderFlowPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ProductsPage } from './pages/ProductsPage.tsx';
import type {
  AdminSession,
  CartItem,
  Order,
  Product,
  StoreSettings,
  SystemIntegrationStatus,
  UserSession,
} from './types.ts';

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname || '/';
}

export function AppContent() {
  const [locationUrl, setLocationUrl] = useState(
    () => window.location.pathname + window.location.search
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [user, setUser] = useState<UserSession | null>(null);
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemIntegrationStatus | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const [draft, setDraft] = useState<OrderDraftState>({
    customerName: '',
    customerEmail: '',
    brideName: '',
    groomName: '',
    hostsName: '',
    weddingDateJalali: '',
    ceremonyTime: '',
    venueName: '',
    venueAddress: '',
    frontText: '',
    insideText: '',
    backText: '',
    hostText: '',
    poemOrVerse: '',
    designStyle: '',
    suggestedColors: '',
    cardLanguage: 'فارسی',
    preferredFont: '',
    desiredMood: '',
    designerNotes: '',
    desiredDeliveryJalali: '',
    recipientName: '',
    recipientPhone: '',
    deliveryAddress: '',
    postalCode: '',
    deliveryNotes: '',
    attachments: [],
  });

  useEffect(() => {
    const onPop = () => setLocationUrl(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    setLocationUrl(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadProducts = async () => {
    setProductsLoading(true);
    try {
      const res = await api.getProducts();
      setProducts(Array.isArray(res?.products) ? res.products : []);
    } finally {
      setProductsLoading(false);
    }
  };

  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    loadProducts().catch(() => {});
    api.getSettings().then((s) => {
      if (s && typeof s === 'object' && Array.isArray(s.requiredFormFields)) {
        setSettings(s);
      }
    }).catch(() => {});
    api.getSystemStatus().then((st) => {
      if (st && typeof st === 'object') {
        setSystemStatus(st);
      }
    }).catch(() => {});
    api
      .getMe()
      .then((res) => {
        if (!res?.user) return;
        setUser(res.user);
        setDraft((d) => ({
          ...d,
          customerName: d.customerName || res.user.fullName || '',
          customerEmail: d.customerEmail || res.user.email || '',
          recipientName: d.recipientName || res.user.fullName || '',
          recipientPhone: d.recipientPhone || res.user.phone || '',
        }));
      })
      .catch(() => {});
    api
      .getCart()
      .then((res) => setCart(Array.isArray(res?.items) ? res.items : []))
      .catch(() => {});
    api
      .getAdminMe()
      .then((res) => {
        if (res?.admin) setAdmin(res.admin);
      })
      .catch(() => {});
  }, []);

  const safeProducts = Array.isArray(products) ? products : [];
  const safeCart = Array.isArray(cart) ? cart : [];

  const handleUpdateCart = async (next: CartItem[]) => {
    const validNext = Array.isArray(next) ? next : [];
    setCart(validNext);
    const saved = await api.saveCart(validNext);
    if (Array.isArray(saved?.items)) {
      setCart(saved.items);
    }
  };

  const handleAddToCart = async (item: CartItem) => {
    const next = [...safeCart, item];
    await handleUpdateCart(next);
  };

  const [rawPathname, rawSearch] = locationUrl.split('?');
  const pathname = normalizePath(rawPathname);
  const searchParams = new URLSearchParams(rawSearch || '');

  // Dedicated Admin Workspace Routes (no storefront header/footer)
  if (pathname === '/admin/login') {
    return (
      <AdminLoginPage
        onSuccess={(adm) => setAdmin(adm)}
        onNavigate={navigate}
      />
    );
  }

  if (pathname === '/admin') {
    return (
      <AdminDashboard
        admin={admin}
        systemStatus={systemStatus}
        onAdminChanged={setAdmin}
        onProductsChanged={() => loadProducts().catch(() => {})}
        onNavigate={navigate}
      />
    );
  }

  // Determine active storefront view
  let pageNode: React.ReactNode = null;
  if (pathname === '/') {
    pageNode = <HomePage products={safeProducts} loading={productsLoading} onNavigate={navigate} />;
  } else if (pathname === '/products') {
    pageNode = (
      <ProductsPage
        products={safeProducts}
        loading={productsLoading}
        initialQuery={searchParams.get('q') || ''}
        onNavigate={navigate}
      />
    );
  } else if (pathname.startsWith('/products/')) {
    const idOrSku = decodeURIComponent(pathname.replace('/products/', ''));
    const found =
      safeProducts.find((p) => p.id === idOrSku || (p.sku || '').toLowerCase() === idOrSku.toLowerCase()) || null;
    pageNode = (
      <ProductDetailPage
        product={found}
        loading={productsLoading}
        onAddToCart={handleAddToCart}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/cart') {
    pageNode = (
      <CartPage
        cart={safeCart}
        products={safeProducts}
        onUpdateCart={handleUpdateCart}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/order' || pathname === '/order/review' || pathname.startsWith('/order/confirmed/')) {
    const flowMode =
      pathname === '/order/review'
        ? 'review'
        : pathname.startsWith('/order/confirmed/')
        ? 'confirmed'
        : 'form';
    pageNode = (
      <OrderFlowPage
        mode={flowMode}
        user={user}
        cart={safeCart}
        products={safeProducts}
        settings={settings}
        systemStatus={systemStatus}
        draft={draft}
        setDraft={setDraft}
        confirmedOrder={confirmedOrder}
        onOrderCreated={(ord) => {
          setConfirmedOrder(ord);
          setCart([]);
        }}
        onRequireAuth={() => setAuthModalOpen(true)}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/login') {
    pageNode = (
      <CustomerAuthModal
        isOpen={true}
        asPage={true}
        systemStatus={systemStatus}
        onSuccess={(u) => {
          setUser(u);
          setDraft((d) => ({
            ...d,
            customerName: d.customerName || u.fullName,
            customerEmail: d.customerEmail || u.email,
            recipientName: d.recipientName || u.fullName,
            recipientPhone: d.recipientPhone || u.phone,
          }));
          navigate('/account');
        }}
      />
    );
  } else if (pathname === '/account' || pathname.startsWith('/account/orders/')) {
    const orderId = pathname.startsWith('/account/orders/')
      ? decodeURIComponent(pathname.replace('/account/orders/', ''))
      : null;
    pageNode = (
      <CustomerPortal
        user={user}
        selectedOrderId={orderId}
        onUserUpdated={setUser}
        onRequireAuth={() => setAuthModalOpen(true)}
        onNavigate={navigate}
      />
    );
  } else if (pathname === '/contact' || pathname === '/faq' || pathname === '/terms' || pathname === '/privacy') {
    const infoKey = pathname.slice(1) as 'contact' | 'faq' | 'terms' | 'privacy';
    pageNode = <InfoPages page={infoKey} onNavigate={navigate} />;
  } else {
    pageNode = (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-[#143D33]">صفحه مورد نظر یافت نشد</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium"
        >
          بازگشت به صفحه اصلی
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F3] text-[#142620]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-[#FBF8F3]/95 backdrop-blur-sm border-b border-[#E5DDD0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-xl font-bold text-[#143D33] whitespace-nowrap shrink-0"
          >
            کارت عروسی برتر
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4E5E57]">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-[#143D33] transition-colors whitespace-nowrap shrink-0"
            >
              صفحه اصلی
            </button>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="hover:text-[#143D33] transition-colors whitespace-nowrap shrink-0"
            >
              محصولات
            </button>
            <button
              type="button"
              onClick={() => navigate('/order')}
              className="hover:text-[#143D33] transition-colors whitespace-nowrap shrink-0"
            >
              ثبت سفارش
            </button>
            <button
              type="button"
              onClick={() => (user ? navigate('/account') : setAuthModalOpen(true))}
              className="hover:text-[#143D33] transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'سفارش‌های من' : 'ورود مشتری'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="hover:text-[#143D33] transition-colors whitespace-nowrap shrink-0"
            >
              تماس با ما
            </button>
          </nav>

          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="px-4 py-2 rounded-lg bg-[#143D33] text-[#FBF8F3] text-xs font-medium hover:bg-[#1B4D3E] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2 tabular-nums"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>سبد خرید ({toPersianDigits(safeCart.length)})</span>
          </button>
        </div>

        {/* Compact Mobile Navigation Row */}
        <div className="md:hidden border-t border-[#EFE7DA] px-4 py-2 flex items-center justify-between gap-2 text-xs text-[#4E5E57] overflow-x-auto">
          <button type="button" onClick={() => navigate('/products')} className="whitespace-nowrap shrink-0">
            محصولات
          </button>
          <button type="button" onClick={() => navigate('/order')} className="whitespace-nowrap shrink-0">
            ثبت سفارش
          </button>
          <button
            type="button"
            onClick={() => (user ? navigate('/account') : setAuthModalOpen(true))}
            className="whitespace-nowrap shrink-0"
          >
            {user ? 'حساب من' : 'ورود'}
          </button>
          <button type="button" onClick={() => navigate('/faq')} className="whitespace-nowrap shrink-0">
            سوالات متداول
          </button>
          <button type="button" onClick={() => navigate('/contact')} className="whitespace-nowrap shrink-0">
            تماس
          </button>
        </div>
      </header>

      <main className="flex-1">{pageNode}</main>

      <footer className="border-t border-[#E5DDD0] bg-[#F4EDE2]/60 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-[#4E5E57]">
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-[#143D33]">کارت عروسی برتر</p>
            <p>استودیو تخصصی طراحی، چاپ و ارسال کارت عروسی · منطقه زمانی تهران</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => navigate('/faq')} className="hover:text-[#143D33]">
              سوالات متداول
            </button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-[#143D33]">
              قوانین سفارش
            </button>
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-[#143D33]">
              حریم خصوصی
            </button>
            <button type="button" onClick={() => navigate('/contact')} className="hover:text-[#143D33]">
              تماس با ما
            </button>
            <button type="button" onClick={() => navigate('/admin/login')} className="hover:text-[#143D33]">
              ورود همکاران و مدیریت
            </button>
          </div>
        </div>
      </footer>

      <CustomerAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        systemStatus={systemStatus}
        onSuccess={(u) => {
          setUser(u);
          setAuthModalOpen(false);
          setDraft((d) => ({
            ...d,
            customerName: d.customerName || u.fullName || '',
            customerEmail: d.customerEmail || u.email || '',
            recipientName: d.recipientName || u.fullName || '',
            recipientPhone: d.recipientPhone || u.phone || '',
          }));
          api
            .getCart()
            .then((r) => setCart(Array.isArray(r?.items) ? r.items : []))
            .catch(() => {});
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
