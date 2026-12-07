'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, Drawer, ErrorBanner, Input, Surface } from '@/components/ui';
import type { CustomRoleItem } from '@/components/features/roles/RolesTreePanel';

export interface StaffMemberItem {
  id: string;
  isActive?: boolean;
  user: {
    id: string;
    username: string;
    fullName: string;
    initialPassword?: string | null;
    isActive?: boolean;
  };
  roles: { role: string }[];
  customRoles?: {
    customRole: {
      id: string;
      key?: string | null;
      nameAr: string;
      nameEn: string;
      color: string;
    };
  }[];
  supervisorScopes?: {
    id: string;
    allClassrooms: boolean;
    grade?: { name: string } | null;
    classroom?: { name: string } | null;
  }[];
}

const LEGACY_ROLE_KEYS = new Set([
  'SCHOOL_ADMIN',
  'VICE_PRINCIPAL',
  'SUPERVISOR',
  'TEACHER',
]);

function deriveLegacyRoles(
  selectedIds: string[],
  customRoles: CustomRoleItem[],
): string[] {
  const out = new Set<string>();
  for (const id of selectedIds) {
    const cr = customRoles.find((r) => r.id === id);
    if (cr?.key && LEGACY_ROLE_KEYS.has(cr.key)) {
      out.add(cr.key);
    }
  }
  return Array.from(out);
}

export function StaffDetailDrawer({
  member,
  schoolId,
  classrooms,
  locale,
  onClose,
  onUpdated,
}: {
  member: StaffMemberItem | null;
  schoolId: string;
  classrooms: { id: string; name: string; homeroomTeacherName?: string | null; grade: { name: string } }[];
  locale: Locale;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [fullName, setFullName] = useState('');
  const [availableCustomRoles, setAvailableCustomRoles] = useState<CustomRoleItem[]>([]);
  const [customRoleIds, setCustomRoleIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [shownPassword, setShownPassword] = useState<string | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [customPassword, setCustomPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetSuccess, setResetSuccess] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!member) return;
    setFullName(member.user.fullName);
    const assignedIds = (member.customRoles || []).map((cr) => cr.customRole.id);
    setCustomRoleIds(assignedIds);
    setIsActive(member.isActive ?? member.user.isActive ?? true);
    setShownPassword(member.user.initialPassword ?? null);
    setPasswordVisible(false);
    setCustomPassword('');
    setResetSuccess('');
    setError('');
    if (schoolId) {
      apiFetch<CustomRoleItem[]>('/roles', { schoolId })
        .then((list) => {
          const activeList = list.filter((r) => r.isActive);
          setAvailableCustomRoles(activeList);
          if (assignedIds.length === 0 && member.roles.length > 0) {
            const legacySet = new Set(member.roles.map((r) => r.role));
            const matched = activeList
              .filter((cr) => cr.key && legacySet.has(cr.key))
              .map((cr) => cr.id);
            if (matched.length > 0) setCustomRoleIds(matched);
          }
        })
        .catch(() => setAvailableCustomRoles([]));
    }
  }, [member, schoolId]);

  if (!member) return null;

  const homeroomClasses = classrooms.filter(
    (c) => c.homeroomTeacherName === member.user.fullName,
  );

  function copyVal(key: string, val: string) {
    navigator.clipboard?.writeText(val);
    setCopiedField(key);
    setTimeout(() => setCopiedField(''), 1500);
  }

  function toggleCustomRole(roleId: string) {
    setCustomRoleIds((prev) =>
      prev.includes(roleId)
        ? prev.length > 1
          ? prev.filter((id) => id !== roleId)
          : prev
        : [...prev, roleId],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!member) return;
    setSaving(true);
    setError('');
    try {
      const derivedRoles = deriveLegacyRoles(customRoleIds, availableCustomRoles);
      await apiFetch(`/school-admin/staff/${member.id}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          fullName,
          roles: derivedRoles,
          customRoleIds,
          isActive,
        }),
      });
      await onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update staff');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword() {
    if (!member) return;
    setError('');
    setResetSuccess('');
    setResetting(true);
    try {
      const res = await apiFetch<{ newPassword: string }>(
        `/school-admin/staff/${member.id}/reset-password`,
        {
          method: 'POST',
          schoolId,
          body: JSON.stringify(customPassword ? { newPassword: customPassword } : {}),
        },
      );
      setShownPassword(res.newPassword);
      setPasswordVisible(true);
      setCustomPassword('');
      setResetSuccess(isAr ? 'تم تعيين كلمة المرور بنجاح' : 'Password updated');
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setResetting(false);
    }
  }

  return (
    <Drawer
      open={Boolean(member)}
      title={member.user.fullName}
      subtitle={member.user.username}
      onClose={onClose}
    >
      <ErrorBanner message={error} />
      {resetSuccess && (
        <div className="text-[12px] text-academic-primary bg-academic-selected border border-academic-primary/20 rounded-[4px] px-3 py-2">
          {resetSuccess}
        </div>
      )}

      {/* Credentials Box */}
      <Surface className="p-3.5 space-y-3 bg-academic-bg/40">
        <p className="text-[12px] font-semibold text-academic-text">
          {isAr ? 'بيانات دخول الموظف' : 'Staff Credentials'}
        </p>

        <div className="grid grid-cols-2 gap-2 text-[12px]">
          <div className="bg-academic-surface p-2.5 rounded-[4px] border border-academic-border flex items-center justify-between">
            <div>
              <span className="text-[11px] text-academic-muted block">
                {isAr ? 'اسم المستخدم' : 'Username'}
              </span>
              <span className="font-mono font-semibold">{member.user.username}</span>
            </div>
            <button
              type="button"
              onClick={() => copyVal('s_user', member.user.username)}
              className="p-1 text-academic-muted hover:text-academic-primary"
            >
              {copiedField === 's_user' ? (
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
                  >
                    {passwordVisible ? (
                      <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                    ) : (
                      <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyVal('s_pass', shownPassword)}
                    className="p-1 text-academic-muted hover:text-academic-primary"
                  >
                    {copiedField === 's_pass' ? (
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
            onClick={handleResetPassword}
            disabled={resetting}
          >
            <KeyRound className="w-3 h-3" strokeWidth={1.75} />
            <span>{resetting ? (isAr ? 'جاري...' : '...') : isAr ? 'تعيين' : 'Set'}</span>
          </Button>
        </div>
      </Surface>

      {/* Edit Name, Roles & Status */}
      <form onSubmit={handleSave} className="space-y-3.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium text-academic-muted uppercase">
            {isAr ? 'الصلاحيات والبيانات' : 'Roles & Profile'}
          </p>
          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium border ${
              isActive
                ? 'bg-academic-selected border-academic-primary/30 text-academic-primary'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {isActive ? (isAr ? 'الحساب نشط' : 'Active') : isAr ? 'الحساب موقوف' : 'Suspended'}
          </button>
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الاسم الكامل' : 'Full Name'}
          </label>
          <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1.5">
            {isAr ? 'الأدوار الوظيفية (من الشجرة)' : 'Roles (from Tree)'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {availableCustomRoles.map((cr) => {
              const active = customRoleIds.includes(cr.id);
              return (
                <button
                  key={cr.id}
                  type="button"
                  onClick={() => toggleCustomRole(cr.id)}
                  className={`p-2 rounded-[4px] border text-[12px] font-medium text-start flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-academic-selected border-academic-primary text-academic-primary'
                      : 'bg-academic-surface border-academic-border text-academic-muted hover:text-academic-text'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cr.color }}
                  />
                  <span className="truncate">{isAr ? cr.nameAr : cr.nameEn}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Button type="submit" size="sm" disabled={saving} className="w-full">
          {saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save Changes'}
        </Button>
      </form>

      {/* Homeroom Classrooms & Supervision Scope */}
      <Surface className="p-3.5 space-y-2 bg-academic-bg/40">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-academic-text">
          <UserCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
          <span>{isAr ? 'مربي الفصول' : 'Homeroom Assignments'}</span>
        </div>
        {homeroomClasses.length === 0 ? (
          <p className="text-[12px] text-academic-muted">
            {isAr ? 'غير معيّن كمربي فصل حالياً.' : 'No homeroom classrooms assigned.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {homeroomClasses.map((c) => (
              <Badge key={c.id} tone="primary">
                {c.grade.name} — {c.name}
              </Badge>
            ))}
          </div>
        )}
      </Surface>

      {member.supervisorScopes && member.supervisorScopes.length > 0 && (
        <Surface className="p-3.5 space-y-2 bg-academic-bg/40">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-academic-text">
            <ShieldCheck className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
            <span>{isAr ? 'نطاق الإشراف' : 'Supervision Scope'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {member.supervisorScopes.map((sc) => (
              <Badge key={sc.id} tone="neutral">
                {sc.allClassrooms
                  ? isAr
                    ? 'جميع الفصول'
                    : 'All Classrooms'
                  : sc.grade?.name || sc.classroom?.name || '—'}
              </Badge>
            ))}
          </div>
        </Surface>
      )}
    </Drawer>
  );
}
