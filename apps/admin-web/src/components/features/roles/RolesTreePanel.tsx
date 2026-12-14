'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderTree,
  GripVertical,
  MinusSquare,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Square,
  Trash2,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_TREE,
  PermissionGroup,
} from '@school-saas/shared';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import {
  Badge,
  Button,
  Drawer,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import { toast } from '@/components/ui/Toast';

export interface CustomRoleItem {
  id: string;
  schoolId: string;
  key?: string | null;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  color: string;
  parentRoleId?: string | null;
  permissions: string[];
  isSystem: boolean;
  isActive: boolean;
  memberCount: number;
}

interface RolePalettePreset {
  presetKey: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  color: string;
  permissions: string[];
}

const ROLE_PALETTE_PRESETS: RolePalettePreset[] = [
  ...DEFAULT_ROLE_TEMPLATES.filter((t) => t.key !== 'SCHOOL_ADMIN').map((t) => ({
    presetKey: t.key,
    nameAr: t.nameAr,
    nameEn: t.nameEn,
    descriptionAr: t.description,
    color: t.color,
    permissions: t.permissions,
  })),
  {
    presetKey: 'CUSTOM_BLANK',
    nameAr: 'دور مخصص فارغ',
    nameEn: 'Blank Custom Role',
    descriptionAr: 'ابدأ من الصفر وحدد الصلاحيات يدوياً',
    color: '#64748B',
    permissions: ['overview.view'],
  },
];

const COLOR_PRESETS = [
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#EF4444',
];

export function RolesTreePanel({
  schoolId,
  locale,
}: {
  schoolId: string;
  locale: Locale;
}) {
  const isAr = locale === 'ar';

  const [roles, setRoles] = useState<CustomRoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Drawer editing state (opens when clicking a role node)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of PERMISSION_TREE) initial[g.key] = true;
    return initial;
  });

  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#4F46E5');
  const [parentRoleId, setParentRoleId] = useState<string>('');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Drag & Drop state (either existing role id or palette presetKey)
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingPreset, setDraggingPreset] = useState<RolePalettePreset | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null); // roleId or 'ROOT'

  // Canvas Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [panState, setPanState] = useState<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);

  // Create modal & Delete confirmation modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newNameAr, setNewNameAr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newColor, setNewColor] = useState('#10B981');
  const [newParentId, setNewParentId] = useState<string>('');
  const [copyFromId, setCopyFromId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [initializingDefaults, setInitializingDefaults] = useState(false);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<CustomRoleItem[]>('/roles', { schoolId });
      setRoles(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  async function handleInitializeDefaults() {
    setInitializingDefaults(true);
    setError('');
    try {
      const res = await apiFetch<{ initialized: boolean; roles: CustomRoleItem[] }>(
        '/roles/initialize-defaults',
        { method: 'POST', schoolId },
      );
      setRoles(res.roles ?? []);
      toast.success(
        isAr ? 'تمت تهيئة الأدوار الافتراضية بنجاح' : 'Default roles initialized',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize default roles');
    } finally {
      setInitializingDefaults(false);
    }
  }

  const editingRole = useMemo(
    () => roles.find((r) => r.id === editingId) ?? null,
    [roles, editingId],
  );

  useEffect(() => {
    if (!editingRole) return;
    setNameAr(editingRole.nameAr);
    setNameEn(editingRole.nameEn);
    setDescription(editingRole.description ?? '');
    setColor(editingRole.color || '#4F46E5');
    setParentRoleId(editingRole.parentRoleId ?? '');
    setPermissions(editingRole.permissions ?? []);
  }, [editingRole]);

  const childrenMap = useMemo(() => {
    const map = new Map<string | null, CustomRoleItem[]>();
    for (const role of roles) {
      const pid = role.parentRoleId ?? null;
      const list = map.get(pid) ?? [];
      list.push(role);
      map.set(pid, list);
    }
    return map;
  }, [roles]);

  const rootRoles = useMemo(() => {
    const idSet = new Set(roles.map((r) => r.id));
    return roles.filter((r) => !r.parentRoleId || !idSet.has(r.parentRoleId));
  }, [roles]);

  const isSystemAdminRole = editingRole?.key === 'SCHOOL_ADMIN';

  function isDescendant(ancestorId: string, candidateId: string): boolean {
    const children = childrenMap.get(ancestorId) ?? [];
    for (const child of children) {
      if (child.id === candidateId || isDescendant(child.id, candidateId)) {
        return true;
      }
    }
    return false;
  }

  async function handleCreateFromPreset(
    preset: RolePalettePreset,
    targetParentId: string | null,
  ) {
    setDraggingPreset(null);
    setDragOverTarget(null);
    setError('');
    try {
      const existingCount = roles.filter((r) =>
        r.nameAr.startsWith(preset.nameAr),
      ).length;
      const suffixAr = existingCount > 0 ? ` (${existingCount + 1})` : '';
      const suffixEn = existingCount > 0 ? ` (${existingCount + 1})` : '';

      const created = await apiFetch<CustomRoleItem>('/roles', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          nameAr: `${preset.nameAr}${suffixAr}`,
          nameEn: `${preset.nameEn}${suffixEn}`,
          description: preset.descriptionAr,
          color: preset.color,
          parentRoleId: targetParentId,
          permissions: preset.permissions,
        }),
      });
      setRoles((prev) => [...prev, created]);
      setEditingId(created.id);
      toast.success(
        isAr
          ? `تمت إضافة "${created.nameAr}" للشجرة — يمكنك تعديل صلاحياته الآن`
          : `Added ${created.nameEn} to the tree`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add role preset');
    }
  }

  async function handleReparentDrop(draggedRoleId: string, newParent: string | null) {
    setDraggingId(null);
    setDragOverTarget(null);

    const dragged = roles.find((r) => r.id === draggedRoleId);
    if (!dragged) return;
    if (dragged.key === 'SCHOOL_ADMIN') {
      toast.error(
        isAr
          ? 'لا يمكن نقل الدور الأساسي لمدير المدرسة'
          : 'Cannot move root School Admin role',
      );
      return;
    }
    if (dragged.id === newParent) return;
    if ((dragged.parentRoleId ?? null) === newParent) return;
    if (newParent && isDescendant(dragged.id, newParent)) {
      toast.error(
        isAr
          ? 'لا يمكن نقل الدور تحت أحد أدواره الفرعية'
          : 'Cannot move a role under its own descendant',
      );
      return;
    }

    try {
      const updated = await apiFetch<CustomRoleItem>(`/roles/${dragged.id}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({ parentRoleId: newParent }),
      });
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(
        isAr
          ? `تم تحديث موقع "${dragged.nameAr}" في الشجرة`
          : `Moved ${dragged.nameEn} in the tree`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to move role');
    }
  }

  function togglePermission(key: string) {
    if (isSystemAdminRole) return;
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key],
    );
  }

  function toggleGroup(group: PermissionGroup) {
    if (isSystemAdminRole) return;
    const keys = group.permissions.map((p) => p.key);
    const allSelected = keys.every((k) => permissions.includes(k));
    if (allSelected) {
      setPermissions((prev) => prev.filter((p) => !keys.includes(p)));
    } else {
      setPermissions((prev) => Array.from(new Set([...prev, ...keys])));
    }
  }

  function copyPermissionsFrom(sourceRoleId: string) {
    if (isSystemAdminRole || !sourceRoleId) return;
    const source = roles.find((r) => r.id === sourceRoleId);
    if (!source) return;
    setPermissions([...source.permissions]);
    toast.success(
      isAr
        ? `تم نسخ الصلاحيات من "${source.nameAr}"`
        : `Copied permissions from ${source.nameEn}`,
    );
  }

  async function handleSave() {
    if (!editingRole) return;
    setSaving(true);
    setError('');
    try {
      const updated = await apiFetch<CustomRoleItem>(`/roles/${editingRole.id}`, {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          nameAr,
          nameEn,
          description: description || undefined,
          color,
          parentRoleId: parentRoleId || null,
          permissions,
        }),
      });
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.success(isAr ? 'تم حفظ تعديلات الدور والصلاحيات' : 'Role saved');
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save role');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const sourcePerms = copyFromId
        ? roles.find((r) => r.id === copyFromId)?.permissions ?? []
        : [];
      const created = await apiFetch<CustomRoleItem>('/roles', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          nameAr: newNameAr,
          nameEn: newNameEn,
          description: newDescription || undefined,
          color: newColor,
          parentRoleId: newParentId || null,
          permissions: sourcePerms,
        }),
      });
      setRoles((prev) => [...prev, created]);
      setShowCreateModal(false);
      setNewNameAr('');
      setNewNameEn('');
      setNewDescription('');
      setNewParentId('');
      setCopyFromId('');
      setEditingId(created.id);
      toast.success(isAr ? 'تم إنشاء الدور في الشجرة' : 'Custom role created');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create role');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!editingRole) return;
    setDeleting(true);
    setError('');
    try {
      await apiFetch(`/roles/${editingRole.id}`, {
        method: 'DELETE',
        schoolId,
      });
      setRoles((prev) => prev.filter((r) => r.id !== editingRole.id));
      setConfirmDeleteOpen(false);
      setEditingId(null);
      toast.success(isAr ? 'تم حذف الدور' : 'Role deleted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete role');
    } finally {
      setDeleting(false);
    }
  }

  function openCreateChild(parentId: string | null) {
    setNewParentId(parentId ?? '');
    setCopyFromId(parentId ?? '');
    setShowCreateModal(true);
  }

  function renderOrgNode(role: CustomRoleItem) {
    const children = childrenMap.get(role.id) ?? [];
    const isDropTarget = dragOverTarget === role.id && draggingId !== role.id;
    const isDragging = draggingId === role.id;
    const isSelected = editingId === role.id;
    const canDrag = role.key !== 'SCHOOL_ADMIN';

    return (
      <div key={role.id} className="flex flex-col items-center">
        {/* Role Card */}
        <div
          draggable={canDrag}
          onDragStart={(e) => {
            if (!canDrag) {
              e.preventDefault();
              return;
            }
            setDraggingId(role.id);
            e.dataTransfer.setData('text/plain', role.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDragOverTarget(null);
          }}
          onDragOver={(e) => {
            if ((!draggingId && !draggingPreset) || draggingId === role.id) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = draggingPreset ? 'copy' : 'move';
            if (dragOverTarget !== role.id) setDragOverTarget(role.id);
          }}
          onDragLeave={(e) => {
            if (
              dragOverTarget === role.id &&
              !e.currentTarget.contains(e.relatedTarget as Node | null)
            ) {
              setDragOverTarget(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const presetKey = e.dataTransfer.getData('application/x-role-preset');
            if (presetKey) {
              const preset =
                ROLE_PALETTE_PRESETS.find((p) => p.presetKey === presetKey) ||
                draggingPreset;
              if (preset) void handleCreateFromPreset(preset, role.id);
              return;
            }
            const dragged = e.dataTransfer.getData('text/plain') || draggingId;
            if (dragged) void handleReparentDrop(dragged, role.id);
          }}
          onClick={() => setEditingId(role.id)}
          className={`relative min-w-[148px] max-w-[172px] rounded-[6px] border bg-academic-surface px-3 py-2 transition-colors cursor-pointer select-none ${
            isDropTarget
              ? 'border-academic-primary ring-2 ring-academic-primary/30 bg-academic-selected'
              : isSelected
                ? 'border-academic-primary bg-academic-selected/50'
                : 'border-academic-border hover:border-academic-primary/50'
          } ${isDragging ? 'opacity-45' : ''}`}
          style={{
            borderTopWidth: '3px',
            borderTopColor: role.color || '#4F46E5',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {canDrag && (
              <GripVertical className="w-3.5 h-3.5 text-academic-muted shrink-0 cursor-grab" />
            )}
            <span className="text-[12px] font-semibold text-academic-text truncate">
              {isAr ? role.nameAr : role.nameEn}
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-academic-muted">
            <span className="inline-flex items-center gap-1">
              <Shield className="w-3 h-3" style={{ color: role.color }} />
              {role.permissions.length}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3" />
              {role.memberCount}
            </span>
          </div>
        </div>

        {/* Tree Connectors & Children */}
        {children.length > 0 && (
          <div className="flex flex-col items-center">
            {/* Vertical line down from parent */}
            <div className="w-px h-5 bg-academic-border" />

            {/* Children row with horizontal connector bar */}
            <div className="flex items-start justify-center gap-3">
              {children.map((child, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === children.length - 1;
                const isOnly = children.length === 1;

                return (
                  <div key={child.id} className="relative flex flex-col items-center pt-5">
                    {/* Horizontal branch line across siblings */}
                    {!isOnly && (
                      <div
                        className="absolute top-0 h-px bg-academic-border"
                        style={{
                          left: isFirst ? '50%' : '-12px',
                          right: isLast ? '50%' : '-12px',
                        }}
                      />
                    )}
                    {/* Vertical stem down to child card */}
                    <div className="absolute top-0 w-px h-5 bg-academic-border" />
                    {renderOrgNode(child)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'شجرة الأدوار والصلاحيات' : 'Roles & Permissions Org Tree'}
        subtitle={
          isAr
            ? 'اسحب أي دور من اليمين أو من داخل الشجرة وأفلته لترتيب الهيكل، واضغط على أي بطاقة لتعديل صلاحياتها'
            : 'Drag and drop roles from the palette or within the tree, and click any card to edit its permissions'
        }
      />

      {error && <ErrorBanner message={error} />}

      {/* Main Workspace Surface (matches CustomFieldsSettingsPanel design system) */}
      <Surface className="p-4 space-y-4">
        <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
          {/* Right Panel: Compact Role Templates Palette */}
          <aside className="rounded-md border border-academic-border bg-academic-bg p-3">
            <h3 className="text-sm font-semibold text-academic-text">
              {isAr ? 'قوالب الأدوار' : 'Role Templates'}
            </h3>
            <p className="mt-1 text-xs text-academic-muted">
              {isAr
                ? 'اسحب الدور إلى الشجرة، أو اضغط عليه لإضافته.'
                : 'Drag a role to the tree, or click to add.'}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              {ROLE_PALETTE_PRESETS.map((preset) => (
                <div
                  key={preset.presetKey}
                  draggable
                  onDragStart={(e) => {
                    setDraggingPreset(preset);
                    e.dataTransfer.setData('application/x-role-preset', preset.presetKey);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onDragEnd={() => {
                    setDraggingPreset(null);
                    setDragOverTarget(null);
                  }}
                  onClick={() => {
                    const matchingRole = roles.find((r) => r.key === preset.presetKey);
                    setNewNameAr(preset.nameAr);
                    setNewNameEn(preset.nameEn);
                    setNewDescription(preset.descriptionAr);
                    setNewColor(preset.color);
                    setNewParentId(rootRoles[0]?.id ?? '');
                    setCopyFromId(matchingRole?.id ?? '');
                    setShowCreateModal(true);
                  }}
                  className="flex min-h-9 items-center gap-2 rounded border border-academic-border bg-academic-surface px-2.5 text-sm cursor-grab active:cursor-grabbing hover:bg-academic-selected transition-colors"
                >
                  <GripVertical className="size-4 text-academic-muted shrink-0" />
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: preset.color }}
                  />
                  <span className="text-academic-text truncate">
                    {isAr ? preset.nameAr : preset.nameEn}
                  </span>
                </div>
              ))}
            </div>
          </aside>

          {/* Left Area: Visual Org Tree Canvas with Pan & Zoom */}
          <div className="min-w-0">
            {roles.length === 0 ? (
              <div className="space-y-3 text-center">
                <EmptyState
                  title={isAr ? 'لا توجد أدوار بعد' : 'No roles yet'}
                  description={
                    isAr
                      ? 'قم بتهيئة الأدوار الافتراضية أو أنشئ أول دور مخصص لمدرستك'
                      : 'Initialize default roles or create your first custom role'
                  }
                />
                <div className="flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleInitializeDefaults()}
                    disabled={initializingDefaults}
                  >
                    {initializingDefaults
                      ? isAr
                        ? 'جاري التهيئة...'
                        : 'Initializing...'
                      : isAr
                        ? 'تهيئة الأدوار الافتراضية'
                        : 'Initialize Default Roles'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-academic-border bg-academic-bg/40 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-academic-border">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-academic-text">
                    <FolderTree className="w-4 h-4 text-academic-primary" />
                    <span>
                      {isAr
                        ? 'الهيكل الشجري (اسحب الخلفية للتحريك • اضغط الدور للتعديل)'
                        : 'Role Tree (Drag background to pan • Click role to edit)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))}
                      title={isAr ? 'تصغير' : 'Zoom out'}
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </Button>
                    <span className="text-[11px] font-mono px-1.5 text-academic-muted">
                      {Math.round(zoom * 100)}%
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))}
                      title={isAr ? 'تكبير' : 'Zoom in'}
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setZoom(1)}
                      title={isAr ? 'إعادة ضبط' : 'Reset zoom'}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </Button>
                    <Badge tone="neutral">
                      {roles.length} {isAr ? 'أدوار' : 'roles'}
                    </Badge>
                  </div>
                </div>

                {/* Scrollable & Pannable Viewport (dir=ltr prevents RTL left-clipping!) */}
                <div
                  dir="ltr"
                  onDragOver={(e) => {
                    if (!draggingId && !draggingPreset) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = draggingPreset ? 'copy' : 'move';
                    if (dragOverTarget !== 'ROOT') setDragOverTarget('ROOT');
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget === e.target && dragOverTarget === 'ROOT') {
                      setDragOverTarget(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (!draggingId && !draggingPreset) return;
                    e.preventDefault();
                    const presetKey = e.dataTransfer.getData('application/x-role-preset');
                    if (presetKey) {
                      const preset =
                        ROLE_PALETTE_PRESETS.find((p) => p.presetKey === presetKey) ||
                        draggingPreset;
                      if (preset) void handleCreateFromPreset(preset, null);
                      return;
                    }
                    const dragged = e.dataTransfer.getData('text/plain') || draggingId;
                    if (dragged) void handleReparentDrop(dragged, null);
                  }}
                  onMouseDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('[draggable="true"], button, input, select')) return;
                    const el = e.currentTarget;
                    setPanState({
                      active: true,
                      startX: e.pageX,
                      startY: e.pageY,
                      scrollLeft: el.scrollLeft,
                      scrollTop: el.scrollTop,
                    });
                  }}
                  onMouseMove={(e) => {
                    if (!panState?.active) return;
                    const el = e.currentTarget;
                    el.scrollLeft = panState.scrollLeft - (e.pageX - panState.startX);
                    el.scrollTop = panState.scrollTop - (e.pageY - panState.startY);
                  }}
                  onMouseUp={() => setPanState(null)}
                  onMouseLeave={() => setPanState(null)}
                  className={`w-full max-h-[600px] overflow-auto rounded-[4px] border p-4 transition-colors ${
                    dragOverTarget === 'ROOT'
                      ? 'border-dashed border-academic-primary bg-academic-selected/40'
                      : 'border-academic-border bg-academic-surface'
                  } ${panState?.active ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
                >
                  <div
                    className="w-max mx-auto flex items-start gap-8 py-3 px-4 origin-top transition-transform"
                    style={{
                      transform: `scale(${zoom})`,
                    }}
                  >
                    {rootRoles.map((r) => renderOrgNode(r))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </Surface>

      {/* Side Drawer for Editing Clicked Role & Permission Tree */}
      <Drawer
        open={Boolean(editingRole)}
        title={
          editingRole
            ? isAr
              ? `تعديل الدور: ${editingRole.nameAr}`
              : `Edit Role: ${editingRole.nameEn}`
            : ''
        }
        subtitle={
          editingRole?.isSystem
            ? isAr
              ? 'دور أساسي للنظام (صلاحيات كاملة)'
              : 'System root role (full access)'
            : isAr
              ? 'عدّل بيانات الدور وحدد صلاحياته من الشجرة'
              : 'Update role details and customize its permissions'
        }
        onClose={() => setEditingId(null)}
        footer={
          editingRole ? (
            <div className="flex items-center justify-between gap-2">
              {!editingRole.isSystem ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                  <span className="text-red-600">
                    {isAr ? 'حذف الدور' : 'Delete'}
                  </span>
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditingId(null)}
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="button" size="sm" disabled={saving} onClick={handleSave}>
                  <Save className="w-4 h-4" />
                  {saving
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : isAr
                      ? 'حفظ التعديلات'
                      : 'Save Changes'}
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {editingRole && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'اسم الدور (عربي)' : 'Role Name (Arabic)'}
                </label>
                <Input
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'اسم الدور (إنجليزي)' : 'Role Name (English)'}
                </label>
                <Input
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'يتبع للدور (في الشجرة)' : 'Parent Role'}
                </label>
                <Select
                  value={parentRoleId}
                  disabled={isSystemAdminRole}
                  onChange={(e) => setParentRoleId(e.target.value)}
                >
                  <option value="">
                    {isAr ? '— دور رئيسي (جذر) —' : '— Root Role —'}
                  </option>
                  {roles
                    .filter((r) => r.id !== editingRole.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {isAr ? r.nameAr : r.nameEn}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'نسخ صلاحيات من دور' : 'Copy Permissions From'}
                </label>
                <div className="flex items-center gap-2">
                  <Select
                    value=""
                    disabled={isSystemAdminRole}
                    onChange={(e) => copyPermissionsFrom(e.target.value)}
                  >
                    <option value="">
                      {isAr ? 'اختر دوراً للنسخ...' : 'Select role...'}
                    </option>
                    {roles
                      .filter((r) => r.id !== editingRole.id)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {isAr ? r.nameAr : r.nameEn}
                        </option>
                      ))}
                  </Select>
                  <Copy className="w-4 h-4 text-academic-muted shrink-0" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'وصف الدور' : 'Description'}
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[12px] text-academic-muted">
                {isAr ? 'لون الشارة:' : 'Badge color:'}
              </span>
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-5 w-5 rounded-full border-2 transition-transform ${
                    color === c ? 'border-academic-text scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            {/* Permission Tree inside Drawer */}
            <div className="space-y-2 pt-3 border-t border-academic-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-academic-text">
                  <Shield className="w-4 h-4 text-primary-600" />
                  {isAr ? 'شجرة الصلاحيات' : 'Permission Tree'}
                </div>
                <span className="text-[12px] text-academic-muted">
                  {permissions.length} {isAr ? 'صلاحية مفعّلة' : 'enabled'}
                </span>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pe-1">
                {PERMISSION_TREE.map((group) => {
                  const groupKeys = group.permissions.map((p) => p.key);
                  const selectedCount = groupKeys.filter((k) =>
                    permissions.includes(k),
                  ).length;
                  const allChecked = selectedCount === groupKeys.length;
                  const partialChecked = selectedCount > 0 && !allChecked;
                  const isExpanded = expandedGroups[group.key] ?? true;

                  return (
                    <div
                      key={group.key}
                      className="rounded-lg border border-academic-border bg-academic-bg/40"
                    >
                      <div className="flex items-center justify-between px-3 py-2">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group)}
                          disabled={isSystemAdminRole}
                          className="flex items-center gap-2 text-[13px] font-semibold text-academic-text"
                        >
                          {allChecked ? (
                            <CheckSquare className="w-4 h-4 text-primary-600" />
                          ) : partialChecked ? (
                            <MinusSquare className="w-4 h-4 text-primary-600" />
                          ) : (
                            <Square className="w-4 h-4 text-academic-muted" />
                          )}
                          <span>{isAr ? group.labelAr : group.labelEn}</span>
                          {group.moduleKey && (
                            <Badge tone="neutral">{group.moduleKey}</Badge>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((prev) => ({
                              ...prev,
                              [group.key]: !isExpanded,
                            }))
                          }
                          className="flex items-center gap-1 text-[11px] text-academic-muted hover:text-academic-text"
                        >
                          <span>
                            {selectedCount}/{groupKeys.length}
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : isAr ? (
                            <ChevronLeft className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-academic-border/60 bg-white px-3 py-2 grid grid-cols-1 gap-1.5">
                          {group.permissions.map((perm) => {
                            const checked = permissions.includes(perm.key);
                            return (
                              <button
                                key={perm.key}
                                type="button"
                                disabled={isSystemAdminRole}
                                onClick={() => togglePermission(perm.key)}
                                className={`flex items-center gap-2 rounded px-2 py-1.5 text-start text-[12px] transition-colors ${
                                  checked
                                    ? 'bg-primary-50/70 text-academic-text font-medium'
                                    : 'text-academic-muted hover:bg-academic-bg'
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                                ) : (
                                  <Square className="w-3.5 h-3.5 text-academic-muted shrink-0" />
                                )}
                                <span>{isAr ? perm.labelAr : perm.labelEn}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}
      </Drawer>

      {/* Create Custom Role Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={isAr ? 'إنشاء دور مخصص جديد' : 'Create Custom Role'}
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم الدور (عربي)' : 'Role Name (Arabic)'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثلاً: أمين الصندوق' : 'e.g. Cashier'}
              value={newNameAr}
              onChange={(e) => setNewNameAr(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم الدور (إنجليزي)' : 'Role Name (English)'}
            </label>
            <Input
              required
              placeholder="e.g. Cashier"
              value={newNameEn}
              onChange={(e) => setNewNameEn(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'يتبع للدور (في الشجرة)' : 'Parent Role'}
            </label>
            <Select
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
            >
              <option value="">
                {isAr ? '— دور رئيسي (جذر) —' : '— Root Role —'}
              </option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {isAr ? r.nameAr : r.nameEn}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'نسخ صلاحيات مبدئية من' : 'Copy initial permissions from'}
            </label>
            <Select
              value={copyFromId}
              onChange={(e) => setCopyFromId(e.target.value)}
            >
              <option value="">
                {isAr ? '— بدء بدون صلاحيات —' : '— Start empty —'}
              </option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {isAr ? r.nameAr : r.nameEn}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'وصف مختصر' : 'Description'}
            </label>
            <Input
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            {COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                className={`h-5 w-5 rounded-full border-2 ${
                  newColor === c ? 'border-academic-text scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-academic-border">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowCreateModal(false)}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" disabled={creating}>
              {creating
                ? isAr
                  ? 'جاري الإنشاء...'
                  : 'Creating...'
                : isAr
                  ? 'إنشاء الدور'
                  : 'Create Role'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={confirmDeleteOpen && Boolean(editingRole)}
        onClose={() => setConfirmDeleteOpen(false)}
        title={isAr ? 'تأكيد حذف الدور' : 'Confirm Role Deletion'}
      >
        <div className="space-y-4">
          <p className="text-[13px] text-academic-text leading-relaxed">
            {isAr
              ? `هل أنت متأكد من حذف الدور "${editingRole?.nameAr ?? ''}"؟ لا يمكن التراجع عن هذا الإجراء.`
              : `Are you sure you want to delete "${editingRole?.nameEn ?? ''}"? This action cannot be undone.`}
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-academic-border">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setConfirmDeleteOpen(false)}
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={deleting}
              onClick={() => void handleDelete()}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting
                ? isAr
                  ? 'جاري الحذف...'
                  : 'Deleting...'
                : isAr
                  ? 'نعم، احذف الدور'
                  : 'Yes, Delete'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
