'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Globe, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { Locale } from '@/lib/design-tokens';
import { applyTheme, getSavedTheme, ThemeMode } from '@/lib/theme';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: string | number;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

interface AppShellProps {
  brandTitle: string;
  brandSubtitle: string;
  userName: string;
  groups: NavGroup[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onLogout: () => void;
  locale: Locale;
  onToggleLocale: () => void;
  alertCount?: number;
  onOpenAlerts?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  brandTitle,
  brandSubtitle,
  userName,
  groups,
  activeTab,
  onSelectTab,
  onLogout,
  locale,
  onToggleLocale,
  alertCount = 0,
  onOpenAlerts,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('light');

  useEffect(() => {
    const saved = getSavedTheme();
    setTheme(saved);
    applyTheme(saved);
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-academic-surface border-e border-academic-border">
      {/* Brand header */}
      <div className="px-4 py-3.5 border-b border-academic-border flex items-center justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-[2px] bg-academic-primary shrink-0" />
            <p className="text-[14px] font-semibold text-academic-text truncate">
              {brandTitle}
            </p>
          </div>
          <p className="text-[11px] text-academic-muted truncate mt-0.5">
            {brandSubtitle}
          </p>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1 text-academic-muted hover:text-academic-text"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {/* Grouped Navigation (Linear-inspired) */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-2 mb-1 text-[11px] font-medium text-academic-muted uppercase tracking-wider">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] text-[13px] transition-colors duration-150 ${
                      isActive
                        ? 'bg-academic-selected text-academic-primary font-medium'
                        : 'text-academic-text hover:bg-academic-bg'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-academic-primary' : 'text-academic-muted'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="text-[11px] font-mono text-academic-muted">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer Controls */}
      <div className="p-2.5 border-t border-academic-border space-y-1">
        <div className="px-2.5 py-1.5 flex items-center justify-between text-[12px] text-academic-muted">
          <span className="truncate font-medium text-academic-text">{userName}</span>
          <div className="flex items-center gap-1 shrink-0">
            {onOpenAlerts && (
              <button
                type="button"
                onClick={onOpenAlerts}
                className="relative inline-flex items-center justify-center p-1 rounded-[4px] border border-academic-border hover:bg-academic-bg text-academic-text transition-colors duration-150"
                title={locale === 'ar' ? 'التنبيهات الذكية' : 'Smart Alerts'}
              >
                <Bell className="w-3.5 h-3.5" strokeWidth={1.75} />
                {alertCount > 0 && (
                  <span className="absolute -top-1.5 -end-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono flex items-center justify-center leading-none">
                    {alertCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center p-1 rounded-[4px] border border-academic-border hover:bg-academic-bg text-academic-text transition-colors duration-150"
              title={
                theme === 'dark'
                  ? locale === 'ar'
                    ? 'الوضع الفاتح'
                    : 'Light mode'
                  : locale === 'ar'
                    ? 'الوضع الداكن'
                    : 'Dark mode'
              }
              aria-label="Toggle dark mode"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
              ) : (
                <Moon className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
            </button>
            <button
              onClick={onToggleLocale}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-academic-border hover:bg-academic-bg text-[11px] font-mono text-academic-text transition-colors duration-150"
              title="Switch Language / Direction"
            >
              <Globe className="w-3 h-3" strokeWidth={1.75} />
              {locale === 'ar' ? 'EN' : 'AR'}
            </button>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[4px] text-[13px] text-academic-muted hover:text-red-700 hover:bg-red-50 dark:hover:text-red-300 dark:hover:bg-red-950/50 transition-colors duration-150"
        >
          <LogOut className="w-4 h-4" strokeWidth={1.75} />
          <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Sign out'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-academic-bg text-academic-text">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/25"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar on Mobile */}
        <header className="md:hidden h-12 px-4 bg-academic-surface border-b border-academic-border flex items-center justify-between">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-[4px] border border-academic-border text-academic-text"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <span className="text-[13px] font-semibold">{brandTitle}</span>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1.5 rounded-[4px] border border-academic-border text-academic-text"
            aria-label="Toggle dark mode"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 py-5">
          {children}
        </main>
      </div>
    </div>
  );
}
