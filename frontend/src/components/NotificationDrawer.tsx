import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, X } from 'lucide-react';
import { extractApiErrorMessage } from '../api/client';
import { notificationsApi } from '../api/endpoints';
import { NotificationItem, UserRole } from '../api/types';
import { useAuth } from '../features/auth/AuthContext';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
}

const ROLE_BASE_PATH: Record<UserRole, string> = {
  SuperAdmin: '/admin',
  Supervisor: '/supervisor',
  Teacher: '/teacher',
  Student: '/student'
};

function resolveTargetTabForNotification(type: string, role: UserRole): string | null {
  if (type === 'Announcement') return 'announcements';
  if (type.startsWith('Complaint')) return 'complaints';
  if (type.startsWith('Payment')) {
    return role === 'Supervisor' ? null : 'payments';
  }
  if (type.startsWith('Schedule')) return 'schedules';
  if (type === 'Report') return 'reports';
  if (type === 'Request') {
    if (role === 'SuperAdmin' || role === 'Teacher') return 'requests';
    return null;
  }
  return null;
}

export function NotificationDrawer({
  isOpen,
  onClose,
  onUnreadCountChange
}: NotificationDrawerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationsApi.list(false);
      setNotifications(res.data.notifications);
      onUnreadCountChange(res.data.unread_count);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadNotifications();
    }
  }, [isOpen]);

  const handleMarkOne = async (id: string) => {
    try {
      await notificationsApi.markAsRead(id);
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
        onUnreadCountChange(next.filter((n) => !n.is_read).length);
        return next;
      });
    } catch {
      // silent
    }
  };

  const handleMarkAll = async () => {
    try {
      await notificationsApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      onUnreadCountChange(0);
    } catch {
      // silent
    }
  };

  const handleClearAll = async () => {
    if (notifications.length === 0) return;
    setClearing(true);
    try {
      await notificationsApi.clearAll();
      setNotifications([]);
      onUnreadCountChange(0);
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setClearing(false);
    }
  };

  const handleRemoveOne = async (id: string) => {
    try {
      await notificationsApi.removeOne(id);
      setNotifications((prev) => {
        const next = prev.filter((n) => n.id !== id);
        onUnreadCountChange(next.filter((n) => !n.is_read).length);
        return next;
      });
    } catch {
      // silent
    }
  };

  const handleNotificationClick = (item: NotificationItem) => {
    if (!item.is_read) {
      void handleMarkOne(item.id);
    }

    if (user) {
      const targetTab = resolveTargetTabForNotification(item.type, user.role);
      if (targetTab) {
        const basePath = ROLE_BASE_PATH[user.role];
        const params = new URLSearchParams();
        params.set('tab', targetTab);
        if (item.reference_id) {
          params.set('ref', item.reference_id);
        }
        onClose();
        navigate(`${basePath}?${params.toString()}`);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="w-full max-w-md h-full bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[68px] px-4 sm:px-5 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-2 bg-light-subtle dark:bg-dark-subtle shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-5 h-5 text-brand-gold shrink-0" />
            <h2 className="text-base font-bold truncate">الإشعارات</h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={notifications.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors disabled:opacity-50"
            >
              <CheckCheck className="w-3.5 h-3.5 text-brand-emerald dark:text-brand-gold" />
              <span>قراءة الكل</span>
            </button>
            <button
              type="button"
              onClick={() => void handleClearAll()}
              disabled={clearing || notifications.length === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-status-alert-text text-status-alert-text dark:text-status-alert-text-dark transition-colors disabled:opacity-50"
              title="تنظيف جميع الإشعارات"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>تنظيف</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[8px] hover:bg-light-surface dark:hover:bg-dark-surface"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading && (
            <p className="text-sm text-center text-light-secondary dark:text-dark-secondary py-8">
              جارٍ تحميل الإشعارات...
            </p>
          )}
          {error && (
            <p className="text-sm text-center text-status-alert-text dark:text-status-alert-text-dark py-4">
              {error}
            </p>
          )}
          {!loading && !error && notifications.length === 0 && (
            <div className="text-center py-12 text-light-secondary dark:text-dark-secondary text-sm">
              لا توجد إشعارات حالياً.
            </div>
          )}
          {notifications.map((item) => (
            <div
              key={item.id}
              onClick={() => handleNotificationClick(item)}
              className={`p-3.5 rounded-[12px] border cursor-pointer transition-colors duration-150 ${
                item.is_read
                  ? 'bg-light-bg dark:bg-dark-bg border-light-border dark:border-dark-border hover:border-brand-gold/60'
                  : 'bg-light-subtle dark:bg-dark-subtle border-brand-gold hover:border-brand-emerald dark:hover:border-brand-gold'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <h4 className="text-sm font-bold text-light-text dark:text-dark-text">
                  {item.title}
                </h4>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!item.is_read && (
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleRemoveOne(item.id);
                    }}
                    className="p-1 rounded-[6px] text-light-secondary dark:text-dark-secondary hover:text-status-alert-text dark:hover:text-status-alert-text-dark"
                    aria-label="حذف الإشعار"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-light-secondary dark:text-dark-secondary leading-relaxed">
                {item.body}
              </p>
              <p className="text-[11px] text-light-secondary dark:text-dark-secondary mt-2">
                {new Date(item.created_at).toLocaleString('ar-EG')}
              </p>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
