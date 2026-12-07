'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Button, Drawer, ErrorBanner, Input } from '@/components/ui';
import type { CustomRoleItem } from '@/components/features/roles/RolesTreePanel';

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

export function AddStaffDrawer({
  open,
  schoolId,
  grades,
  classrooms,
  locale,
  onClose,
  onCreated,
}: {
  open: boolean;
  schoolId: string;
  grades: { id: string; name: string }[];
  classrooms: { id: string; name: string; grade: { name: string } }[];
  locale: Locale;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [availableCustomRoles, setAvailableCustomRoles] = useState<CustomRoleItem[]>([]);
  const [customRoleIds, setCustomRoleIds] = useState<string[]>([]);
  const [allClassrooms, setAllClassrooms] = useState(true);
  const [selectedGradeIds, setSelectedGradeIds] = useState<string[]>([]);
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !schoolId) return;
    apiFetch<CustomRoleItem[]>('/roles', { schoolId })
      .then((list) => {
        const activeList = list.filter((r) => r.isActive);
        setAvailableCustomRoles(activeList);
        setCustomRoleIds((prev) => {
          if (prev.length > 0) return prev;
          const teacher = activeList.find((r) => r.key === 'TEACHER');
          return teacher ? [teacher.id] : activeList[0] ? [activeList[0].id] : [];
        });
      })
      .catch(() => setAvailableCustomRoles([]));
  }, [open, schoolId]);

  const derivedRoles = deriveLegacyRoles(customRoleIds, availableCustomRoles);
  const hasSupervisor = derivedRoles.includes('SUPERVISOR');

  function toggleCustomRole(roleId: string) {
    setCustomRoleIds((prev) =>
      prev.includes(roleId)
        ? prev.length > 1
          ? prev.filter((id) => id !== roleId)
          : prev
        : [...prev, roleId],
    );
  }

  function generatePassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)];
    setPassword(out);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiFetch('/school-admin/staff', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          fullName,
          username,
          password,
          roles: derivedRoles,
          customRoleIds,
          ...(hasSupervisor
            ? {
                allClassrooms,
                gradeIds: allClassrooms ? undefined : selectedGradeIds,
                classroomIds: allClassrooms ? undefined : selectedClassroomIds,
              }
            : {}),
        }),
      });
      setFullName('');
      setUsername('');
      setPassword('');
      setCustomRoleIds([]);
      setAllClassrooms(true);
      setSelectedGradeIds([]);
      setSelectedClassroomIds([]);
      await onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create staff member');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Drawer
      open={open}
      maxWidthClass="max-w-md"
      title={isAr ? 'إضافة عضو في الكادر' : 'Add Staff Member'}
      subtitle={
        isAr
          ? 'إنشاء حساب جديد للمعلم أو المشرف أو الوكيل وتحديد صلاحياته'
          : 'Create a staff account and assign school roles'
      }
      onClose={onClose}
    >
      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5">
        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'الاسم الكامل *' : 'Full Name *'}
          </label>
          <Input
            required
            autoComplete="off"
            placeholder={isAr ? 'مثال: أ. محمد عبدالله الشهري' : 'Full name'}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1">
            {isAr ? 'اسم المستخدم *' : 'Username *'}
          </label>
          <Input
            required
            autoComplete="new-username"
            placeholder="mohammed_math"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[12px] font-medium">
              {isAr ? 'كلمة المرور *' : 'Password *'}
            </label>
            <button
              type="button"
              onClick={generatePassword}
              className="text-[11px] text-academic-primary hover:underline"
            >
              {isAr ? 'توليد تلقائي' : 'Auto-generate'}
            </button>
          </div>
          <Input
            required
            minLength={6}
            autoComplete="new-password"
            placeholder={isAr ? '6 أحرف على الأقل' : 'At least 6 characters'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-[12px] font-medium mb-1.5">
            {isAr ? 'الأدوار والصلاحيات (من الشجرة) *' : 'Roles (from Tree) *'}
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

        {hasSupervisor && (
          <div className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2">
            <p className="text-[12px] font-semibold text-academic-text">
              {isAr ? 'نطاق الإشراف' : 'Supervisor Scope'}
            </p>
            <label className="flex items-center gap-2 text-[12px] cursor-pointer">
              <input
                type="checkbox"
                checked={allClassrooms}
                onChange={(e) => setAllClassrooms(e.target.checked)}
              />
              <span>{isAr ? 'يشرف على جميع فصول المدرسة' : 'All school classrooms'}</span>
            </label>
            {!allClassrooms && (
              <div className="space-y-2 pt-1">
                {grades.length > 0 && (
                  <div>
                    <p className="text-[11px] text-academic-muted mb-1">
                      {isAr ? 'الصفوف:' : 'Grades:'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {grades.map((g) => {
                        const checked = selectedGradeIds.includes(g.id);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              setSelectedGradeIds((prev) =>
                                checked ? prev.filter((x) => x !== g.id) : [...prev, g.id],
                              )
                            }
                            className={`px-2 py-1 rounded-[4px] text-[11px] border ${
                              checked
                                ? 'bg-academic-selected border-academic-primary text-academic-primary'
                                : 'bg-academic-surface border-academic-border text-academic-muted'
                            }`}
                          >
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {classrooms.length > 0 && (
                  <div>
                    <p className="text-[11px] text-academic-muted mb-1">
                      {isAr ? 'أو فصول محددة:' : 'Or specific classrooms:'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {classrooms.map((c) => {
                        const checked = selectedClassroomIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setSelectedClassroomIds((prev) =>
                                checked ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                              )
                            }
                            className={`px-2 py-1 rounded-[4px] text-[11px] border ${
                              checked
                                ? 'bg-academic-selected border-academic-primary text-academic-primary'
                                : 'bg-academic-surface border-academic-border text-academic-muted'
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <Button type="submit" disabled={loading} className="w-full">
          {loading
            ? isAr
              ? 'جاري الإضافة...'
              : 'Adding...'
            : isAr
              ? 'إنشاء حساب الموظف'
              : 'Create Staff Account'}
        </Button>
      </form>
    </Drawer>
  );
}
