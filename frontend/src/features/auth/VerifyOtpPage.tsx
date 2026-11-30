import { FormEvent, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, MailCheck, RefreshCw } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { authApi } from '../../api/endpoints';

export function VerifyOtpPage() {
  const location = useLocation();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? '';

  const [email, setEmail] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [verifiedPendingApproval, setVerifiedPendingApproval] = useState(false);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await authApi.verifyOtp({ email: email.trim(), otp_code: otpCode.trim() });
      setVerifiedPendingApproval(true);
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني أولاً.');
      return;
    }
    setResending(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      await authApi.resendOtp({ email: email.trim() });
      setInfoMessage('تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.');
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg text-light-text dark:text-dark-text flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-5 sm:p-7 animate-fade-slide">
        {verifiedPendingApproval ? (
          <div className="text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-full bg-status-approved-bg dark:bg-status-approved-bg-dark flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-status-approved-text dark:text-status-approved-text-dark" />
            </div>
            <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
              تم تأكيد البريد الإلكتروني بنجاح
            </h1>
            <div className="p-3.5 rounded-[12px] bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark text-xs font-semibold leading-relaxed">
              حسابك الآن في حالة <strong>قيد المراجعة</strong> وبانتظار موافقة السوبر أدمن لتتمكن من تسجيل الدخول.
            </div>
            <Link
              to="/login"
              className="block w-full py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors"
            >
              العودة لصفحة تسجيل الدخول
            </Link>
          </div>
        ) : (
          <>
            <div className="text-center mb-6">
              <div className="mx-auto mb-3 w-14 h-14 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border flex items-center justify-center">
                <MailCheck className="w-7 h-7 text-brand-gold" />
              </div>
              <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
                تأكيد رمز التحقق (OTP)
              </h1>
              <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1">
                أدخل الرمز المكون من 6 أرقام المرسل إلى بريدك الإلكتروني
              </p>
            </div>

            {errorMessage && (
              <div className="mb-4 p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-semibold">
                {errorMessage}
              </div>
            )}
            {infoMessage && (
              <div className="mb-4 p-3 rounded-[10px] bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark text-xs font-semibold">
                {infoMessage}
              </div>
            )}

            <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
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
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-center text-lg font-extrabold tracking-[0.25em] sm:tracking-[0.4em] focus:outline-none focus:border-brand-emerald"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors disabled:opacity-60"
              >
                {loading ? 'جارٍ التحقق...' : 'تأكيد الحساب'}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => void handleResend()}
                disabled={resending}
                className="inline-flex items-center gap-1 font-bold text-brand-gold-hover dark:text-brand-gold hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>إعادة إرسال الرمز</span>
              </button>
              <Link to="/login" className="text-light-secondary dark:text-dark-secondary hover:underline">
                العودة للدخول
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
