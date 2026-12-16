import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Smartphone, User, X } from 'lucide-react';
import { api, setCustomerMemoryToken } from '../lib/api.ts';
import { toEnglishDigits } from '../lib/jalali.ts';
import type { SystemIntegrationStatus, UserSession } from '../types.ts';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSuccess: (user: UserSession) => void;
  systemStatus?: SystemIntegrationStatus | null;
  asPage?: boolean;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  asPage = false,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen && !asPage) return null;

  const normalizedLocal = () => {
    const clean = toEnglishDigits(phone).replace(/[\s\-()]/g, '');
    if (/^09\d{9}$/.test(clean)) return clean;
    if (/^\+989\d{9}$/.test(clean)) return `0${clean.slice(3)}`;
    if (/^989\d{9}$/.test(clean)) return `0${clean.slice(2)}`;
    if (/^9\d{9}$/.test(clean)) return `0${clean}`;
    return null;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const localPhone = normalizedLocal();
    if (!localPhone) {
      setError('شماره موبایل معتبر ایران وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
      return;
    }
    if (!password) {
      setError('لطفاً رمز عبور خود را وارد کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.loginCustomer(localPhone, password);
      setCustomerMemoryToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود انجام نشد.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const localPhone = normalizedLocal();
    if (!localPhone) {
      setError('شماره موبایل معتبر ایران وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
      return;
    }
    if (password.length < 6) {
      setError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (password !== confirmPassword) {
      setError('رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.registerCustomer(localPhone, password, fullName.trim());
      setCustomerMemoryToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت‌نام انجام نشد.');
    } finally {
      setLoading(false);
    }
  };

  const card = (
    <div className="bg-white border border-[#E5DDD0] rounded-2xl w-full max-w-md p-6 sm:p-8 shadow-sm text-right space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#143D33]">
            {mode === 'login' ? 'ورود به حساب کاربری' : 'ثبت‌نام حساب جدید'}
          </h2>
          <p className="text-sm text-[#4E5E57] mt-1">
            با شماره موبایل و رمز عبور وارد شوید تا سفارش‌ها به حساب شما متصل شوند.
          </p>
        </div>
        {!asPage && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 text-[#4E5E57] hover:text-[#142620] rounded-lg hover:bg-[#F4EDE2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4EDE2] rounded-lg">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mode === 'login' ? 'bg-white text-[#143D33] shadow-sm' : 'text-[#4E5E57] hover:text-[#142620]'
          }`}
        >
          ورود با موبایل و رمز
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mode === 'register' ? 'bg-white text-[#143D33] shadow-sm' : 'text-[#4E5E57] hover:text-[#142620]'
          }`}
        >
          ثبت‌نام حساب جدید
        </button>
      </div>

      <form onSubmit={mode === 'login' ? handleLogin : handleRegister} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label htmlFor="auth-fullname" className="block text-sm font-medium text-[#142620] mb-1.5">
              نام و نام خانوادگی (اختیاری)
            </label>
            <div className="relative">
              <input
                id="auth-fullname"
                type="text"
                placeholder="مثلاً: سارا محمدی"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-4 py-2.5 text-sm focus:border-[#143D33] focus:outline-none"
              />
              <User className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="auth-phone" className="block text-sm font-medium text-[#142620] mb-1.5">
            شماره موبایل
          </label>
          <div className="relative">
            <input
              id="auth-phone"
              type="tel"
              dir="ltr"
              placeholder="09123456789"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-4 py-2.5 text-sm text-left tabular-nums focus:border-[#143D33] focus:outline-none"
              required
            />
            <Smartphone className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
          </div>
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-sm font-medium text-[#142620] mb-1.5">
            رمز عبور {mode === 'register' && <span className="text-xs text-[#8C7B65]">(حداقل ۶ کاراکتر)</span>}
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-10 py-2.5 text-sm text-left focus:border-[#143D33] focus:outline-none"
              required
            />
            <Lock className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label="نمایش یا مخفی کردن رمز عبور"
              className="absolute left-3 top-2.5 text-[#4E5E57] hover:text-[#142620]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mode === 'register' && (
          <div>
            <label htmlFor="auth-confirm-password" className="block text-sm font-medium text-[#142620] mb-1.5">
              تکرار رمز عبور
            </label>
            <div className="relative">
              <input
                id="auth-confirm-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[#D8CFC0] bg-white pr-9 pl-4 py-2.5 text-sm text-left focus:border-[#143D33] focus:outline-none"
                required
              />
              <Lock className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] disabled:opacity-60 transition-colors"
        >
          {loading
            ? 'در حال بررسی...'
            : mode === 'login'
            ? 'ورود به حساب کاربری'
            : 'ثبت‌نام و ورود'}
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-xs text-[#8C1D1D] leading-6">
          {error}
        </div>
      )}
    </div>
  );

  if (asPage) {
    return <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">{card}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#142620]/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      {card}
    </div>
  );
};
