'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { Archive, ArrowDown, ArrowUp, GripVertical, Lock, MoreHorizontal, Pencil, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Badge, Button, ErrorBanner, Input, Modal, Select, Surface } from '@/components/ui';
import { toast } from '@/components/ui/Toast';
import {
  CustomFieldOption,
  CustomFieldValidationRules,
  normalizeCustomFieldOptions,
} from '@school-saas/shared';
import {
  CustomFieldDefinition,
  CustomFieldEntity,
  CustomFieldPreset,
  CustomFieldSchemaResponse,
  CustomFieldType,
  CustomFieldVisibility,
  DynamicFieldControl,
  getCoreFieldConfig,
  SchoolFieldOverride,
} from './DynamicFieldsForm';

const VIEWS = [
  ['fields', 'محرّر الاستمارة', 'Form builder'],
  ['presets', 'القوالب', 'Presets'],
  ['archive', 'الأرشيف', 'Archive'],
] as const;

const FIELD_TYPES: Record<CustomFieldType, [string, string]> = {
  TEXT: ['نص قصير', 'Short text'], TEXTAREA: ['نص طويل', 'Long text'],
  NUMBER: ['رقم', 'Number'], DATE: ['تاريخ', 'Date'], PHONE: ['جوال', 'Phone'],
  EMAIL: ['بريد إلكتروني', 'Email'], SELECT: ['اختيار واحد', 'Single choice'],
  MULTI_SELECT: ['اختيار متعدد', 'Multiple choices'], BOOLEAN: ['نعم أو لا', 'Yes or no'],
};
const FORM_GRID_COLUMNS = 'repeat(auto-fill, minmax(min(100%, max(15rem, calc((100% - 1rem) / 2))), 1fr))';

function getFieldDropPosition(event: React.DragEvent<HTMLDivElement>, draggedId: string | null) {
  const row = event.currentTarget;
  const rect = row.getBoundingClientRect();
  const inline = rect.width < (row.parentElement?.clientWidth ?? 0) * 0.7;
  const source = inline && draggedId
    ? Array.from(row.parentElement?.children ?? []).find(
        (item): item is HTMLElement => item instanceof HTMLElement && item.dataset.fieldId === draggedId,
      )
    : undefined;
  if (source && source.offsetTop === row.offsetTop) {
    return { inline, after: Boolean(source.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING) };
  }

  const rtl = getComputedStyle(row).direction === 'rtl';
  const after = inline
    ? (event.clientX > rect.left + rect.width / 2) !== rtl
    : event.clientY >= rect.top + rect.height / 2;
  return { inline, after };
}
const PRESET_EN: Record<string, [string, string]> = {
  identity_admission: ['Identity and admission', 'Identity number, nationality, gender and previous school'],
  medical_emergency: ['Health and emergencies', 'Blood group, allergies, chronic conditions and an additional emergency number'],
  services_uniform: ['School services and uniform', 'Uniform size, cafeteria or activity subscriptions'],
};

const CORE_OPTIONAL_STUDENT_FIELDS: {
  fieldKey: string;
  defaultAr: string;
  defaultEn: string;
}[] = [
  { fieldKey: 'birthDate', defaultAr: 'تاريخ الميلاد', defaultEn: 'Date of Birth' },
  { fieldKey: 'district', defaultAr: 'المنطقة / الحي', defaultEn: 'District / Area' },
  { fieldKey: 'address', defaultAr: 'عنوان السكن', defaultEn: 'Address' },
  { fieldKey: 'guardianPhone', defaultAr: 'جوال ولي الأمر / الطوارئ', defaultEn: 'Guardian Phone' },
  { fieldKey: 'studentPhone', defaultAr: 'جوال الطالب', defaultEn: 'Student Phone' },
];

export function CustomFieldsSettingsPanel({
  schoolId,
  locale,
  onSchemaChanged,
  onUnsavedChange,
}: {
  schoolId: string;
  locale: Locale;
  onSchemaChanged?: () => Promise<void> | void;
  onUnsavedChange?: (unsaved: boolean) => void;
}) {
  const isAr = locale === 'ar';
  const entityType: CustomFieldEntity = 'STUDENT';
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('fields');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ type: '', section: '', visibility: '' });
  const [filterDraft, setFilterDraft] = useState<typeof filters | null>(null);
  const filterPanelId = useId();
  const filterButtonId = useId();
  const { type: typeFilter, section: sectionFilter, visibility: visibilityFilter } = filters;
  const [placingType, setPlacingType] = useState<CustomFieldType | null>(null);
  const [draggedType, setDraggedType] = useState<CustomFieldType | null>(null);
  const [insertBeforeId, setInsertBeforeId] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const [layout, setLayout] = useState<CustomFieldDefinition[] | null>(null);
  const [layoutFailed, setLayoutFailed] = useState(false);
  const [newSectionName, setNewSectionName] = useState<string | null>(null);
  const [emptySections, setEmptySections] = useState<string[]>([]);
  const [draggedSection, setDraggedSection] = useState<string | null>(null);
  const [sectionDropTarget, setSectionDropTarget] = useState<string | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [fieldActionsId, setFieldActionsId] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [layoutStatus, setLayoutStatus] = useState('');
  const [builderError, setBuilderError] = useState('');
  const [definitions, setDefinitions] = useState<CustomFieldDefinition[]>([]);
  const [overrides, setOverrides] = useState<SchoolFieldOverride[]>([]);
  const [presets, setPresets] = useState<CustomFieldPreset[]>([]);
  const [pendingPreset, setPendingPreset] = useState<CustomFieldPreset | null>(null);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [presetError, setPresetError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [coreFieldDraft, setCoreFieldDraft] = useState<SchoolFieldOverride | null>(null);
  const [coreFieldError, setCoreFieldError] = useState('');
  const [savingOverrides, setSavingOverrides] = useState(false);

  // Edit modal
  const [editingDef, setEditingDef] = useState<CustomFieldDefinition | null>(null);
  const [editLabelAr, setEditLabelAr] = useState('');
  const [editLabelEn, setEditLabelEn] = useState('');
  const [editPlaceholder, setEditPlaceholder] = useState('');
  const [editHelpText, setEditHelpText] = useState('');
  const [editOptions, setEditOptions] = useState<CustomFieldOption[]>([]);
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [editRules, setEditRules] = useState<CustomFieldValidationRules>({});
  const [editSection, setEditSection] = useState('');
  const [editVisibility, setEditVisibility] = useState<CustomFieldVisibility>('ADMIN_ONLY');
  const [editRequired, setEditRequired] = useState(false);
  const [editShowInTable, setEditShowInTable] = useState(false);
  const [editShowInExport, setEditShowInExport] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [migratingOptions, setMigratingOptions] = useState(false);

  const loadSchema = useCallback(async (targetEntity: CustomFieldEntity = 'STUDENT', silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await apiFetch<CustomFieldSchemaResponse>(
        `/custom-fields?entityType=${targetEntity}&includeInactive=true`,
        { schoolId },
      );
      setDefinitions(res.definitions || []);
      setPresets(res.presets || []);
      const ovMap = new Map((res.overrides || []).map((o) => [o.fieldKey, o]));
      setOverrides(
        CORE_OPTIONAL_STUDENT_FIELDS.map((cf) => {
          const existing = ovMap.get(cf.fieldKey);
          return (
            existing || {
              entityType: targetEntity,
              fieldKey: cf.fieldKey,
              isVisible: true,
              isRequired: false,
              labelAr: cf.defaultAr,
            }
          );
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load custom fields');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    onUnsavedChange?.(dirty || layout !== null);
    return () => onUnsavedChange?.(false);
  }, [dirty, layout, onUnsavedChange]);

  useEffect(() => {
    if (schoolId) {
      void loadSchema();
    }
  }, [schoolId, loadSchema]);

  useEffect(() => {
    if (!dirty && !layout) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty, layout]);

  function closeBuilder() {
    if (savingEdit || migratingOptions) return;
    if (dirty && !window.confirm(isAr ? 'هل تريد تجاهل التعديلات غير المحفوظة؟' : 'Discard unsaved changes?')) return;
    setDirty(false);
    setEditingDef(null);
  }

  async function handleApplyPreset(presetKey: string) {
    if (applyingPreset) return;
    setApplyingPreset(true);
    setPresetError('');
    setError('');
    try {
      const res = await apiFetch<{ createdCount: number }>('/custom-fields/apply-preset', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ entityType, presetKey }),
      });
      toast.success(
        isAr
          ? `تمت إضافة ${res.createdCount} حقول من القالب`
          : `Added ${res.createdCount} fields from preset`,
      );
      setPendingPreset(null);
      await loadSchema(entityType, true);
      await onSchemaChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : (isAr ? 'تعذّر تطبيق القالب' : 'Failed to apply preset');
      setPresetError(message);
    } finally {
      setApplyingPreset(false);
    }
  }

  async function handleToggleActive(def: CustomFieldDefinition) {
    try {
      if (def.isActive) {
        await apiFetch(`/custom-fields/${def.id}`, { method: 'DELETE', schoolId });
      } else {
        await apiFetch(`/custom-fields/${def.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({ isActive: true }),
        });
      }
      await loadSchema(entityType, true);
      await onSchemaChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update field');
    }
  }

  function moveField(id: string, section: string, targetId?: string, after = false) {
    if (savingLayout || id === targetId) return;
    const source = layout ?? activeDefs;
    const field = source.find((item) => item.id === id);
    if (!field) return;

    const next = source.filter((item) => item.id !== id);
    const target = targetId ? next.findIndex((item) => item.id === targetId) : next.map((item) => item.section).lastIndexOf(section);
    next.splice(target === -1 ? next.length : target + (after || !targetId ? 1 : 0), 0, { ...field, section });
    if (next.every((item, index) => item.id === source[index].id && item.section === source[index].section)) return;
    const isBackToOriginal = next.every(
      (item, index) => item.id === activeDefs[index]?.id && item.section === activeDefs[index]?.section,
    );
    if (isBackToOriginal) {
      setLayout(null);
      setLayoutFailed(false);
      return;
    }
    setLayout(next);
    setLayoutFailed(false);
    setLayoutStatus(isAr ? `تم نقل ${field.labelAr} إلى ${section}` : `Moved ${field.labelEn || field.labelAr} to ${section}`);
    void saveLayout(next);
  }

  function moveSection(name: string, target: string) {
    if (savingLayout || name === target) return;
    const groups = orderedSections.filter(([, fields]) => fields.length > 0);
    const from = groups.findIndex(([section]) => section === name);
    const to = groups.findIndex(([section]) => section === target);
    if (from < 0 || to < 0) return;
    const [group] = groups.splice(from, 1);
    groups.splice(to, 0, group);
    const next = groups.flatMap(([, fields]) => fields);
    setLayout(next);
    setLayoutFailed(false);
    setLayoutStatus(isAr ? `تم تغيير موضع قسم ${name}` : `Moved section ${name}`);
    void saveLayout(next);
  }

  async function saveLayout(targetLayout: CustomFieldDefinition[] | null = layout) {
    if (!targetLayout || savingLayout) return;
    setSavingLayout(true);
    setError('');
    setLayoutFailed(false);
    try {
      await apiFetch('/custom-fields/reorder', {
        method: 'PATCH',
        schoolId,
        body: JSON.stringify({
          entityType,
          orderedIds: targetLayout.map((field) => field.id),
          sections: targetLayout.map((field) => field.section),
        }),
      });
      const orderMap = new Map(targetLayout.map((field, index) => [field.id, { sortOrder: index, section: field.section }]));
      setDefinitions((prev) =>
        prev
          .map((def) => {
            const next = orderMap.get(def.id);
            return next ? { ...def, sortOrder: next.sortOrder, section: next.section } : def;
          })
          .sort((a, b) => a.sortOrder - b.sortOrder),
      );
      setEmptySections((sections) => sections.filter((name) => !targetLayout.some((field) => field.section === name)));
      setLayout(null);
      setLayoutFailed(false);
      setLayoutStatus(isAr ? 'تم حفظ ترتيب الحقول' : 'Field layout saved');
      toast.success(isAr ? 'تم حفظ الترتيب' : 'Layout saved');
      await onSchemaChanged?.();
    } catch (err) {
      setLayoutFailed(true);
      setError(err instanceof Error ? err.message : (isAr ? 'تعذّر حفظ ترتيب الحقول' : 'Could not save field layout'));
    } finally {
      setSavingLayout(false);
    }
  }

  function closeCoreField() {
    setCoreFieldDraft(null);
    setDirty(false);
  }

  async function handleSaveCoreField(field: SchoolFieldOverride) {
    if (savingOverrides) return;
    setCoreFieldError('');
    setSavingOverrides(true);
    try {
      await apiFetch('/custom-fields/overrides', {
        method: 'PUT',
        schoolId,
        body: JSON.stringify({
          entityType,
          overrides: [{
            fieldKey: field.fieldKey,
            isVisible: field.isVisible,
            isRequired: field.isVisible && field.isRequired,
            labelAr: field.labelAr || null,
          }],
        }),
      });
      closeCoreField();
      toast.success(isAr ? 'تم حفظ إعدادات الحقل' : 'Field settings saved');
      await loadSchema(entityType, true);
      await onSchemaChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : (isAr ? 'تعذّر حفظ إعدادات الحقل' : 'Could not save field settings');
      setCoreFieldError(message);
    } finally {
      setSavingOverrides(false);
    }
  }

  function startField(type: CustomFieldType, section: string, beforeId?: string) {
    if (layout || loading) return;
    openEditModal({
      id: '', schoolId, entityType, key: '', labelAr: '', fieldType: type,
      isRequired: false, showInTable: false, showInExport: false, visibility: 'ADMIN_ONLY',
      section, sortOrder: definitions.length, isActive: true,
    }, beforeId);
    setPlacingType(null);
  }

  function openEditModal(def: CustomFieldDefinition, beforeId?: string) {
    setInsertBeforeId(beforeId);
    setDirty(false);
    setBuilderError('');
    setEditingDef(def);
    setEditLabelAr(def.labelAr);
    setEditLabelEn(def.labelEn || '');
    setEditPlaceholder(def.placeholder || '');
    setEditHelpText(def.helpText || '');
    setEditOptions(normalizeCustomFieldOptions(def.optionsJson));
    setNewOptionLabel('');
    setEditRules(def.validationRules || {});
    setEditSection(def.section);
    setEditVisibility(def.visibility);
    setEditRequired(def.isRequired);
    setEditShowInTable(def.showInTable);
    setEditShowInExport(def.showInExport);
  }

  async function handleMigrateLegacyOptions() {
    setMigratingOptions(true);
    setError('');
    try {
      const res = await apiFetch<{
        migratedDefinitions: number;
        migratedStudents: number;
        concurrentDefinitions: number;
        concurrentStudents: number;
        ambiguousValues: unknown[];
        orphanedValues: unknown[];
        invalidValues: unknown[];
      }>('/custom-fields/migrate-options', {
        method: 'POST',
        schoolId,
      });
      toast.success(
        isAr
          ? `تمت الترقية: ${res.migratedDefinitions} حقل و ${res.migratedStudents} طالب`
          : `Migrated ${res.migratedDefinitions} definitions & ${res.migratedStudents} students`,
      );
      const { ambiguousValues, orphanedValues, invalidValues } = res;
      const conflicts = res.concurrentDefinitions + res.concurrentStudents;
      if (ambiguousValues.length || orphanedValues.length || invalidValues.length || conflicts) {
        toast.info(isAr
          ? `قيم ملتبسة: ${ambiguousValues.length}، بلا خيار: ${orphanedValues.length}، غير صالحة: ${invalidValues.length}، تعديلات متزامنة: ${conflicts}`
          : `Ambiguous: ${ambiguousValues.length}, unmatched: ${orphanedValues.length}, invalid: ${invalidValues.length}, concurrent changes: ${conflicts}`);
      }
      await loadSchema(entityType);
      await onSchemaChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed');
    } finally {
      setMigratingOptions(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDef) return;
    setSavingEdit(true);
    setBuilderError('');
    try {
      const isChoice =
        editingDef.fieldType === 'SELECT' || editingDef.fieldType === 'MULTI_SELECT';
      const options = isChoice
        ? editOptions.map((o, idx) => ({ ...o, sortOrder: idx }))
        : undefined;

      const creatingField = !editingDef.id;
      await apiFetch(creatingField ? '/custom-fields' : `/custom-fields/${editingDef.id}`, {
        method: creatingField ? 'POST' : 'PATCH',
        schoolId,
        body: JSON.stringify({
          labelAr: editLabelAr.trim(),
          ...(creatingField ? {
            entityType, fieldType: editingDef.fieldType,
            ...(editSection.trim() === editingDef.section && insertBeforeId ? { insertBeforeId } : {}),
          } : {}),
          labelEn: editLabelEn.trim() || null,
          placeholder: editPlaceholder.trim() || null,
          helpText: editHelpText.trim() || null,
          ...(options ? { options } : {}),
          validationRules: editRules,
          section: editSection.trim() || 'بيانات إضافية',
          visibility: editVisibility,
          isRequired: editRequired,
          showInTable: editShowInTable,
          showInExport: editShowInExport,
        }),
      });
      toast.success(isAr ? 'تم حفظ الحقل' : 'Field saved');
      setEmptySections((sections) => sections.filter((name) => name !== editSection.trim()));
      setDirty(false);
      setEditingDef(null);
      await loadSchema(entityType, true);
      await onSchemaChanged?.();
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : 'Failed to save field');
    } finally {
      setSavingEdit(false);
    }
  }

  const activeDefs = definitions.filter((d) => d.isActive);
  const visibilityLabels = {
    ADMIN_ONLY: isAr ? 'الإدارة فقط' : 'Administration only',
    STAFF: isAr ? 'طاقم المدرسة' : 'School staff',
    PARENT_AND_STUDENT: isAr ? 'الطاقم والأسرة' : 'Staff and family',
  };
  const activeFilters = ([
    { key: 'type', name: isAr ? 'النوع' : 'Type', value: FIELD_TYPES[typeFilter as CustomFieldType]?.[isAr ? 0 : 1] },
    { key: 'section', name: isAr ? 'القسم' : 'Section', value: sectionFilter },
    { key: 'visibility', name: isAr ? 'الصلاحية' : 'Visibility', value: visibilityLabels[visibilityFilter as CustomFieldVisibility] },
  ] as const).filter(({ value }) => Boolean(value));
  const hasActiveFilters = activeFilters.length > 0;
  const layoutSections = new Map<string, CustomFieldDefinition[]>();
  for (const field of layout ?? activeDefs) {
    const group = layoutSections.get(field.section) ?? [];
    group.push(field);
    layoutSections.set(field.section, group);
  }
  for (const name of emptySections) {
    if (!layoutSections.has(name)) layoutSections.set(name, []);
  }
  if (!layoutSections.size) layoutSections.set('بيانات إضافية', []);
  const orderedSections = [...layoutSections];
  const populatedSections = orderedSections.filter(([, fields]) => fields.length > 0).map(([name]) => name);
  const archivedDefs = definitions.filter((d) => !d.isActive);
  const sections = Array.from(new Set(definitions.map((field) => field.section))).sort();
  const matches = (field: CustomFieldDefinition) =>
    [field.labelAr, field.labelEn, field.key].some((value) =>
      value?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    ) && (!typeFilter || field.fieldType === typeFilter)
      && (!sectionFilter || field.section === sectionFilter)
      && (!visibilityFilter || field.visibility === visibilityFilter);

  return (
    <Surface className="p-4 space-y-4">
      <header className="border-b border-academic-border pb-4">
        <h3 className="text-base font-semibold">{isAr ? 'تخصيص بيانات الطلاب' : 'Student customization'}</h3>
        <p className="mt-1 text-xs text-academic-muted">{isAr ? 'إدارة استمارة التسجيل والحقول التي تظهر في دليل الطلاب.' : 'Manage enrollment fields and what appears in the student directory.'}</p>
      </header>
      <nav aria-label={isAr ? 'أقسام تخصيص الطلاب' : 'Customization sections'} className="flex flex-wrap gap-1 border-b border-academic-border">
        {VIEWS.map(([key, ar, en]) => (
          <button key={key} type="button" aria-current={view === key ? 'page' : undefined}
            onClick={() => {
              if (savingLayout) return;
              if (layout && key !== view) {
                if (!window.confirm(isAr ? 'هل تريد تجاهل ترتيب الحقول غير المحفوظ؟' : 'Discard the unsaved field layout?')) return;
                setLayout(null);
                setLayoutStatus('');
              }
              if (key !== view) {
                setFilterDraft(null);
                setPlacingType(null);
              }
              setView(key);
            }}
            className={'px-3 py-2 text-sm border-b-2 focus-visible:outline focus-visible:outline-academic-primary ' + (view === key ? 'border-academic-primary text-academic-primary font-semibold' : 'border-transparent text-academic-muted')}>
            {isAr ? ar : en}
          </button>
        ))}
      </nav>
      <ErrorBanner message={error} />
      {view === 'fields' && (
        <h4 className="text-sm font-semibold">{isAr ? 'استمارة الطالب' : 'Student form'}</h4>
      )}
      {view === 'archive' && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-auto sm:min-w-0 sm:flex-1">
            <Input type="search" aria-label={isAr ? 'البحث عن حقل' : 'Search fields'} placeholder={isAr ? 'البحث عن حقل' : 'Search fields'} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="relative">
            <Button type="button" variant="secondary" aria-expanded={filterDraft !== null} aria-controls={filterPanelId}
              id={filterButtonId} onClick={() => setFilterDraft(filterDraft ? null : filters)}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {isAr ? 'الفلاتر' : 'Filters'}
            </Button>
            <div id={filterPanelId} hidden={!filterDraft}
              className="absolute start-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-4rem)] sm:start-auto sm:end-0">
              {filterDraft && (
                <form aria-label={isAr ? 'فلترة الحقول' : 'Filter fields'}
                  className="grid gap-3 rounded-md border border-academic-border bg-academic-surface p-3 shadow-lg"
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && !event.defaultPrevented) {
                      event.preventDefault();
                      setFilterDraft(null);
                      document.getElementById(filterButtonId)?.focus();
                    }
                  }}
                  onSubmit={(event) => {
                    event.preventDefault();
                    setFilters(filterDraft);
                    setFilterDraft(null);
                    document.getElementById(filterButtonId)?.focus();
                  }}>
                  <label className="block space-y-1 text-sm">
                    <span>{isAr ? 'نوع الحقل' : 'Field type'}</span>
                    <Select value={filterDraft.type} onChange={(event) => setFilterDraft({ ...filterDraft, type: event.target.value })}>
                      <option value="">{isAr ? 'كل الأنواع' : 'All field types'}</option>
                      {Object.entries(FIELD_TYPES).map(([type, labels]) => <option key={type} value={type}>{labels[isAr ? 0 : 1]}</option>)}
                    </Select>
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span>{isAr ? 'القسم' : 'Section'}</span>
                    <Select value={filterDraft.section} onChange={(event) => setFilterDraft({ ...filterDraft, section: event.target.value })}>
                      <option value="">{isAr ? 'كل الأقسام' : 'All sections'}</option>
                      {sections.map((name) => <option key={name}>{name}</option>)}
                    </Select>
                  </label>
                  <label className="block space-y-1 text-sm">
                    <span>{isAr ? 'من يمكنه الاطلاع' : 'Visibility'}</span>
                    <Select value={filterDraft.visibility} onChange={(event) => setFilterDraft({ ...filterDraft, visibility: event.target.value })}>
                      <option value="">{isAr ? 'كل الصلاحيات' : 'All visibility levels'}</option>
                      {Object.entries(visibilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </Select>
                  </label>
                  <div className="flex flex-wrap justify-end gap-2 border-t border-academic-border pt-3">
                    <Button type="submit">{isAr ? 'تطبيق الفلاتر' : 'Apply filters'}</Button>
                  </div>
                </form>
              )}
            </div>
          </div>
          {hasActiveFilters && (
            <div className="flex w-full flex-wrap items-center gap-2 rounded border border-academic-border bg-academic-bg px-2 py-1.5">
              {activeFilters.map(({ key, name, value }) => (
                <button key={key} type="button"
                  aria-label={isAr ? `إزالة فلتر ${name}، ${value}` : `Remove ${name} filter, ${value}`}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded border border-academic-border bg-academic-surface px-2 text-xs hover:bg-academic-selected focus-visible:outline focus-visible:outline-academic-primary"
                  onClick={() => {
                    setFilters({ ...filters, [key]: '' });
                    setFilterDraft(null);
                    document.getElementById(filterButtonId)?.focus();
                  }}>
                  <span>{name} · <bdi>{value}</bdi></span>
                  <X className="size-3.5 shrink-0" aria-hidden="true" />
                </button>
              ))}
              <Button type="button" size="sm" variant="ghost" onClick={() => {
                setFilters({ type: '', section: '', visibility: '' });
                setFilterDraft(null);
                document.getElementById(filterButtonId)?.focus();
              }}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>
            </div>
          )}
        </div>
      )}

      {/* 1. One-click Presets */}
      {view === "presets" && (
        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-academic-text">
            {isAr ? 'قوالب جاهزة بضغطة زر' : 'Quick Field Presets'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {presets.map((p) => (
              <div
                key={p.presetKey}
                className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-academic-text">
                      {isAr ? p.titleAr : PRESET_EN[p.presetKey]?.[0] ?? p.titleAr}
                    </span>
                    <Badge tone="neutral">{p.fieldCount}</Badge>
                  </div>
                  <p className="text-[11px] text-academic-muted mt-1">{isAr ? p.descriptionAr : PRESET_EN[p.presetKey]?.[1] ?? p.descriptionAr}</p>
                  {p.fields && (
                    <ul className="mt-3 space-y-2 text-xs">
                      {p.fields.map((field) => (
                        <li key={field.key} className="border-t border-academic-border pt-1.5">
                          <strong>{isAr ? field.labelAr : field.labelEn || field.labelAr}</strong>
                          <p className="text-academic-muted">
                            {FIELD_TYPES[field.fieldType][isAr ? 0 : 1]} · {field.isRequired ? (isAr ? 'إلزامي' : 'Required') : (isAr ? 'اختياري' : 'Optional')}
                            {' · '}{field.visibility === 'ADMIN_ONLY' ? (isAr ? 'الإدارة فقط' : 'Administration only') : field.visibility === 'STAFF' ? (isAr ? 'الطاقم' : 'Staff') : (isAr ? 'الطاقم والأسرة' : 'Staff and family')}
                            {' · '}{field.showInExport ? (isAr ? 'قابل للتصدير' : 'Export eligible') : (isAr ? 'مستبعد من التصدير' : 'Excluded from export')}
                            {definitions.some((definition) => definition.key === field.key) && (isAr ? ' · موجود مسبقاً' : ' · Already exists')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={applyingPreset}
                  onClick={() => {
                    setPresetError('');
                    setPendingPreset(p);
                  }}
                >
                  {isAr ? '+ إضافة القالب' : '+ Apply Preset'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={pendingPreset !== null}
        title={isAr ? 'إضافة حقول القالب' : 'Add preset fields'}
        closeLabel={isAr ? 'إغلاق' : 'Close'}
        manageFocus
        onClose={() => { if (!applyingPreset) setPendingPreset(null); }}
      >
        {pendingPreset && (
          <div className="space-y-4">
            <div className="space-y-1">
              <p dir="auto" className="text-start text-sm font-semibold">
                {isAr ? pendingPreset.titleAr : PRESET_EN[pendingPreset.presetKey]?.[0] ?? pendingPreset.titleAr}
              </p>
              <p className="text-sm text-academic-muted">
                {isAr ? 'سيُضيف النظام الحقول الجديدة من القالب ويحتفظ بالحقول الحالية.' : 'New fields from this preset will be added alongside your existing fields.'}
              </p>
            </div>
            <ErrorBanner message={presetError} />
            <div className="flex flex-wrap justify-end gap-2 border-t border-academic-border pt-3">
              <Button type="button" variant="secondary" disabled={applyingPreset} onClick={() => setPendingPreset(null)}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="button" disabled={applyingPreset} onClick={() => void handleApplyPreset(pendingPreset.presetKey)}>
                {applyingPreset ? (isAr ? 'جارٍ الإضافة…' : 'Adding…') : (isAr ? 'إضافة الحقول' : 'Add fields')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {view === 'fields' && <div className="space-y-3 [overflow-anchor:none]">
        <p className="sr-only" role="status">{layoutStatus}</p>
        {layout && layoutFailed && (
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border border-academic-border bg-academic-bg p-2">
            <span className="text-sm">{isAr ? 'ترتيب غير محفوظ' : 'Unsaved layout'}</span>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" size="sm" disabled={savingLayout} onClick={() => { setLayout(null); setLayoutFailed(false); setLayoutStatus(''); }}>
                {isAr ? 'تجاهل' : 'Discard'}
              </Button>
              <Button type="button" size="sm" disabled={savingLayout} onClick={() => void saveLayout()}>
                {savingLayout ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ الترتيب' : 'Save layout')}
              </Button>
            </div>
          </div>
        )}
        {loading ? (
          <p className="text-[12px] text-academic-muted py-2">
            {isAr ? 'جاري التحميل...' : 'Loading...'}
          </p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
            <div className="space-y-2 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <aside aria-label={isAr ? 'أنواع الحقول' : 'Field types'} className="rounded-md border border-academic-border bg-academic-bg p-3">
                <h4 className="text-sm font-semibold">{isAr ? 'أنواع الحقول' : 'Field types'}</h4>
                <p className="mb-3 mt-1 text-xs text-academic-muted">
                  {isAr ? 'اسحب نوع الحقل إلى الاستمارة، أو اختره ثم حدّد القسم.' : 'Drag a field type onto the form, or select it and choose a section.'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                  {(Object.keys(FIELD_TYPES) as CustomFieldType[]).map((type) => (
                    <button key={type} type="button" aria-pressed={placingType === type}
                      draggable
                      onClick={() => setPlacingType(placingType === type ? null : type)}
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', type);
                        event.dataTransfer.effectAllowed = 'copy';
                        setDraggedType(type);
                      }}
                      onDragEnd={() => { setDraggedType(null); setDropTarget(null); }}
                      className="flex min-h-9 items-center gap-2 rounded border border-academic-border bg-academic-surface px-2 text-start text-sm enabled:cursor-grab enabled:hover:bg-academic-selected aria-pressed:border-academic-primary aria-pressed:bg-academic-selected disabled:opacity-50">
                      <GripVertical className="size-4 shrink-0 text-academic-muted" aria-hidden="true" />
                      {FIELD_TYPES[type][isAr ? 0 : 1]}
                    </button>
                  ))}
                </div>
              </aside>
              <div className="space-y-1">
                <p className="text-[12px] font-semibold text-academic-text">
                  {isAr
                    ? `الحقول المخصصة النشطة (${activeDefs.length})`
                    : `Active Custom Fields (${activeDefs.length})`}
                </p>
                <p className="text-xs text-academic-muted">
                  {isAr ? 'اسحب الحقل لترتيبه أو نقله بين الأقسام.' : 'Drag fields to reorder or move them between sections.'}
                </p>
              </div>
            </div>
            <div className="min-w-0 space-y-3">
              <section className="rounded-md border border-academic-border bg-academic-surface">
                <h4 className="border-b border-academic-border bg-academic-bg px-3 py-2 text-sm font-semibold">
                  {isAr ? 'بيانات التسجيل الأساسية' : 'Core enrollment fields'}
                </h4>
                <div className="grid gap-x-4 gap-y-3 p-3"
                  style={{ gridTemplateColumns: FORM_GRID_COLUMNS }}>
                  <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(2rem,auto)_auto] items-start gap-x-2 gap-y-1.5 text-sm">
                    <Lock className="m-1 size-4 text-academic-muted" aria-hidden="true" />
                    <div className="flex flex-wrap items-baseline gap-x-2 py-0.5">
                      <span className="font-semibold">{isAr ? 'الاسم الكامل *' : 'Full name *'}</span>
                      <span className="text-xs text-academic-muted">{isAr ? 'حقل محمي' : 'Protected field'}</span>
                    </div>
                    <div inert className="col-span-full row-start-2 min-w-0"><Input /></div>
                  </div>
                  {CORE_OPTIONAL_STUDENT_FIELDS.map((field) => {
                    const cfg = getCoreFieldConfig(overrides, field.fieldKey, field.defaultAr, field.defaultEn, isAr);
                    const inputType = field.fieldKey === 'birthDate' ? 'date' : field.fieldKey.endsWith('Phone') ? 'tel' : 'text';
                    const type = inputType === 'date' ? 'DATE' : inputType === 'tel' ? 'PHONE' : 'TEXT';
                    const edit = () => {
                      setCoreFieldError('');
                      setCoreFieldDraft(overrides.find((item) => item.fieldKey === field.fieldKey) ?? {
                        entityType, fieldKey: field.fieldKey, isVisible: cfg.isVisible, isRequired: cfg.isRequired,
                      });
                    };
                    return (
                      <div key={field.fieldKey} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(2rem,auto)_auto] items-start gap-x-2 gap-y-1.5 text-sm">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 py-0.5">
                          <button type="button" onClick={edit} className="break-words text-start font-semibold hover:underline">
                            <bdi>{cfg.label}</bdi>{cfg.isRequired && ' *'}
                          </button>
                          <span className="text-xs text-academic-muted">{FIELD_TYPES[type][isAr ? 0 : 1]}</span>
                          {!cfg.isVisible && <span className="text-xs text-academic-muted">{isAr ? 'مخفي' : 'Hidden'}</span>}
                        </div>
                        <button type="button" onClick={edit}
                          aria-label={isAr ? `تعديل ${cfg.label}` : `Edit ${cfg.label}`}
                          className="grid size-8 place-items-center rounded text-academic-muted hover:bg-academic-selected focus-visible:outline focus-visible:outline-academic-primary">
                          <Pencil className="size-4" aria-hidden="true" />
                        </button>
                        {cfg.isVisible && <div inert className="col-span-full row-start-2 min-w-0"><Input type={inputType} /></div>}
                      </div>
                    );
                  })}
                </div>
              </section>
              {orderedSections.map(([section, fields]) => {
                const index = populatedSections.indexOf(section);
                const movable = index >= 0 && populatedSections.length > 1;
                return (
                  <section key={section} className={`relative rounded-md border border-academic-border ${
                    draggedSection === section ? 'opacity-50' : sectionDropTarget === section ? 'ring-2 ring-academic-primary' : ''
                  }`}
                    onDragOver={(event) => {
                      if (!draggedSection) return;
                      if (!movable || draggedSection === section) {
                        setSectionDropTarget(null);
                        return;
                      }
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setSectionDropTarget(section);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSectionDropTarget(null);
                    }}
                    onDrop={(event) => {
                      if (!draggedSection) return;
                      event.preventDefault();
                      moveSection(draggedSection, section);
                      setDraggedSection(null);
                      setSectionDropTarget(null);
                    }}>
                    <div className="flex items-center justify-between gap-2 border-b border-academic-border bg-academic-bg px-3 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {movable && (
                          <span draggable aria-hidden="true" title={isAr ? 'اسحب القسم' : 'Drag section'}
                            className="cursor-grab p-1 text-academic-muted active:cursor-grabbing"
                            onDragStart={(event) => {
                              event.dataTransfer.setData('text/plain', section);
                              event.dataTransfer.effectAllowed = 'move';
                              setDraggedSection(section);
                            }}
                            onDragEnd={() => { setDraggedSection(null); setSectionDropTarget(null); }}>
                            <GripVertical className="size-4" />
                          </span>
                        )}
                        <h4 className="min-w-0 break-words text-sm font-semibold"><bdi>{section}</bdi></h4>
                      </div>
                      {movable && (
                        <div className="flex shrink-0 gap-1">
                          <Button type="button" size="sm" variant="ghost" disabled={index === 0}
                            aria-label={isAr ? `رفع قسم ${section}` : `Move section ${section} up`}
                            onClick={() => moveSection(section, populatedSections[index - 1])}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                          <Button type="button" size="sm" variant="ghost" disabled={index === populatedSections.length - 1}
                            aria-label={isAr ? `خفض قسم ${section}` : `Move section ${section} down`}
                            onClick={() => moveSection(section, populatedSections[index + 1])}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                        </div>
                      )}
                      {fields.length === 0 && emptySections.includes(section) && (
                        <button type="button" onClick={() => setEmptySections((names) => names.filter((name) => name !== section))}
                          aria-label={isAr ? `إزالة القسم الفارغ ${section}` : `Remove empty section ${section}`}
                          className="grid size-8 shrink-0 place-items-center rounded text-academic-muted hover:bg-academic-selected focus-visible:outline focus-visible:outline-academic-primary">
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-x-4 gap-y-3 p-3" style={{ gridTemplateColumns: FORM_GRID_COLUMNS }}>
                      {fields.map((def, idx) => (
                        <div
                          key={def.id}
                          data-field-id={def.id}
                          onDragOver={(event) => {
                            if (dragged === def.id) {
                              setDropTarget(null);
                              return;
                            }
                            if (!dragged && !draggedType) return;
                            event.preventDefault();
                            event.dataTransfer.dropEffect = draggedType ? 'copy' : 'move';
                            const { inline, after } = getFieldDropPosition(event, dragged);
                            setDropTarget(`${def.id}:${inline ? 'inline' : 'block'}:${after ? 'after' : 'before'}`);
                          }}
                          onDrop={(event) => {
                            if (draggedSection) return;
                            event.preventDefault();
                            const { after } = getFieldDropPosition(event, dragged);
                            if (draggedType) startField(draggedType, section, after ? fields[idx + 1]?.id : def.id);
                            else if (dragged) moveField(dragged, section, def.id, after);
                            setDraggedType(null);
                            setDragged(null);
                            setDropTarget(null);
                          }}
                          className={`relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[minmax(2rem,auto)_auto] items-start gap-x-2 gap-y-1.5 text-sm ${def.fieldType === 'TEXTAREA' || def.fieldType === 'MULTI_SELECT' ? 'col-span-full' : ''} ${dragged === def.id ? 'opacity-50' : ''}`}
                        >
                          {(dragged || draggedType) && dropTarget?.startsWith(`${def.id}:`) && (
                            <span aria-hidden="true" className={`pointer-events-none absolute bg-academic-primary ${
                              dropTarget.includes(':inline:')
                                ? `inset-y-0 w-0.5 ${dropTarget.endsWith(':after') ? '-end-2' : '-start-2'}`
                                : `inset-x-0 h-0.5 ${dropTarget.endsWith(':after') ? '-bottom-1.5' : '-top-1.5'}`
                            }`} />
                          )}
                          <span
                            aria-hidden="true"
                            draggable
                            title={isAr ? 'اسحب الحقل' : 'Drag field'}
                            className="mt-0.5 cursor-grab p-1 text-academic-muted active:cursor-grabbing"
                            onDragStart={(event) => {
                              event.dataTransfer.setData('text/plain', def.id);
                              event.dataTransfer.effectAllowed = 'move';
                              setFieldActionsId(null);
                              setDragged(def.id);
                            }}
                            onDragEnd={() => { setDragged(null); setDropTarget(null); }}
                          ><GripVertical className="size-4" /></span>
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 py-0.5">
                            <button type="button" onClick={() => openEditModal(def)}
                              className="break-words text-start font-semibold text-academic-text hover:underline">
                              <bdi>{isAr ? def.labelAr : def.labelEn || def.labelAr}</bdi>
                              {def.isRequired && <span className="ms-1 text-academic-primary" aria-label={isAr ? 'إلزامي' : 'Required'}>*</span>}
                            </button>
                            <span className="text-xs text-academic-muted">{FIELD_TYPES[def.fieldType][isAr ? 0 : 1]}</span>
                          </div>
                          <div className="relative"
                            onBlur={(event) => {
                              if (!event.currentTarget.contains(event.relatedTarget)) setFieldActionsId(null);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape' && fieldActionsId === def.id) {
                                event.preventDefault();
                                event.currentTarget.querySelector('button')?.focus();
                                setFieldActionsId(null);
                              }
                            }}>
                            <button type="button"
                              aria-label={isAr ? `إجراءات ${def.labelAr}` : `Actions for ${def.labelEn || def.labelAr}`}
                              aria-expanded={fieldActionsId === def.id}
                              onClick={() => setFieldActionsId(fieldActionsId === def.id ? null : def.id)}
                              className="grid size-8 place-items-center rounded text-academic-muted hover:bg-academic-selected focus-visible:outline focus-visible:outline-academic-primary">
                              <MoreHorizontal className="size-4" aria-hidden="true" />
                            </button>
                            {fieldActionsId === def.id && (
                              <div className="absolute end-0 top-full z-20 mt-1 w-44 rounded-md border border-academic-border bg-academic-surface p-1 shadow-lg">
                                {[
                                  { label: isAr ? 'تعديل الحقل' : 'Edit field', icon: Pencil, disabled: false, run: () => openEditModal(def) },
                                  { label: isAr ? 'تحريك لأعلى' : 'Move up', icon: ArrowUp, disabled: idx === 0, run: () => moveField(def.id, section, fields[idx - 1].id) },
                                  { label: isAr ? 'تحريك لأسفل' : 'Move down', icon: ArrowDown, disabled: idx === fields.length - 1, run: () => moveField(def.id, section, fields[idx + 1].id, true) },
                                  { label: isAr ? 'أرشفة الحقل' : 'Archive field', icon: Archive, disabled: false, run: () => void handleToggleActive(def), danger: true },
                                ].map(({ label, icon: Icon, disabled, run, danger }) => (
                                  <button key={label} type="button" disabled={disabled}
                                    onClick={(event) => {
                                      event.currentTarget.parentElement?.parentElement?.querySelector('button')?.focus({ preventScroll: true });
                                      setFieldActionsId(null);
                                      run();
                                    }}
                                    className={`flex min-h-8 w-full items-center gap-2 rounded px-2 text-start text-xs enabled:hover:bg-academic-bg disabled:opacity-40 ${danger ? 'text-red-600' : ''}`}>
                                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                                    {label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <div inert className="col-span-full row-start-2 min-w-0">
                            <DynamicFieldControl definition={def} locale={locale} value={undefined} onChange={() => {}} showLabel={false} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <button type="button"
                      onClick={() => startField(placingType ?? 'TEXT', section)}
                      onDragOver={(event) => {
                        if (!dragged && !draggedType) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = draggedType ? 'copy' : 'move';
                        setDropTarget(section);
                      }}
                      onDragLeave={() => setDropTarget(null)}
                      onDrop={(event) => {
                        if (draggedSection) return;
                        event.preventDefault();
                        if (draggedType) startField(draggedType, section);
                        else if (dragged) moveField(dragged, section);
                        setDraggedType(null);
                        setDragged(null);
                        setDropTarget(null);
                      }}
                      className={`m-2 flex min-h-9 w-[calc(100%-1rem)] items-center justify-center gap-1 rounded border border-dashed px-2 text-sm text-academic-primary disabled:opacity-50 ${dropTarget === section ? 'border-academic-primary bg-academic-selected' : 'border-academic-border hover:bg-academic-bg'}`}>
                      <Plus className="size-4" aria-hidden="true" />
                      {placingType ? (isAr ? 'إضافة هنا' : 'Add here') : (isAr ? 'إضافة حقل هنا' : 'Add field here')}
                    </button>
                  </section>
                );
              })}
              {newSectionName === null ? (
                <button type="button" onClick={() => setNewSectionName('')}
                  className="flex min-h-9 w-full items-center justify-center gap-1 rounded border border-dashed border-academic-border px-2 text-sm text-academic-primary hover:bg-academic-bg focus-visible:outline focus-visible:outline-academic-primary">
                  <Plus className="size-4" aria-hidden="true" />
                  {isAr ? 'إضافة قسم' : 'Add section'}
                </button>
              ) : (
                <form className="space-y-2 rounded-md border border-academic-border bg-academic-surface p-3" onSubmit={(event) => {
                  event.preventDefault();
                  const name = newSectionName.trim();
                  if (!name || layoutSections.has(name)) return;
                  setEmptySections((names) => [...names, name]);
                  setNewSectionName(null);
                }}>
                  <label className="block space-y-1 text-sm">
                    <span>{isAr ? 'اسم القسم' : 'Section name'}</span>
                    <Input required maxLength={60} value={newSectionName} onChange={(event) => setNewSectionName(event.target.value)} />
                  </label>
                  {layoutSections.has(newSectionName.trim()) && (
                    <p role="status" className="text-xs text-academic-muted">{isAr ? 'اسم القسم مستخدم بالفعل.' : 'This section name is already in use.'}</p>
                  )}
                  <p className="text-xs text-academic-muted">{isAr ? 'يُحفظ القسم عند حفظ أول حقل فيه.' : 'The section is saved when its first field is saved.'}</p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setNewSectionName(null)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
                    <Button type="submit" disabled={!newSectionName.trim() || layoutSections.has(newSectionName.trim())}>{isAr ? 'إضافة القسم' : 'Add section'}</Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

      </div>}
        {view === "archive" && (
          <div className="pt-2 space-y-1">
            <p className="text-[11px] font-medium text-academic-muted">
              {isAr ? `حقول مؤرشفة (${archivedDefs.length})` : `Archived (${archivedDefs.length})`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {!archivedDefs.some(matches) && <p className="text-xs text-academic-muted">{isAr ? "لا توجد حقول مؤرشفة مطابقة." : "No archived fields match."}</p>}
              {archivedDefs.filter(matches).map((def) => (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => void handleToggleActive(def)}
                  aria-label={(isAr ? "استعادة " : "Restore ") + def.labelAr}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-academic-border text-[11px] text-academic-muted hover:text-academic-text"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isAr ? def.labelAr : def.labelEn || def.labelAr}</span>
                </button>
              ))}
            </div>
          </div>
        )}

      <Modal
        open={coreFieldDraft !== null}
        title={isAr ? 'تعديل حقل التسجيل' : 'Edit enrollment field'}
        closeLabel={isAr ? 'إغلاق' : 'Close'}
        manageFocus
        onClose={() => { if (!savingOverrides) closeCoreField(); }}
      >
        {coreFieldDraft && (
          <form className="space-y-3" onChange={() => setDirty(true)} onSubmit={(event) => {
            event.preventDefault();
            void handleSaveCoreField(coreFieldDraft);
          }}>
            <ErrorBanner message={coreFieldError} />
            <label className="block space-y-1 text-sm">
              <span>{isAr ? 'الاسم بالعربية' : 'Arabic label'}</span>
              <Input maxLength={80} value={coreFieldDraft.labelAr ?? ''}
                placeholder={CORE_OPTIONAL_STUDENT_FIELDS.find((field) => field.fieldKey === coreFieldDraft.fieldKey)?.defaultAr}
                onChange={(event) => setCoreFieldDraft({ ...coreFieldDraft, labelAr: event.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={coreFieldDraft.isVisible} onChange={(event) =>
                setCoreFieldDraft({ ...coreFieldDraft, isVisible: event.target.checked, isRequired: event.target.checked && coreFieldDraft.isRequired })} />
              {isAr ? 'يظهر في استمارة التسجيل' : 'Show on the enrollment form'}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={coreFieldDraft.isRequired} disabled={!coreFieldDraft.isVisible} onChange={(event) =>
                setCoreFieldDraft({ ...coreFieldDraft, isRequired: event.target.checked })} />
              {isAr ? 'إلزامي' : 'Required'}
            </label>
            <div className="flex justify-end gap-2 border-t border-academic-border pt-3">
              <Button type="button" variant="secondary" disabled={savingOverrides} onClick={closeCoreField}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
              <Button type="submit" disabled={savingOverrides}>{savingOverrides ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ الحقل' : 'Save field')}</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(editingDef)}
        title={editingDef?.id ? (isAr ? 'تعديل الحقل' : 'Edit field') : (isAr ? 'إضافة حقل' : 'Add field')}
        maxWidthClass="max-w-2xl"
        manageFocus
        closeLabel={isAr ? 'إغلاق' : 'Close'}
        onClose={closeBuilder}
      >
        {editingDef && (
          <form onSubmit={handleSaveEdit} onChange={() => setDirty(true)} className="space-y-3">
            <ErrorBanner message={builderError} />
            <h4 className="text-sm font-semibold">{isAr ? 'البيانات العامة' : 'General'}</h4>
            {!editingDef.id && (
              <label className="block space-y-1 text-xs">{isAr ? 'نوع الحقل' : 'Field type'}
                <Select aria-label={isAr ? 'نوع الحقل' : 'Field type'} value={editingDef.fieldType} onChange={(e) => {
                  setEditingDef({ ...editingDef, fieldType: e.target.value as CustomFieldType });
                  setEditOptions([]);
                  setEditRules({});
                }}>
                  {Object.entries(FIELD_TYPES).map(([type, labels]) => <option value={type} key={type}>{labels[isAr ? 0 : 1]}</option>)}
                </Select>
              </label>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'الاسم بالعربية *' : 'Arabic Label *'}
                </label>
                <Input
                  aria-label={isAr ? "الاسم بالعربية" : "Arabic label"}
                  maxLength={80}
                  required
                  value={editLabelAr}
                  onChange={(e) => setEditLabelAr(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'الاسم بالإنجليزية (اختياري)' : 'English Label (optional)'}
                </label>
                <Input
                  aria-label={isAr ? "الاسم بالإنجليزية" : "English label"} maxLength={80} value={editLabelEn}
                  onChange={(e) => setEditLabelEn(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'نص توضيحي (Placeholder)' : 'Placeholder'}
                </label>
                <Input
                  aria-label={isAr ? "نص توضيحي" : "Placeholder"} maxLength={120} value={editPlaceholder}
                  onChange={(e) => setEditPlaceholder(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'نص المساعدة (Help Text)' : 'Help Text'}
                </label>
                <Input
                  aria-label={isAr ? "نص المساعدة" : "Help text"} maxLength={191} value={editHelpText}
                  onChange={(e) => setEditHelpText(e.target.value)}
                />
              </div>
            </div>
            <label className="block space-y-1 text-xs">
              {isAr ? 'القسم' : 'Section'}
              <Input maxLength={60} value={editSection} onChange={(e) => setEditSection(e.target.value)} />
            </label>

            {(editingDef.fieldType === 'SELECT' || editingDef.fieldType === 'MULTI_SELECT') && (
              <div className="p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium">
                    {isAr ? 'الخيارات (معرفات مستقرة)' : 'Options (Stable IDs)'}
                  </label>
                  <button
                    type="button"
                    disabled={migratingOptions}
                    onClick={handleMigrateLegacyOptions}
                    hidden={!editingDef.id}
                    className="text-[11px] text-academic-primary hover:underline"
                  >
                    {migratingOptions
                      ? isAr ? 'جاري الترقية...' : 'Migrating...'
                      : isAr ? 'ترقية القيم النصية القديمة' : 'Migrate Legacy Options'}
                  </button>
                </div>
                <p className="text-xs text-academic-muted">{isAr ? 'يبقى الخيار المؤرشف في السجلات السابقة، ويختفي من الاختيارات الجديدة.' : 'Archived choices remain readable on existing records and cannot be selected for new ones.'}</p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {editOptions.map((opt, idx) => (
                    <div key={opt.id} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                      <Input
                        value={opt.labelAr}
                        onChange={(e) => {
                          const next = [...editOptions];
                          next[idx] = { ...opt, labelAr: e.target.value };
                          setEditOptions(next);
                        }}
                        placeholder={isAr ? 'عربي' : 'Arabic'}
                      />
                      <Input
                        value={opt.labelEn || ''}
                        onChange={(e) => {
                          const next = [...editOptions];
                          next[idx] = { ...opt, labelEn: e.target.value };
                          setEditOptions(next);
                        }}
                        placeholder="EN"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...editOptions];
                          next[idx] = { ...opt, isActive: !opt.isActive };
                          setEditOptions(next);
                          setDirty(true);
                        }}
                        className={`px-2 py-1 text-[11px] rounded-[4px] border ${
                          opt.isActive
                            ? 'border-academic-border text-academic-text'
                            : 'border-amber-400 text-amber-700 bg-amber-50'
                        }`}
                      >
                        {opt.isActive ? (isAr ? 'نشط' : 'Active') : (isAr ? 'مؤرشف' : 'Archived')}
                      </button>
                      {([-1, 1] as const).map((step) => (
                        <Button key={step} type="button" variant="ghost" size="sm"
                          aria-label={step < 0 ? (isAr ? 'رفع الخيار' : 'Move choice up') : (isAr ? 'خفض الخيار' : 'Move choice down')}
                          disabled={idx + step < 0 || idx + step >= editOptions.length}
                          onClick={() => {
                            const next = [...editOptions];
                            [next[idx], next[idx + step]] = [next[idx + step], next[idx]];
                            setEditOptions(next);
                            setDirty(true);
                          }}>{step < 0 ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}</Button>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <Input
                    value={newOptionLabel}
                    onChange={(e) => setNewOptionLabel(e.target.value)}
                    placeholder={isAr ? 'إضافة خيار جديد...' : 'Add new option...'}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const lbl = newOptionLabel.trim();
                      if (!lbl) return;
                      setEditOptions([
                        ...editOptions,
                        {
                          id: 'opt_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join(''),
                          labelAr: lbl,
                          labelEn: null,
                          sortOrder: editOptions.length,
                          isActive: true,
                        },
                      ]);
                      setDirty(true);
                      setNewOptionLabel('');
                    }}
                  >
                    {isAr ? 'إضافة' : 'Add'}
                  </Button>
                </div>
              </div>
            )}

            <section className="space-y-3 rounded border border-academic-border p-3">
              <h4 className="text-sm font-semibold">{isAr ? 'التحقق والإلزام' : 'Validation and required fields'}</h4>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={editRequired} onChange={(e) => setEditRequired(e.target.checked)} />
                {isAr ? 'إلزامي عند التسجيل' : 'Required at enrollment'}
              </label>
              <p className="text-xs text-academic-muted">{isAr ? 'الحدود الاختيارية تضبط القيم الجديدة.' : 'Optional limits apply to new values.'}</p>
            {(editingDef.fieldType === 'TEXT' || editingDef.fieldType === 'TEXTAREA') && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'الحد الأدنى للطول' : 'Min Length'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={editRules.minLength ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        minLength: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'الحد الأقصى للطول' : 'Max Length'}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={editRules.maxLength ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        maxLength: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
              </div>
            )}

            {editingDef.fieldType === 'NUMBER' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'أقل قيمة' : 'Min'}
                  </label>
                  <Input
                    type="number"
                    value={editRules.min ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        min: e.target.value !== '' ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'أعلى قيمة' : 'Max'}
                  </label>
                  <Input
                    type="number"
                    value={editRules.max ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        max: e.target.value !== '' ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editRules.integerOnly)}
                    onChange={(e) =>
                      setEditRules({ ...editRules, integerOnly: e.target.checked })
                    }
                  />
                  <span>{isAr ? 'عدد صحيح فقط' : 'Integer only'}</span>
                </label>
              </div>
            )}

            {editingDef.fieldType === 'DATE' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'من تاريخ' : 'Min Date'}
                  </label>
                  <Input
                    type="date"
                    value={editRules.minDate ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        minDate: e.target.value || undefined,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'إلى تاريخ' : 'Max Date'}
                  </label>
                  <Input
                    type="date"
                    value={editRules.maxDate ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        maxDate: e.target.value || undefined,
                      })
                    }
                  />
                </div>
              </div>
            )}

            {editingDef.fieldType === 'MULTI_SELECT' && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'أقل عدد اختيارات' : 'Min Select'}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={editRules.minSelect ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        minSelect: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {isAr ? 'أكثر عدد اختيارات' : 'Max Select'}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={editRules.maxSelect ?? ''}
                    onChange={(e) =>
                      setEditRules({
                        ...editRules,
                        maxSelect: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                  />
                </div>
              </div>
            )}
            </section>
            <section className="space-y-3 rounded border border-academic-border p-3">
              <h4 className="text-sm font-semibold">{isAr ? 'الخصوصية والعرض' : 'Visibility and privacy'}</h4>
              <p className="text-xs text-academic-muted">{isAr ? 'تطبق صلاحية الاطلاع على دليل الطلاب والتصدير. شارك البيانات الحساسة مع من يحتاجها فقط.' : 'Visibility applies to the directory and exports. Share sensitive fields only with roles that need them.'}</p>
              <p className="text-xs text-academic-muted">{isAr ? 'الإدارة فقط تشمل المدير والوكيل. الطاقم يشمل المعلمين والمشرفين ضمن الطلاب المخولين لهم. اختر الأسرة فقط عندما تكون مشاركة الحقل مناسبة للطالب وولي أمره.' : 'Administration only includes principals and vice principals. Staff access still follows student assignment and scope. Use the family setting only for fields appropriate to share with students and guardians.'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  {isAr ? 'صلاحية الاطلاع' : 'Visibility'}
                </label>
                <Select
                  value={editVisibility}
                  onChange={(e) => setEditVisibility(e.target.value as CustomFieldVisibility)}
                >
                  <option value="ADMIN_ONLY">{isAr ? 'الإدارة فقط' : 'Admin Only'}</option>
                  <option value="STAFF">{isAr ? 'الطاقم' : 'Staff'}</option>
                  <option value="PARENT_AND_STUDENT">
                    {isAr ? 'الطاقم + ولي الأمر والطالب' : 'Parent & Student'}
                  </option>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-[12px]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editShowInTable}
                  onChange={(e) => setEditShowInTable(e.target.checked)}
                />
                <span>{isAr ? 'في الجدول' : 'In Table'}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editShowInExport}
                  onChange={(e) => setEditShowInExport(e.target.checked)}
                />
                <span>{isAr ? 'في التصدير (CSV)' : 'In Export'}</span>
              </label>
            </div>
            </section>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={closeBuilder}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" size="sm" disabled={savingEdit}>
                {savingEdit ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التعديلات' : 'Save'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Surface>
  );
}
