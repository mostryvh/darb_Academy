import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Megaphone,
  MessageSquareWarning,
  Users
} from 'lucide-react';
import { complaintsApi, requestsApi, schedulesApi, usersApi } from '../../api/endpoints';
import { CircleSystem } from '../../api/types';
import { DashboardLayout, SidebarNavItem } from '../../layouts/DashboardLayout';
import { AdminAnnouncementsTab } from './AdminAnnouncementsTab';
import { AdminComplaintsTab } from './AdminComplaintsTab';
import { AdminReportsTab } from './AdminReportsTab';
import { AdminRequestsTab } from './AdminRequestsTab';
import { AdminSchedulesTab } from './AdminSchedulesTab';
import { AdminUsersTab } from './AdminUsersTab';

type AdminTab = 'overview' | 'users' | 'schedules' | 'requests' | 'complaints' | 'announcements' | 'reports';

export function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [circleSystems, setCircleSystems] = useState<CircleSystem[]>([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    pendingUsers: 0,
    pendingRequests: 0,
    openComplaints: 0
  });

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
    { id: 'overview', label: 'الطلبات المعلقة والملخص', icon: <LayoutDashboard className="w-4 h-4" />, badgeCount: stats.pendingUsers },
    { id: 'users', label: 'المستخدمون والطلاب', icon: <Users className="w-4 h-4" /> },
    { id: 'schedules', label: 'الحلقات والجداول', icon: <Calendar className="w-4 h-4" /> },
    { id: 'requests', label: 'طلبات المعلمات', icon: <ClipboardList className="w-4 h-4" />, badgeCount: stats.pendingRequests },
    { id: 'complaints', label: 'بوابة الشكاوى', icon: <MessageSquareWarning className="w-4 h-4" />, badgeCount: stats.openComplaints },
    { id: 'announcements', label: 'الإعلانات الموجهة', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'reports', label: 'التقارير', icon: <FileText className="w-4 h-4" /> }
  ];

  return (
    <DashboardLayout
      title="لوحة تحكم السوبر أدمن"
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as AdminTab)}
    >
      <div className="space-y-6">
        {/* KPI Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              إجمالي الحسابات
            </p>
            <p className="text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {stats.totalUsers}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              طلبات تسجيل معلقة
            </p>
            <p className="text-2xl font-extrabold text-brand-gold-hover dark:text-brand-gold mt-1">
              {stats.pendingUsers}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              طلبات معلمات معلقة
            </p>
            <p className="text-2xl font-extrabold text-brand-emerald dark:text-dark-text mt-1">
              {stats.pendingRequests}
            </p>
          </div>
          <div className="p-4 rounded-[14px] bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border">
            <p className="text-xs font-semibold text-light-secondary dark:text-dark-secondary">
              شكاوى مفتوحة
            </p>
            <p className="text-2xl font-extrabold text-status-alert-text dark:text-status-alert-text-dark mt-1">
              {stats.openComplaints}
            </p>
          </div>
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
        {activeTab === 'schedules' && (
          <AdminSchedulesTab
            circleSystems={circleSystems}
            onCircleSystemsChanged={() => void loadSummary()}
          />
        )}
        {activeTab === 'requests' && (
          <AdminRequestsTab onReviewed={() => void loadSummary()} />
        )}
        {activeTab === 'complaints' && (
          <AdminComplaintsTab onChanged={() => void loadSummary()} />
        )}
        {activeTab === 'announcements' && <AdminAnnouncementsTab />}
        {activeTab === 'reports' && <AdminReportsTab />}
      </div>
    </DashboardLayout>
  );
}
