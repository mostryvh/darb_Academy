import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { useAuth } from '../auth/AuthContext';

export function StudentDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('home');

  const navItems: SidebarNavItem[] = [
    { id: 'home', label: 'ملفي وحلقتي', icon: <GraduationCap className="w-4 h-4" /> }
  ];

  return (
    <DashboardLayout
      title="بوابة الطالب"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      <div className="max-w-2xl bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-6 space-y-3">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-status-approved-bg dark:bg-status-approved-bg-dark text-status-approved-text dark:text-status-approved-text-dark">
          حساب طالب معتمد
        </span>
        <h2 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
          أهلاً بك يا {user?.full_name}
        </h2>
        {user?.student_profile && (
          <div className="p-4 rounded-[12px] bg-light-subtle dark:bg-dark-subtle border border-light-border dark:border-dark-border text-xs space-y-1">
            <p>
              <strong>نظام الحلقات:</strong>{' '}
              {user.student_profile.circle_system_name ?? 'غير محدد'}
            </p>
            <p>
              <strong>المعلمة المسؤولة:</strong>{' '}
              {user.student_profile.teacher_name ?? 'لم يتم التعيين بعد'}
            </p>
            <p>
              <strong>المستوى الحالي:</strong> {user.student_profile.current_level ?? 'مبتدئ'}
            </p>
          </div>
        )}
        <p className="text-sm text-light-secondary dark:text-dark-secondary leading-relaxed">
          تم تسجيل الدخول وتأكيد الجلسة بنجاح. سيتم بناء شاشات الطالب التفاعلية الكاملة (مؤشر
          الإنجاز الشهري، الجدول، التقارير، والشكاوى) في المرحلة التالية.
        </p>
      </div>
    </DashboardLayout>
  );
}
