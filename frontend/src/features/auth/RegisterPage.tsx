import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Moon, Sun, UserPlus } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { authApi, schedulesApi } from '../../api/endpoints';
import { CircleSystem, GenderType } from '../../api/types';
import { useTheme } from '../../components/ThemeContext';

type RegisterRole = 'Student' | 'Teacher' | 'Supervisor';

export function RegisterPage() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();

  const [role, setRole] = useState<RegisterRole>('Student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<GenderType>('Male');
  const [age, setAge] = useState('');
  const [password, setPassword] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [circleSystemId, setCircleSystemId] = useState<number | ''>('');

  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const loadSystems = async () => {
      try {
        const res = await schedulesApi.listCircleSystems(false);
        setCircleSystems(res.data.circle_systems);
        if (res.data.circle_systems.length > 0) {
          setCircleSystemId(res.data.circle_systems[0].id);
        }
      } catch {
        // handled silently until user submits
      }
    };
    void loadSystems();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    try {
      await authApi.register({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
        gender,
        age: age ? Number(age) : undefined,
        ...(role === 'Student'
          ? {
              guardian_phone: guardianPhone.trim(),
              circle_system_id: circleSystemId ? Number(circleSystemId) : undefined
            }
          : {})
      });
      navigate('/verify-otp', { state: { email: email.trim() } });
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err));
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

      <div className="flex-1 flex items-center justify-center p-3 sm:p-4 pb-10">
        <div className="w-full max-w-lg bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-5 sm:p-7 animate-fade-slide">
          <div className="text-center mb-5">
            <div className="mx-auto mb-3 w-16 h-16 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border p-1.5 flex items-center justify-center">
              <img src="/logo.png" alt="شعار أكاديمية درب القرآن" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
              تسجيل حساب جديد
            </h1>
            <p className="text-xs text-light-secondary dark:text-dark-secondary mt-1">
              اختر الدور وأدخل بياناتك ليتم تفعيل الحساب ومراجعته من الإدارة
            </p>
          </div>

          {/* Role Selector Tabs */}
          <div className="grid grid-cols-3 gap-2 p-1.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border mb-5">
            {(
              [
                { value: 'Student', label: 'طالب' },
                { value: 'Teacher', label: 'معلمة' },
                { value: 'Supervisor', label: 'مشرفة' }
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setRole(item.value)}
                className={`py-2 rounded-[9px] text-xs font-bold transition-colors duration-150 ${
                  role === item.value
                    ? 'bg-brand-emerald text-white'
                    : 'text-light-secondary dark:text-dark-secondary hover:text-light-text dark:hover:text-dark-text'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-[10px] bg-status-alert-bg dark:bg-status-alert-bg-dark text-status-alert-text dark:text-status-alert-text-dark text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold mb-1">الاسم الكامل</label>
              <input
                type="text"
                required
                minLength={3}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="الاسم الثلاثي"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01000000000"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">النوع</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderType)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
                >
                  <option value="Male">ذكر</option>
                  <option value="Female">أنثى</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">العمر (اختياري)</label>
                <input
                  type="number"
                  min={4}
                  max={119}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="مثال: 16"
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
                />
              </div>
            </div>

            {role === 'Student' && (
              <div className="p-3.5 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border space-y-3">
                <div>
                  <label className="block text-xs font-bold mb-1">رقم هاتف ولي الأمر</label>
                  <input
                    type="tel"
                    required
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    placeholder="01009998877"
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm focus:outline-none focus:border-brand-emerald"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">نظام الحلقات الشهري</label>
                  <select
                    required
                    value={circleSystemId}
                    onChange={(e) => setCircleSystemId(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface text-sm focus:outline-none focus:border-brand-emerald"
                  >
                    <option value="" disabled>
                      اختر نظام الحلقة...
                    </option>
                    {circleSystems.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        {cs.name} ({cs.sessions_per_month} حلقات شهرياً)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">كلمة المرور (8 أحرف على الأقل)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-bg dark:bg-dark-bg text-sm focus:outline-none focus:border-brand-emerald"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[10px] bg-brand-emerald hover:bg-brand-emerald-hover text-white text-sm font-bold transition-colors duration-150 disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              <span>{loading ? 'جارٍ التسجيل...' : 'إنشاء الحساب وإرسال رمز التحقق'}</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-light-border dark:border-dark-border text-center text-xs text-light-secondary dark:text-dark-secondary">
            لديك حساب بالفعل؟{' '}
            <Link
              to="/login"
              className="font-bold text-brand-emerald dark:text-brand-gold hover:underline"
            >
              تسجيل الدخول
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
