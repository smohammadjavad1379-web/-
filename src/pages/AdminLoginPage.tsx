import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { api, setAdminMemoryToken } from '../lib/api.ts';
import type { AdminSession } from '../types.ts';

interface AdminLoginPageProps {
  onSuccess: (admin: AdminSession) => void;
  onNavigate: (path: string) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onSuccess, onNavigate }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.loginAdmin(username.trim(), password);
      setAdminMemoryToken(res.token);
      onSuccess(res.admin);
      onNavigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'نام کاربری یا رمز عبور معتبر نیست.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12 bg-[#F4EDE2]/50">
      <div className="max-w-md w-full bg-white border border-[#E5DDD0] rounded-2xl p-7 sm:p-8 space-y-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[#143D33]">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-semibold">ورود اختصاصی همکاران و مدیریت</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#143D33]">پنل مدیریت کارت عروسی برتر</h1>
          <p className="text-xs text-[#4E5E57] leading-6">
            برای ورود، نام کاربری و رمز عبور اختصاصی ثبت‌شده در پنل مدیریت را وارد نمایید.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-username-input" className="block text-sm font-medium text-[#142620]">
              نام کاربری (Username)
            </label>
            <div className="relative">
              <input
                id="admin-username-input"
                type="text"
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
                className="w-full rounded-lg border border-[#D8CFC0] pl-4 pr-9 py-2.5 text-sm text-left font-mono focus:border-[#143D33] focus:outline-none"
              />
              <User className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password-input" className="block text-sm font-medium text-[#142620]">
              رمز عبور (Password)
            </label>
            <div className="relative">
              <input
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full rounded-lg border border-[#D8CFC0] pl-10 pr-9 py-2.5 text-sm text-left font-mono focus:border-[#143D33] focus:outline-none"
              />
              <Lock className="w-4 h-4 text-[#8C7B65] absolute right-3 top-3" />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute left-2.5 top-2.5 text-[#4E5E57] hover:text-[#142620]"
                aria-label="نمایش یا مخفی کردن رمز عبور"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#143D33] text-[#FBF8F3] text-sm font-medium hover:bg-[#1B4D3E] disabled:opacity-60"
          >
            {loading ? 'در حال بررسی...' : 'ورود به پنل مدیریت'}
          </button>
        </form>

        {error && (
          <div className="rounded-lg border border-[#E2B4B4] bg-[#FDF2F2] p-3 text-xs text-[#8C1D1D] leading-6">
            {error}
          </div>
        )}

        <div className="pt-3 border-t border-[#F0EAE0] text-center">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-xs text-[#4E5E57] hover:text-[#143D33] underline"
          >
            بازگشت به فروشگاه
          </button>
        </div>
      </div>
    </div>
  );
};
