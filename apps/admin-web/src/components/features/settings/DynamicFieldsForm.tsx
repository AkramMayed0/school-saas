'use client';

import { Locale } from '@/lib/design-tokens';
import { useId } from 'react';
import { Input, Select } from '@/components/ui';
import {
  CustomFieldOption,
  CustomFieldValidationRules,
  formatCustomFieldDisplayValue,
  normalizeCustomFieldOptions,
} from '@school-saas/shared';

export type CustomFieldEntity =
  | 'STUDENT'
  | 'STAFF'
  | 'PARENT'
  | 'CLASSROOM'
  | 'BUS'
  | 'INVOICE';

export type CustomFieldType =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'DATE'
  | 'SELECT'
  | 'MULTI_SELECT'
  | 'BOOLEAN'
  | 'PHONE'
  | 'EMAIL';

export type CustomFieldVisibility = 'ADMIN_ONLY' | 'STAFF' | 'PARENT_AND_STUDENT';

export interface CustomFieldDefinition {
  id: string;
  schoolId: string;
  entityType: CustomFieldEntity;
  key: string;
  labelAr: string;
  labelEn?: string | null;
  placeholder?: string | null;
  helpText?: string | null;
  fieldType: CustomFieldType;
  optionsJson?: CustomFieldOption[] | string[] | null;
  validationRules?: CustomFieldValidationRules | null;
  isRequired: boolean;
  showInTable: boolean;
  showInExport: boolean;
  visibility: CustomFieldVisibility;
  section: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SchoolFieldOverride {
  id?: string;
  entityType: CustomFieldEntity;
  fieldKey: string;
  isVisible: boolean;
  isRequired: boolean;
  labelAr?: string | null;
}

export interface CustomFieldPreset {
  presetKey: string;
  titleAr: string;
  descriptionAr: string;
  fieldCount: number;
  fields?: Pick<CustomFieldDefinition, 'key' | 'labelAr' | 'labelEn' | 'fieldType' | 'isRequired' | 'visibility' | 'showInExport'>[];
}

export interface CustomFieldSchemaResponse {
  entityType: CustomFieldEntity;
  definitions: CustomFieldDefinition[];
  overrides: SchoolFieldOverride[];
  presets: CustomFieldPreset[];
}

export function getCoreFieldConfig(
  overrides: SchoolFieldOverride[],
  fieldKey: string,
  defaultLabelAr: string,
  defaultLabelEn: string,
  isAr: boolean,
) {
  const ov = overrides.find((o) => o.fieldKey === fieldKey);
  return {
    isVisible: ov ? ov.isVisible : true,
    isRequired: ov ? ov.isVisible && ov.isRequired : false,
    label: isAr ? ov?.labelAr || defaultLabelAr : defaultLabelEn,
  };
}

export function formatCustomFieldValue(
  def: CustomFieldDefinition,
  raw: unknown,
  isAr: boolean,
): string {
  return formatCustomFieldDisplayValue(def, raw, isAr);
}

export function DynamicFieldsForm({
  definitions,
  values,
  onChange,
  locale,
  narrow = false,
}: {
  definitions: CustomFieldDefinition[];
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  locale: Locale;
  narrow?: boolean;
}) {
  const isAr = locale === 'ar';
  const activeDefs = definitions.filter((d) => d.isActive);
  if (activeDefs.length === 0) return null;

  const grouped = new Map<string, CustomFieldDefinition[]>();
  for (const def of activeDefs) {
    const sec = def.section || (isAr ? 'بيانات إضافية' : 'Additional Info');
    if (!grouped.has(sec)) grouped.set(sec, []);
    grouped.get(sec)!.push(def);
  }

  return (
    <div className="space-y-3">
      {Array.from(grouped.entries()).map(([sectionTitle, defs]) => (
        <div
          key={sectionTitle}
          className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2.5"
        >
          <p className="text-[12px] font-semibold text-academic-text">{sectionTitle}</p>
          <div className={narrow ? 'grid gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'}>
            {defs.map((def) => (
              <div key={def.id} className={def.fieldType === 'TEXTAREA' || def.fieldType === 'MULTI_SELECT' ? 'sm:col-span-2' : ''}>
                <DynamicFieldControl definition={def} locale={locale} value={values[def.key]}
                  onChange={(value) => onChange({ ...values, [def.key]: value })} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}


export function DynamicFieldControl({ definition: def, locale, value: val, onChange, showLabel = true }: {
  definition: CustomFieldDefinition;
  locale: Locale;
  value: unknown;
  showLabel?: boolean;
  onChange: (value: unknown) => void;
}) {
  const isAr = locale === 'ar';
  const prefix = useId();
  const label = (isAr ? def.labelAr : def.labelEn || def.labelAr) + (def.isRequired ? ' *' : '');
  const options = normalizeCustomFieldOptions(def.optionsJson);
  const selectedMulti = Array.isArray(val) ? val.map(String) : [];
  const fieldId = prefix + '-' + def.key;
  const helpId = def.helpText ? fieldId + '-help' : undefined;
  const rules = def.validationRules;

  return (
  <div>
    {showLabel && (def.fieldType === 'MULTI_SELECT'
      ? <span id={fieldId} className="block text-[12px] font-medium mb-1">{label}</span>
      : <label htmlFor={fieldId} className="block text-[12px] font-medium mb-1">{label}</label>)}

    {def.fieldType === 'TEXTAREA' && (
      <textarea
        rows={2}
        id={fieldId}
        aria-describedby={helpId}
        minLength={rules?.minLength}
        maxLength={rules?.maxLength}
        required={def.isRequired}
        placeholder={def.placeholder || ''}
        value={typeof val === 'string' ? val : ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-1.5 rounded-[4px] border border-academic-border bg-academic-surface text-[13px] focus:outline-none focus:ring-1 focus:ring-academic-primary"
      />
    )}

    {def.fieldType === 'SELECT' && (
      <Select
        id={fieldId}
        aria-describedby={helpId}
        required={def.isRequired}
        value={typeof val === 'string' ? val : ''}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{isAr ? 'اختر...' : 'Select...'}</option>
        {options
          .filter((opt) => opt.isActive || opt.id === val)
          .map((opt) => (
            <option key={opt.id} value={opt.id}>
              {(isAr ? opt.labelAr : opt.labelEn || opt.labelAr) +
                (!opt.isActive ? (isAr ? ' (مؤرشف)' : ' (Archived)') : '')}
            </option>
          ))}
      </Select>
    )}

    {def.fieldType === 'MULTI_SELECT' && (
      <div role="group" aria-labelledby={fieldId} aria-describedby={helpId} className="flex flex-wrap gap-1.5">
        {options
          .filter((opt) => opt.isActive || selectedMulti.includes(opt.id))
          .map((opt) => {
            const active = selectedMulti.includes(opt.id);
            const optLabel =
              (isAr ? opt.labelAr : opt.labelEn || opt.labelAr) +
              (!opt.isActive ? (isAr ? ' (مؤرشف)' : ' (Archived)') : '');
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                disabled={!active && rules?.maxSelect !== undefined && selectedMulti.length >= rules.maxSelect}
                onClick={() => {
                  if (!opt.isActive && !active) return;
                  const next = active
                    ? selectedMulti.filter((x) => x !== opt.id)
                    : [...selectedMulti, opt.id];
                  onChange(next);
                }}
                className={`px-2.5 py-1 rounded-[4px] border text-[12px] transition-colors ${
                  active
                    ? 'bg-academic-primary text-white border-academic-primary'
                    : 'bg-academic-surface text-academic-text border-academic-border hover:bg-academic-bg'
                }`}
              >
                {optLabel}
              </button>
            );
          })}
      </div>
    )}

    {def.fieldType === 'BOOLEAN' && (
      <Select id={fieldId} aria-describedby={helpId} required={def.isRequired}
        value={typeof val === 'boolean' ? String(val) : ''}
        onChange={(e) => onChange(e.target.value === '' ? '' : e.target.value === 'true')}>
        <option value="">{isAr ? 'اختر' : 'Choose'}</option>
        <option value="true">{isAr ? 'نعم' : 'Yes'}</option>
        <option value="false">{isAr ? 'لا' : 'No'}</option>
      </Select>
    )}

    {['TEXT', 'NUMBER', 'DATE', 'PHONE', 'EMAIL'].includes(def.fieldType) && (
      <Input
        id={fieldId}
        aria-describedby={helpId}
        min={def.fieldType === 'DATE' ? rules?.minDate : rules?.min}
        max={def.fieldType === 'DATE' ? rules?.maxDate : rules?.max}
        step={def.fieldType === 'NUMBER' ? (rules?.integerOnly ? 1 : 'any') : undefined}
        minLength={def.fieldType === 'TEXT' ? rules?.minLength : undefined}
        maxLength={def.fieldType === 'TEXT' ? rules?.maxLength : undefined}
        type={
          def.fieldType === 'NUMBER'
            ? 'number'
            : def.fieldType === 'DATE'
              ? 'date'
              : def.fieldType === 'PHONE'
                ? 'tel'
                : def.fieldType === 'EMAIL'
                  ? 'email'
                  : 'text'
        }
        required={def.isRequired}
        placeholder={def.placeholder || ''}
        value={val === undefined || val === null ? '' : String(val)}
        onChange={(e) => onChange(e.target.value)}
      />
    )}

    {def.helpText && (
      <p id={helpId} className="text-[11px] text-academic-muted mt-1">{def.helpText}</p>
    )}
  </div>
  );
}
