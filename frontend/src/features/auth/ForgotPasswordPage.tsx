import { FormEvent, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { authApi } from '../../api/endpoints';
import { SuccessBanner } from '../../components/SuccessBanner';

type Step = 'request' | 'reset' | 'done';

export function ForgotPasswordPage() {
  const location = useLocation();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? '';

  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setInfoMessage(
        res.message ||
        'إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال رمز التحقق لإعادة تعيين كلمة المرور.'
      );
      setStep('reset');
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!email.trim()) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني أولاً.');
      return;
    }
    setResending(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setInfoMessage(res.message || 'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.');
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage('كلمة المرور الجديدة وتأكيدها غير متطابقين.');
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({
        email: email.trim(),
                                  otp_code: otpCode.trim(),
                                  new_password: newPassword
      });
      setStep('done');
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg text-light-text dark:text-dark-text flex items-center justify-center p-3 sm:p-4">
    <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-5 sm:p-7 animate-fade-slide">
    {step === 'done' ? (
      <div className="text-center space-y-4">
      <div className="mx-auto w-14 h-14 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark flex items-center justify-center">
      <CheckCircle2 className="w-8 h-8 text-status-approved-text dark:text-status-approved-text-dark" />
      </div>
      <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
      تم إعادة تعيين كلمة المرور بنجاح
      </h1>
      <p className="text-xs text-light-secondary dark:text-dark-secondary leading-relaxed">
      يمكنك الآن تسجيل الدخول إلى حسابك باستخدام كلمة المرور الجديدة.
      </p>
      <Link
      to="/login"
      className="block w-full py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors"
      >
      العودة إلى تسجيل الدخول
      </Link>
      </div>
    ) : step === 'request' ? (
      <>
      <div className="text-center mb-6">
      <div className="mx-auto mb-3 w-14 h-14 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border flex items-center justify-center">
      <Mail className="w-7 h-7 text-brand-gold" />
      </div>
      <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
      نسيت كلمة المرور
      </h1>
      <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1">
      أدخل بريدك الإلكتروني لإرسال رمز التحقق (OTP) المكون من 6 أرقام
      </p>
      </div>

      {errorMessage && (
        <div className="mb-4 p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-semibold">
        {errorMessage}
        </div>
      )}

      <form onSubmit={(e) => void handleRequestCode(e)} className="space-y-4">
      <div>
      <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
      <input
      type="email"
      required
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      placeholder="name@example.com"
      className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
      />
      </div>

      <button
      type="submit"
      disabled={loading}
      className="w-full py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors disabled:opacity-60"
      >
      {loading ? 'جارٍ إرسال الرمز...' : 'إرسال رمز التحقق'}
      </button>
      </form>

      <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border text-center text-xs">
      <Link
      to="/login"
      className="font-bold text-brand-emerald dark:text-brand-gold hover:underline"
      >
      العودة إلى تسجيل الدخول
      </Link>
      </div>
      </>
    ) : (
      <>
      <div className="text-center mb-6">
      <div className="mx-auto mb-3 w-14 h-14 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border flex items-center justify-center">
      <KeyRound className="w-7 h-7 text-brand-gold" />
      </div>
      <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
      إعادة تعيين كلمة المرور
      </h1>
      <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1">
      أدخل رمز التحقق المرسل إلى بريدك ثم اختر كلمة مرور جديدة
      </p>
      </div>

      {errorMessage && (
        <div className="mb-4 p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-semibold">
        {errorMessage}
        </div>
      )}
      <SuccessBanner
      message={infoMessage}
      onDismiss={() => setInfoMessage(null)}
      className="mb-4"
      />

      <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4">
      <div>
      <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
      <input
      type="email"
      required
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      placeholder="name@example.com"
      className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
      />
      </div>

      <div>
      <label className="block text-xs font-bold mb-1">رمز التحقق (6 أرقام)</label>
      <input
      type="text"
      required
      maxLength={6}
      pattern="\d{6}"
      value={otpCode}
      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
      placeholder="123456"
      className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-center text-lg font-extrabold tracking-[0.25em] sm:tracking-[0.4em] focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
      />
      </div>

      <div>
      <label className="block text-xs font-bold mb-1">كلمة المرور الجديدة</label>
      <div className="relative">
      <input
      type={showPassword ? 'text' : 'password'}
      required
      minLength={8}
      maxLength={100}
      value={newPassword}
      onChange={(e) => setNewPassword(e.target.value)}
      placeholder="8 أحرف على الأقل"
      className="w-full px-3.5 py-2.5 pl-10 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
      />
      <button
      type="button"
      onClick={() => setShowPassword((prev) => !prev)}
      className="absolute left-3 top-1/2 -translate-y-1/2 text-light-secondary dark:text-dark-secondary"
      aria-label="إظهار أو إخفاء كلمة المرور"
      >
      {showPassword ? (
        <EyeOff className="w-4 h-4" />
      ) : (
        <Eye className="w-4 h-4" />
      )}
      </button>
      </div>
      </div>

      <div>
      <label className="block text-xs font-bold mb-1">تأكيد كلمة المرور الجديدة</label>
      <input
      type={showPassword ? 'text' : 'password'}
      required
      minLength={8}
      maxLength={100}
      value={confirmPassword}
      onChange={(e) => setConfirmPassword(e.target.value)}
      placeholder="أعد إدخال كلمة المرور الجديدة"
      className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald dark:focus:border-brand-gold"
      />
      </div>

      <button
      type="submit"
      disabled={loading}
      className="w-full py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors disabled:opacity-60"
      >
      {loading ? 'جارٍ حفظ كلمة المرور...' : 'تعيين كلمة المرور الجديدة'}
      </button>
      </form>

      <div className="mt-4 flex items-center justify-between text-xs">
      <button
      type="button"
      onClick={() => void handleResendCode()}
      disabled={resending}
      className="inline-flex items-center gap-1 font-bold text-brand-gold-hover dark:text-brand-gold hover:underline disabled:opacity-50"
      >
      <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
      <span>إعادة إرسال الرمز</span>
      </button>
      <button
      type="button"
      onClick={() => setStep('request')}
      className="text-light-secondary dark:text-dark-secondary hover:underline"
      >
      تغيير البريد الإلكتروني
      </button>
      </div>
      </>
    )}
    </div>
    </div>
  );
}
