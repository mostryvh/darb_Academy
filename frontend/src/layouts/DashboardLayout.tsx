import { ReactNode, useEffect, useState } from 'react';
import { Bell, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { notificationsApi } from '../api/endpoints';
import { NotificationDrawer } from '../components/NotificationDrawer';
import { ROLE_LABELS } from '../components/labels';
import { useTheme } from '../components/ThemeContext';
import { useAuth } from '../features/auth/AuthContext';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

interface DashboardLayoutProps {
  title: string;
  navItems: SidebarNavItem[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  children: ReactNode;
}

export function DashboardLayout({
  title,
  navItems,
  activeTab,
  onTabChange,
  children
}: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    const fetchUnread = async () => {
      try {
        const res = await notificationsApi.unreadCount();
        if (active) setUnreadCount(res.data.unread_count);
      } catch {
        // ignore transient errors
      }
    };
    void fetchUnread();
    const timer = window.setInterval(() => void fetchUnread(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-brand-emerald dark:bg-dark-sidebar text-white">
      <div className="p-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-[12px] bg-white p-1 flex items-center justify-center shrink-0">
            <img src="/logo.png" alt="شعار أكاديمية درب القرآن" className="w-full h-full object-contain" />
          </div>
          <div>
            <p className="text-sm font-extrabold leading-tight text-white">أكاديمية درب القرآن</p>
            <p className="text-[11px] font-semibold tracking-wide text-brand-gold">DARB ACADEMY</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-[8px] text-white/80 hover:bg-white/10"
          aria-label="إغلاق القائمة"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[10px] text-sm font-semibold transition-colors duration-150 ${
                isActive
                  ? 'bg-brand-emerald-hover text-white border-r-4 border-brand-gold'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-brand-gold text-brand-emerald">
                  {item.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        {user && (
          <div className="px-3 py-2.5 rounded-[10px] bg-black/20">
            <p className="text-xs font-bold text-white truncate">{user.full_name}</p>
            <p className="text-[11px] text-brand-gold mt-0.5">{ROLE_LABELS[user.role]}</p>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[10px] bg-white/10 hover:bg-white/20 text-sm font-bold text-white transition-colors duration-150"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden overflow-x-clip bg-light-bg dark:bg-dark-bg text-light-text dark:text-dark-text flex">
      {/* Desktop Fixed Right RTL Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[264px] shrink-0 h-full border-l border-light-border dark:border-dark-border">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Collapsible Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-black/50"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[264px] max-w-[85vw] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area (Independent Scroll on Desktop) */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden">
        <header className="h-[64px] sm:h-[68px] shrink-0 bg-light-surface dark:bg-dark-surface border-b border-light-border dark:border-dark-border px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 lg:static z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle shrink-0"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base lg:text-lg font-extrabold text-brand-emerald dark:text-dark-text truncate">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="relative p-2 sm:p-2.5 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle hover:border-brand-gold transition-colors duration-150"
              aria-label="الإشعارات"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-status-alert-text text-white text-[11px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-[10px] border border-light-border dark:border-dark-border bg-light-subtle dark:bg-dark-subtle text-xs sm:text-sm font-semibold hover:border-brand-gold transition-colors duration-150"
              aria-label="تبديل المظهر"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-brand-gold" />
              ) : (
                <Moon className="w-4 h-4 text-brand-emerald" />
              )}
              <span className="hidden sm:inline">{isDark ? 'نهاري' : 'ليلي'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 lg:overflow-y-auto p-3 sm:p-4 lg:p-6 min-w-0 animate-fade-slide">
          {children}
        </main>
      </div>

      <NotificationDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
    </div>
  );
}
