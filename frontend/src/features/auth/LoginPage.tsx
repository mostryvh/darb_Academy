import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn, Moon, Sun } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { UserRole } from '../../api/types';
import { useTheme } from '../../components/ThemeContext';
import { useAuth } from './AuthContext';

const ROLE_HOME: Record<UserRole, string> = {
  SuperAdmin: '/admin',
  Supervisor: '/supervisor',
  Teacher: '/teacher',
  Student: '/student'
};

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setNeedsVerification(false);

    try {
      const res = await authApi.login({ identifier: identifier.trim(), password });
      setSession(res.data.token, res.data.user);
      navigate(ROLE_HOME[res.data.user.role], { replace: true });
    } catch (err) {
      const msg = extractApiErrorMessage(err);
      setErrorMessage(msg);
      if (msg.includes('تأكيد البريد')) {
        setNeedsVerification(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg text-light-text dark:text-dark-text flex flex-col">
      <div className="p-4 flex justify-end">
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-xs font-bold hover:border-brand-gold transition-colors"
        >
          {isDark ? <Sun className="w-4 h-4 text-brand-gold" /> : <Moon className="w-4 h-4 text-brand-emerald" />}
          <span>{isDark ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center p-3 sm:p-4">
        <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-5 sm:p-7 animate-fade-slide">
          <div className="text-center mb-6">
            <div className="mx-auto mb-3 w-20 h-20 rounded-[14px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border p-2 flex items-center justify-center">
              <img src="/logo.png" alt="شعار أكاديمية درب القرآن" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
              أكاديمية درب القرآن
            </h1>
            <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1">
              تسجيل الدخول إلى المنصة التعليمية
            </p>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-semibold leading-relaxed">
              <p>{errorMessage}</p>
              {needsVerification && (
                <Link
                  to="/verify-otp"
                  state={{ email: identifier.includes('@') ? identifier : '' }}
                  className="inline-block mt-2 underline font-bold"
                >
                  الانتقال لتأكيد رمز التحقق (OTP)
                </Link>
              )}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1.5">
                البريد الإلكتروني أو رقم الهاتف
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="example@darb-academy.com أو 01000000000"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">كلمة المرور</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pl-10 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary"
                  aria-label="إظهار أو إخفاء كلمة المرور"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex justify-end mt-1.5">
            <Link
            to="/forgot-password"
            state={{ email: identifier.includes('@') ? identifier.trim() : '' }}
            className="text-xs font-bold text-brand-emerald dark:text-brand-gold hover:underline"
            >
            نسيت كلمة المرور؟
            </Link>
            </div>

            <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60"
            >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'جارٍ تسجيل الدخول...' : 'دخول'}</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border text-center text-xs text-light-secondary dark:text-dark-secondary">
            ليس لديك حساب؟{' '}
            <Link
              to="/register"
              className="font-bold text-brand-emerald dark:text-brand-gold hover:underline"
            >
              إنشاء حساب جديد
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
