'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorBanner,
  Input,
  PageHeader,
  Surface,
} from '@/components/ui';

export interface ParentDirectoryItem {
  membershipId: string;
  userId: string;
  username: string;
  fullName: string;
  initialPassword?: string | null;
  isActive: boolean;
  children: {
    studentProfileId: string;
    fullName: string;
    academicCode: string;
    relation: string;
    classroom: string | null;
  }[];
}

export function ParentsPanel({
  schoolId,
  parents,
  locale,
  onSelectStudent,
}: {
  schoolId: string;
  parents: ParentDirectoryItem[];
  locale: Locale;
  onSelectStudent?: (studentProfileId: string) => void;
}) {
  const isAr = locale === 'ar';
  const [search, setSearch] = useState('');
  const [selectedParent, setSelectedParent] = useState<ParentDirectoryItem | null>(null);
  const [shownPassword, setShownPassword] = useState<string | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [customPassword, setCustomPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parents;
    return parents.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        p.children.some((c) => c.fullName.toLowerCase().includes(q)),
    );
  }, [parents, search]);

  async function handleReset(userId: string) {
    setError('');
    setResetSuccess('');
    setResetting(true);
    try {
      const res = await apiFetch<{ username: string; newPassword: string }>(
        `/school-admin/parents/${userId}/reset-password`,
        {
          method: 'POST',
          schoolId,
          body: JSON.stringify(customPassword ? { newPassword: customPassword } : {}),
        },
      );
      setShownPassword(res.newPassword);
      setPasswordVisible(true);
      setCustomPassword('');
      setResetSuccess(isAr ? 'تم تعيين كلمة المرور بنجاح' : 'Password updated successfully');
      if (selectedParent) {
        selectedParent.initialPassword = res.newPassword;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setResetting(false);
    }
  }

  function copyVal(key: string, val: string) {
    navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1500);
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'سجل أولياء الأمور' : 'Parents Directory'}
        subtitle={
          isAr
            ? 'اضغط على أي صف لعرض تفاصيل ولي الأمر وأبنائه المرتبطين وإدارة حسابه'
            : 'Click any row to view parent details, linked students, and account credentials'
        }
      />

      <div className="relative max-w-xs">
        <Search
          className="w-3.5 h-3.5 text-academic-muted absolute start-3 top-2.5"
          strokeWidth={1.75}
        />
        <Input
          placeholder={isAr ? 'بحث باسم ولي الأمر أو الابن...' : 'Search parent or child...'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-8 h-8 text-[12px]"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا يوجد أولياء أمور مسجلون بعد' : 'No parents activated yet'}
          description={
            isAr
              ? 'يظهر أولياء الأمور هنا تلقائياً بمجرد تفعيل حساباتهم بكود الطالب من التطبيق.'
              : 'Parents appear here automatically once they activate via student invite code.'
          }
        />
      ) : (
        <Surface className="overflow-x-auto">
          <table className="w-full text-[13px] text-start border-collapse">
            <thead>
              <tr className="border-b border-academic-border bg-academic-bg/60 text-[11px] font-medium text-academic-muted uppercase">
                <th className="py-2.5 px-3 text-start">{isAr ? 'ولي الأمر' : 'Parent'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'اسم المستخدم' : 'Username'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الأبناء المرتبطون' : 'Linked Students'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-academic-border">
              {filtered.map((p) => (
                <tr
                  key={p.membershipId}
                  onClick={() => {
                    setSelectedParent(p);
                    setShownPassword(p.initialPassword ?? null);
                    setPasswordVisible(false);
                    setCustomPassword('');
                    setResetSuccess('');
                    setError('');
                  }}
                  className="hover:bg-academic-bg/70 cursor-pointer transition-colors duration-150"
                >
                  <td className="py-2.5 px-3 font-medium">{p.fullName}</td>
                  <td className="py-2.5 px-3 font-mono text-[12px] text-academic-muted">
                    {p.username}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap gap-1">
                      {p.children.map((c) => (
                        <Badge key={c.studentProfileId} tone="primary">
                          {c.fullName}
                          {c.classroom ? ` (${c.classroom})` : ''}
                        </Badge>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      )}

      <Drawer
        open={Boolean(selectedParent)}
        title={selectedParent?.fullName || ''}
        subtitle={selectedParent?.username}
        onClose={() => setSelectedParent(null)}
      >
        {selectedParent && (
          <>
            <ErrorBanner message={error} />
            {resetSuccess && (
              <div className="text-[12px] text-academic-primary bg-academic-selected border border-academic-primary/20 rounded-[4px] px-3 py-2">
                {resetSuccess}
              </div>
            )}

            <Surface className="p-3.5 space-y-3 bg-academic-bg/40">
              <p className="text-[12px] font-semibold text-academic-text">
                {isAr ? 'بيانات دخول ولي الأمر' : 'Parent Account Credentials'}
              </p>

              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-academic-muted block">
                      {isAr ? 'اسم المستخدم' : 'Username'}
                    </span>
                    <span className="font-mono font-semibold">{selectedParent.username}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyVal('p_user', selectedParent.username)}
                    className="p-1 text-academic-muted hover:text-academic-primary"
                  >
                    {copiedField === 'p_user' ? (
                      <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                    ) : (
                      <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                  </button>
                </div>

                <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] text-academic-muted block">
                      {isAr ? 'كلمة المرور' : 'Password'}
                    </span>
                    <span className="font-mono font-semibold tracking-wider">
                      {shownPassword ? (
                        passwordVisible ? (
                          shownPassword
                        ) : (
                          '••••••••'
                        )
                      ) : (
                        <span className="text-academic-muted text-[11px]">
                          {isAr ? 'غير محدد' : 'Not set'}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {shownPassword && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPasswordVisible((v) => !v)}
                          className="p-1 text-academic-muted hover:text-academic-primary"
                          title={passwordVisible ? 'إخفاء' : 'إظهار'}
                        >
                          {passwordVisible ? (
                            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                          ) : (
                            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyVal('p_pass', shownPassword)}
                          className="p-1 text-academic-muted hover:text-academic-primary"
                        >
                          {copiedField === 'p_pass' ? (
                            <Check className="w-3.5 h-3.5 text-academic-primary" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-academic-border">
                <Input
                  placeholder={isAr ? 'كلمة مرور جديدة (اختياري)' : 'New password (optional)'}
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  className="flex-1 text-[12px]"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleReset(selectedParent.userId)}
                  disabled={resetting}
                >
                  <KeyRound className="w-3 h-3" strokeWidth={1.75} />
                  <span>{resetting ? (isAr ? 'جاري...' : '...') : isAr ? 'تعيين' : 'Set'}</span>
                </Button>
              </div>
              <p className="text-[11px] text-academic-muted">
                {isAr
                  ? 'اتركه فارغاً لتوليد كلمة مرور عشوائية تلقائياً'
                  : 'Leave blank to auto-generate a random password'}
              </p>
            </Surface>

            <div className="space-y-2">
              <p className="text-[11px] font-medium text-academic-muted uppercase">
                {isAr
                  ? `الأبناء المرتبطون (${selectedParent.children.length})`
                  : `Linked Students (${selectedParent.children.length})`}
              </p>
              {selectedParent.children.length === 0 ? (
                <EmptyState title={isAr ? 'لا يوجد أبناء مرتبطون' : 'No linked students'} />
              ) : (
                <Surface className="divide-y divide-academic-border">
                  {selectedParent.children.map((c) => (
                    <button
                      type="button"
                      key={c.studentProfileId}
                      onClick={() => {
                        setSelectedParent(null);
                        onSelectStudent?.(c.studentProfileId);
                      }}
                      className="w-full text-start p-3 flex items-center justify-between gap-2 hover:bg-academic-bg transition-colors duration-150"
                    >
                      <div>
                        <p className="text-[13px] font-medium text-academic-primary">
                          {c.fullName}
                        </p>
                        <p className="text-[11px] text-academic-muted mt-0.5">
                          {c.classroom || (isAr ? 'بدون فصل' : 'Unassigned')} ·{' '}
                          <span className="font-mono">{c.academicCode}</span>
                        </p>
                      </div>
                      <Badge tone="neutral">{c.relation}</Badge>
                    </button>
                  ))}
                </Surface>
              )}
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}
