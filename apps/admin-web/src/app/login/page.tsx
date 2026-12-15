'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Lock, Moon, Sun, User } from 'lucide-react';
import {
  apiFetch,
  AuthSession,
  consumeAuthNotice,
  saveSession,
} from '@/lib/api';
import {
  applyDocumentDirection,
  getSavedLocale,
  Locale,
} from '@/lib/design-tokens';
import { applyTheme, getSavedTheme, ThemeMode } from '@/lib/theme';
import { Button, ErrorBanner, Input, Surface } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('ar');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = getSavedLocale();
    setLocale(saved);
    applyDocumentDirection(saved);
    const savedTheme = getSavedTheme();
    setTheme(savedTheme);
    applyTheme(savedTheme);

    const notice = consumeAuthNotice();
    if (notice) {
      setError(notice);
    } else if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('reason') ===
        'session_expired'
    ) {
      setError(
        saved === 'ar'
          ? 'تم إنهاء جلستك (بسبب تحديث الصلاحيات أو تسجيل الخروج). يرجى تسجيل الدخول مجدداً.'
          : 'Your session has ended due to updated permissions or logout. Please sign in again.',
      );
    }
  }, []);

  function toggleTheme() {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
  }

  function toggleLocale() {
    const next: Locale = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    applyDocumentDirection(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<AuthSession>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      saveSession(data);
      router.push(
        data.user.isSuperAdmin
          ? '/super-admin'
          : data.user.isMinistryAdmin
            ? '/ministry'
            : '/dashboard',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : locale === 'ar'
            ? 'فشل تسجيل الدخول'
            : 'Authentication failed',
      );
    } finally {
      setLoading(false);
    }
  }

  const isAr = locale === 'ar';

  return (
    <div className="min-h-screen bg-academic-bg flex flex-col justify-between p-4 md:p-6">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-academic-primary" />
          <span className="text-[13px] font-semibold text-academic-text tracking-tight">
            {isAr ? 'نظام الإدارة المدرسية' : 'Academic Operations ERP'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center p-1.5 rounded-[4px] border border-academic-border bg-academic-surface text-academic-text hover:bg-academic-bg transition-colors duration-150"
            aria-label="Toggle dark mode"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
            ) : (
              <Moon className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            onClick={toggleLocale}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-academic-border bg-academic-surface text-[12px] font-mono text-academic-text hover:bg-academic-bg transition-colors duration-150"
          >
            <Globe className="w-3.5 h-3.5 text-academic-muted" strokeWidth={1.75} />
            {isAr ? 'EN' : 'AR'}
          </button>
        </div>
      </div>

      <div className="w-full max-w-[380px] mx-auto my-auto py-8">
        <Surface className="p-6 space-y-5">
          <div className="border-b border-academic-border pb-4">
            <h1 className="text-[18px] font-semibold text-academic-text tracking-tight">
              {isAr ? 'تسجيل الدخول إلى المنصة' : 'Sign in to workspace'}
            </h1>
            <p className="text-[12px] text-academic-muted mt-1">
              {isAr
                ? 'بوابة إدارة المدرسة، الوكلاء، المشرفين والمعلمين'
                : 'Platform administration, principals, supervisors & teachers portal'}
            </p>
          </div>

          <ErrorBanner message={error} />

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-academic-text mb-1">
                {isAr ? 'اسم المستخدم' : 'Username'}
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-academic-muted absolute start-3 top-2.5"
                  strokeWidth={1.75}
                />
                <Input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="noor_admin"
                  className="ps-9"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-academic-text mb-1">
                {isAr ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-academic-muted absolute start-3 top-2.5"
                  strokeWidth={1.75}
                />
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="ps-9"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full">
              {loading
                ? isAr
                  ? 'جاري التحقق...'
                  : 'Signing in...'
                : isAr
                  ? 'دخول'
                  : 'Sign in'}
            </Button>
          </form>

          <div className="pt-3 border-t border-academic-border space-y-2">
            <p className="text-[11px] font-medium text-academic-muted">
              {isAr ? 'تعبئة سريعة لحسابات الاختبار:' : 'Quick-fill demo accounts:'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setUsername('noor_admin');
                  setPassword('noor123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'مدير المدرسة' : 'School Admin'}
                </span>
                <span className="font-mono text-academic-muted">noor_admin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('superadmin');
                  setPassword('admin123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'السوبر أدمن' : 'Super Admin'}
                </span>
                <span className="font-mono text-academic-muted">superadmin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('noor_vp');
                  setPassword('123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'وكيل المدرسة' : 'Vice Principal'}
                </span>
                <span className="font-mono text-academic-muted">noor_vp</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('fahad_sup');
                  setPassword('123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'المشرف التربوي' : 'Supervisor'}
                </span>
                <span className="font-mono text-academic-muted">fahad_sup</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('khaled_math');
                  setPassword('123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'المعلم' : 'Teacher'}
                </span>
                <span className="font-mono text-academic-muted">khaled_math</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('ministry_officer');
                  setPassword('ministry123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'وزارة التربية والتعليم' : 'Ministry of Education'}
                </span>
                <span className="font-mono text-academic-muted">ministry_officer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('mgr_0935');
                  setPassword('Manager123456');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'مدير اختبار' : 'Test Manager'}
                </span>
                <span className="font-mono text-academic-muted">mgr_0935</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('emp_0935');
                  setPassword('123123');
                }}
                className="px-2.5 py-1.5 text-[11px] rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-academic-text text-start transition-colors duration-150"
              >
                <span className="block font-medium">
                  {isAr ? 'موظف اختبار' : 'Test Employee'}
                </span>
                <span className="font-mono text-academic-muted">emp_0935</span>
              </button>
            </div>
          </div>
        </Surface>
      </div>

      <p className="text-center text-[11px] text-academic-muted">
        Modern Academic Minimalism • Multi-Tenant School SaaS
      </p>
    </div>
  );
}
