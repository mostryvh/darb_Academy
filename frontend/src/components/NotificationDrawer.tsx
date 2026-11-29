import { useEffect, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { extractApiErrorMessage } from '../api/client';
import { notificationsApi } from '../api/endpoints';
import { NotificationItem } from '../api/types';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
}

export function NotificationDrawer({
  isOpen,
  onClose,
  onUnreadCountChange
}: NotificationDrawerProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="w-full max-w-md h-full bg-light-surface dark:bg-dark-surface border-r border-light-border dark:border-dark-border flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[68px] px-5 border-b border-light-border dark:border-dark-border flex items-center justify-between bg-light-subtle dark:bg-dark-subtle">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-brand-gold" />
            <h2 className="text-base font-bold">الإشعارات</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-semibold bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border hover:border-brand-gold transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5 text-brand-emerald dark:text-brand-gold" />
              <span>قراءة الكل</span>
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
              onClick={() => {
                if (!item.is_read) void handleMarkOne(item.id);
              }}
              className={`p-3.5 rounded-[12px] border cursor-pointer transition-colors duration-150 ${
                item.is_read
                  ? 'bg-light-bg dark:bg-dark-bg border-light-border dark:border-dark-border'
                  : 'bg-light-subtle dark:bg-dark-subtle border-brand-gold'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <h4 className="text-sm font-bold text-light-text dark:text-dark-text">
                  {item.title}
                </h4>
                {!item.is_read && (
                  <span className="w-2.5 h-2.5 rounded-full bg-brand-gold mt-1 shrink-0" />
                )}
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
