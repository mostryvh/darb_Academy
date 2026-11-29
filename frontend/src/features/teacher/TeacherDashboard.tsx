import { useState } from 'react';
import { BookOpenCheck } from 'lucide-react';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { useAuth } from '../auth/AuthContext';

export function TeacherDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('home');

  const navItems: SidebarNavItem[] = [
    { id: 'home', label: 'بوابة المعلمة', icon: <BookOpenCheck className="w-4 h-4" /> }
  ];

  return (
    <DashboardLayout
      title="لوحة المعلمة"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      <div className="max-w-2xl bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-[16px] p-6 space-y-3">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-status-pending-bg dark:bg-status-pending-bg-dark text-status-pending-text dark:text-status-pending-text-dark">
          حساب معلمة معتمد
        </span>
        <h2 className="text-xl font-extrabold text-brand-emerald dark:text-dark-text">
          مرحباً بكِ، {user?.full_name}
        </h2>
        <p className="text-sm text-light-secondary dark:text-dark-secondary leading-relaxed">
          تم تفعيل الجلسة وصلاحيات المعلمة بنجاح. سيتم استكمال الشاشات التفاعلية لمتابعة الطلاب،
          وتحديث الجلسات، ورفع التقارير، وطلبات الإضافة/الإزالة في المرحلة التالية.
        </p>
      </div>
    </DashboardLayout>
  );
}
