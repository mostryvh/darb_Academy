import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  Megaphone,
  MessageSquareWarning,
  UserCog,
  Users
} from 'lucide-react';
import {
  complaintsApi,
  requestsApi,
  schedulesApi,
  usersApi
} from '../../api/endpoints';
import { CircleSystem } from '../../api/types';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { PaymentsTab } from '../payments/PaymentsTab';
import { AdminAnnouncementsTab } from './AdminAnnouncementsTab';
import { AdminComplaintsTab } from './AdminComplaintsTab';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminRequestsTab } from './AdminRequestsTab';
import { AdminSchedulesTab } from './AdminSchedulesTab';
import { AdminSupervisorsTeachersTab } from './AdminSupervisorsTeachersTab';
import { AdminUsersTab } from './AdminUsersTab';

type AdminTab =
  | 'overview'
  | 'users'
  | 'supervisors_teachers'
  | 'schedules'
  | 'requests'
  | 'complaints'
  | 'announcements'
  | 'reports'
  | 'payments';

const VALID_ADMIN_TABS = new Set<AdminTab>([
  'overview',
  'users',
  'supervisors_teachers',
  'schedules',
  'requests',
  'complaints',
  'announcements',
  'reports',
  'payments'
]);

export function AdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab') as AdminTab | null;
  const highlightId = searchParams.get('ref');

  const [activeTab, setActiveTab] = useState<AdminTab>(
    urlTab && VALID_ADMIN_TABS.has(urlTab) ? urlTab : 'overview'
  );
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    pendingUsers: 0,
    pendingRequests: 0,
    openComplaints: 0
  });

  useEffect(() => {
    if (urlTab && VALID_ADMIN_TABS.has(urlTab)) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (id: string) => {
    const next = id as AdminTab;
    setActiveTab(next);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', next);
    nextParams.delete('ref');
    setSearchParams(nextParams, { replace: true });
  };

  const loadSummary = useCallback(async () => {
    try {
      const [allUsersRes, pendingRes, reqRes, compRes, csRes] = await Promise.all([
        usersApi.list({ limit: 1 }),
        usersApi.list({ status: 'Pending', limit: 1 }),
        requestsApi.list({ status: 'Pending' }),
        complaintsApi.list({ status: 'Open' }),
        schedulesApi.listCircleSystems(true)
      ]);
      setStats({
        totalUsers: allUsersRes.data.pagination.total,
        pendingUsers: pendingRes.data.pagination.total,
        pendingRequests: reqRes.data.requests.length,
        openComplaints: compRes.data.complaints.length
      });
      setCircleSystems(csRes.data.circle_systems);
    } catch {
      // handled per-tab
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const navItems: SidebarNavItem[] = [
    {
      id: 'overview',
      label: 'الطلبات المعلقة والملخص',
      icon: <LayoutDashboard className="w-4 h-4" />
    },
    { id: 'users', label: 'المستخدمون والطلاب', icon: <Users className="w-4 h-4" /> },
    {
      id: 'supervisors_teachers',
      label: 'إدارة المشرفات والمعلمات',
      icon: <UserCog className="w-4 h-4" />
    },
    { id: 'schedules', label: 'الحلقات والجداول', icon: <Calendar className="w-4 h-4" /> },
    {
      id: 'requests',
      label: 'طلبات المعلمات',
      icon: <ClipboardList className="w-4 h-4" />
    },
    {
      id: 'payments',
      label: 'المدفوعات',
      icon: <CreditCard className="w-4 h-4" />
    },
    {
      id: 'complaints',
      label: 'بوابة الشكاوى',
      icon: <MessageSquareWarning className="w-4 h-4" />
    },
    { id: 'announcements', label: 'الإعلانات الموجهة', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'reports', label: 'التقارير', icon: <FileText className="w-4 h-4" /> }
  ];

  return (
    <DashboardLayout
      title="لوحة تحكم السوبر أدمن"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handleTabChange}
    >
      <div className="space-y-6">
        {/* Clickable KPI Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => handleTabChange('users')}
            className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors"
          >
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              إجمالي الحسابات
            </p>
            <p className="text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {stats.totalUsers}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('overview')}
            className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors"
          >
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              طلبات تسجيل معلقة
            </p>
            <p className="text-2xl font-extrabold text-brand-gold-hover dark:text-brand-gold mt-1">
              {stats.pendingUsers}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('requests')}
            className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors"
          >
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              طلبات معلمات معلقة
            </p>
            <p className="text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {stats.pendingRequests}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('complaints')}
            className="text-right p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors"
          >
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              شكاوى مفتوحة
            </p>
            <p className="text-2xl font-extrabold text-status-alert-text dark:text-status-alert-text-dark mt-1">
              {stats.openComplaints}
            </p>
          </button>
        </div>

        {activeTab === 'overview' && (
          <AdminUsersTab
            circleSystems={circleSystems}
            onDataChanged={() => void loadSummary()}
            defaultFilterStatus="Pending"
          />
        )}
        {activeTab === 'users' && (
          <AdminUsersTab
            circleSystems={circleSystems}
            onDataChanged={() => void loadSummary()}
          />
        )}
        {activeTab === 'supervisors_teachers' && (
          <AdminSupervisorsTeachersTab onDataChanged={() => void loadSummary()} />
        )}
        {activeTab === 'schedules' && (
          <AdminSchedulesTab
            circleSystems={circleSystems}
            onCircleSystemsChanged={() => void loadSummary()}
          />
        )}
        {activeTab === 'requests' && (
          <AdminRequestsTab onReviewed={() => void loadSummary()} />
        )}
        {activeTab === 'payments' && (
          <PaymentsTab onChanged={() => void loadSummary()} />
        )}
        {activeTab === 'complaints' && (
          <AdminComplaintsTab
            onChanged={() => void loadSummary()}
            highlightId={highlightId}
          />
        )}
        {activeTab === 'announcements' && (
          <AdminAnnouncementsTab highlightId={highlightId} />
        )}
        {activeTab === 'reports' && <AdminReportsTab />}
      </div>
    </DashboardLayout>
  );
}
