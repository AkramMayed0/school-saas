export type CustomFieldEntityType =
  | 'STUDENT'
  | 'STAFF'
  | 'PARENT'
  | 'CLASSROOM'
  | 'BUS'
  | 'INVOICE';

export type CustomFieldTypeName =
  | 'TEXT'
  | 'TEXTAREA'
  | 'NUMBER'
  | 'DATE'
  | 'SELECT'
  | 'MULTI_SELECT'
  | 'BOOLEAN'
  | 'PHONE'
  | 'EMAIL';

export type CustomFieldVisibilityLevel =
  | 'ADMIN_ONLY'
  | 'STAFF'
  | 'PARENT_AND_STUDENT';

export interface CustomFieldOption {
  id: string;
  labelAr: string;
  labelEn?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface CustomFieldValidationRules {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  integerOnly?: boolean;
  minDate?: string;
  maxDate?: string;
  minSelect?: number;
  maxSelect?: number;
}

export type CustomFieldFilterOperator =
  | 'eq'
  | 'contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'isEmpty'
  | 'isNotEmpty';

export interface CustomFieldFilterInput {
  fieldKey: string;
  operator: CustomFieldFilterOperator;
  value?: unknown;
}

export interface CustomFieldDefinitionContract {
  id: string;
  schoolId: string;
  entityType: CustomFieldEntityType;
  key: string;
  labelAr: string;
  labelEn?: string | null;
  placeholder?: string | null;
  helpText?: string | null;
  fieldType: CustomFieldTypeName;
  optionsJson?: CustomFieldOption[] | string[] | null;
  validationRules?: CustomFieldValidationRules | null;
  isRequired: boolean;
  showInTable: boolean;
  showInExport: boolean;
  visibility: CustomFieldVisibilityLevel;
  section: string;
  sortOrder: number;
  isActive: boolean;
}

export function normalizeCustomFieldOptions(
  raw: unknown,
): CustomFieldOption[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomFieldOption[] = [];
  raw.forEach((item, idx) => {
    if (typeof item === 'string') {
      const label = item.trim();
      if (label) {
        out.push({
          id: `legacy_${idx}_${label}`,
          labelAr: label,
          labelEn: null,
          sortOrder: idx,
          isActive: true,
        });
      }
      return;
    }
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const labelAr = typeof obj.labelAr === 'string' ? obj.labelAr.trim() : '';
      if (id && labelAr) {
        out.push({
          id,
          labelAr,
          labelEn: typeof obj.labelEn === 'string' ? obj.labelEn.trim() || null : null,
          sortOrder: typeof obj.sortOrder === 'number' ? obj.sortOrder : idx,
          isActive: obj.isActive !== false,
        });
      }
    }
  });
  return out.sort((a, b) => a.sortOrder - b.sortOrder);
}

export function resolveCustomFieldOptionLabel(
  options: CustomFieldOption[],
  rawValue: unknown,
  isAr: boolean,
): string {
  const key = String(rawValue ?? '').trim();
  if (!key) return '';
  const match = options.find((o) => o.id === key) || options.find((o) => o.labelAr === key || o.labelEn === key);
  if (!match) return key;
  return isAr ? match.labelAr : match.labelEn || match.labelAr;
}

export function formatCustomFieldDisplayValue(
  def: { fieldType: string; optionsJson?: unknown },
  raw: unknown,
  isAr: boolean,
): string {
  if (raw === undefined || raw === null || raw === '') return '—';
  if (def.fieldType === 'BOOLEAN') {
    return raw ? (isAr ? 'نعم' : 'Yes') : isAr ? 'لا' : 'No';
  }
  const options = normalizeCustomFieldOptions(def.optionsJson);
  if (def.fieldType === 'SELECT') {
    return resolveCustomFieldOptionLabel(options, raw, isAr) || '—';
  }
  if (def.fieldType === 'MULTI_SELECT' && Array.isArray(raw)) {
    if (raw.length === 0) return '—';
    return raw
      .map((item) => resolveCustomFieldOptionLabel(options, item, isAr))
      .filter(Boolean)
      .join(isAr ? '، ' : ', ');
  }
  if (Array.isArray(raw)) {
    return raw.length ? raw.join(isAr ? '، ' : ', ') : '—';
  }
  return String(raw);
}
