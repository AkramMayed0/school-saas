import * as assert from 'node:assert/strict';

/**
 * PoC-02: Effective Configuration Resolver (TSK-11-006 / HYP-02)
 *
 * Hypothesis:
 *   A typed resolveEffectiveConfig function accurately resolves 20+ configuration keys across
 *   Platform -> School -> User hierarchy while:
 *   - Validating key definitions (rejecting duplicates, invalid defaults, and bad bounds)
 *   - Preserving falsy values (false, 0, "")
 *   - Enforcing Locked and Bounded (min/max) policies at Platform, School, and User layers
 *   - Failing closed on invalid security-sensitive configuration (never falling back to an unsafe value).
 */

export type ConfigValueType = 'boolean' | 'number' | 'string' | 'enum';
export type LockPolicy = 'LOCKED' | 'BOUNDED' | 'OVERRIDABLE';
export type ConfigSource = 'PLATFORM' | 'SCHOOL' | 'USER';

export interface ConfigKeyDefinition {
  key: string;
  type: ConfigValueType;
  policy: LockPolicy;
  defaultValue: boolean | number | string;
  min?: number;
  max?: number;
  enumValues?: readonly string[];
  allowUserOverride?: boolean;
  securitySensitive?: boolean;
}

export interface ResolvedConfigEntry {
  key: string;
  value: boolean | number | string;
  source: ConfigSource;
  rejectedOverrides: Array<{ source: ConfigSource; reason: string }>;
}

export class ConfigRegistryError extends Error {
  constructor(
    public readonly code:
      | 'DUPLICATE_CONFIG_KEY'
      | 'INVALID_DEFAULT_VALUE'
      | 'INVALID_BOUNDS'
      | 'INVALID_ENUM_DEFINITION'
      | 'INVALID_SECURITY_CONFIG',
    message: string,
  ) {
    super(message);
    this.name = 'ConfigRegistryError';
  }
}

function isValidType(def: ConfigKeyDefinition, val: unknown): val is boolean | number | string {
  if (def.type === 'boolean') return typeof val === 'boolean';
  if (def.type === 'number') return typeof val === 'number' && Number.isFinite(val);
  if (def.type === 'string') return typeof val === 'string';
  if (def.type === 'enum') {
    return typeof val === 'string' && Array.isArray(def.enumValues) && def.enumValues.includes(val);
  }
  return false;
}

function isOutOfBounds(def: ConfigKeyDefinition, val: boolean | number | string): boolean {
  if (def.policy !== 'BOUNDED' || typeof val !== 'number') return false;
  if (def.min !== undefined && val < def.min) return true;
  if (def.max !== undefined && val > def.max) return true;
  return false;
}

/**
 * Validates configuration key definitions before registration (fail-closed):
 * - Rejects duplicate keys
 * - Rejects invalid enum definitions (empty enumValues)
 * - Rejects invalid bounds (min > max)
 * - Rejects default values that fail type or bounded range checks
 */
export function validateConfigDefinitions(definitions: readonly ConfigKeyDefinition[]): void {
  const seen = new Set<string>();
  for (const def of definitions) {
    if (seen.has(def.key)) {
      throw new ConfigRegistryError(
        'DUPLICATE_CONFIG_KEY',
        `Duplicate configuration key: "${def.key}"`,
      );
    }
    seen.add(def.key);

    if (def.type === 'enum' && (!def.enumValues || def.enumValues.length === 0)) {
      throw new ConfigRegistryError(
        'INVALID_ENUM_DEFINITION',
        `Enum key "${def.key}" must declare non-empty enumValues`,
      );
    }

    if (def.min !== undefined && def.max !== undefined && def.min > def.max) {
      throw new ConfigRegistryError(
        'INVALID_BOUNDS',
        `Key "${def.key}" has invalid bounds: min (${def.min}) > max (${def.max})`,
      );
    }

    if (!isValidType(def, def.defaultValue) || isOutOfBounds(def, def.defaultValue)) {
      throw new ConfigRegistryError(
        'INVALID_DEFAULT_VALUE',
        `Key "${def.key}" has invalid defaultValue: ${String(def.defaultValue)}`,
      );
    }
  }
}

export function resolveEffectiveConfig(
  definitions: readonly ConfigKeyDefinition[],
  layers: {
    platform?: Record<string, unknown>;
    school?: Record<string, unknown>;
    user?: Record<string, unknown>;
  },
): Record<string, ResolvedConfigEntry> {
  validateConfigDefinitions(definitions);
  const result: Record<string, ResolvedConfigEntry> = {};

  for (const def of definitions) {
    const rejectedOverrides: Array<{ source: ConfigSource; reason: string }> = [];
    let effectiveValue: boolean | number | string = def.defaultValue;
    let source: ConfigSource = 'PLATFORM';

    // 1. Platform layer (enforces type AND BOUNDED min/max; fails closed on invalid securitySensitive config)
    if (layers.platform && Object.prototype.hasOwnProperty.call(layers.platform, def.key)) {
      const candidate = layers.platform[def.key];
      if (candidate !== undefined) {
        if (!isValidType(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" received invalid platform value`,
            );
          }
          rejectedOverrides.push({ source: 'PLATFORM', reason: 'INVALID_TYPE' });
        } else if (isOutOfBounds(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" out of bounds at platform layer`,
            );
          }
          rejectedOverrides.push({ source: 'PLATFORM', reason: 'OUT_OF_BOUNDS' });
        } else {
          effectiveValue = candidate;
          source = 'PLATFORM';
        }
      }
    }

    // 2. School layer
    if (layers.school && Object.prototype.hasOwnProperty.call(layers.school, def.key)) {
      const candidate = layers.school[def.key];
      if (candidate !== undefined) {
        if (def.policy === 'LOCKED') {
          rejectedOverrides.push({ source: 'SCHOOL', reason: 'LOCKED_BY_PLATFORM' });
        } else if (!isValidType(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" received invalid school value`,
            );
          }
          rejectedOverrides.push({ source: 'SCHOOL', reason: 'INVALID_TYPE' });
        } else if (isOutOfBounds(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" out of bounds at school layer`,
            );
          }
          rejectedOverrides.push({ source: 'SCHOOL', reason: 'OUT_OF_BOUNDS' });
        } else {
          effectiveValue = candidate;
          source = 'SCHOOL';
        }
      }
    }

    // 3. User layer
    if (layers.user && Object.prototype.hasOwnProperty.call(layers.user, def.key)) {
      const candidate = layers.user[def.key];
      if (candidate !== undefined) {
        if (def.policy === 'LOCKED') {
          rejectedOverrides.push({ source: 'USER', reason: 'LOCKED_BY_PLATFORM' });
        } else if (!def.allowUserOverride) {
          rejectedOverrides.push({ source: 'USER', reason: 'USER_OVERRIDE_FORBIDDEN' });
        } else if (!isValidType(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" received invalid user value`,
            );
          }
          rejectedOverrides.push({ source: 'USER', reason: 'INVALID_TYPE' });
        } else if (isOutOfBounds(def, candidate)) {
          if (def.securitySensitive) {
            throw new ConfigRegistryError(
              'INVALID_SECURITY_CONFIG',
              `Security-sensitive key "${def.key}" out of bounds at user layer`,
            );
          }
          rejectedOverrides.push({ source: 'USER', reason: 'OUT_OF_BOUNDS' });
        } else {
          effectiveValue = candidate;
          source = 'USER';
        }
      }
    }

    result[def.key] = { key: def.key, value: effectiveValue, source, rejectedOverrides };
  }

  return result;
}

export interface Poc02Result {
  poc: 'PoC-02';
  hypothesis: 'HYP-02';
  totalKeysTested: number;
  valueErrors: number;
  sourceErrors: number;
  falsyPreservationVerified: boolean;
  lockedBoundedAllLayersVerified: boolean;
  duplicateKeysRejected: boolean;
  invalidDefaultsRejected: boolean;
  invalidSecurityConfigFailClosed: boolean;
  hypothesisPassed: boolean;
}

export function runPoc02(): Poc02Result {
  const definitions: ConfigKeyDefinition[] = [
    // 1-4: Boolean keys including explicit false overrides (must NOT fall back to true!)
    { key: 'cfg.chat.enabled', type: 'boolean', policy: 'OVERRIDABLE', defaultValue: true },
    { key: 'cfg.parent.direct_msg', type: 'boolean', policy: 'OVERRIDABLE', defaultValue: true, allowUserOverride: true },
    { key: 'cfg.audit.strict', type: 'boolean', policy: 'LOCKED', defaultValue: true, securitySensitive: true },
    { key: 'cfg.notify.sound', type: 'boolean', policy: 'OVERRIDABLE', defaultValue: true, allowUserOverride: true },

    // 5-9: Number keys including explicit 0 overrides and Bounded min/max (tested at Platform, School, and User)
    { key: 'cfg.homework.grace_days', type: 'number', policy: 'BOUNDED', defaultValue: 3, min: 0, max: 14 },
    { key: 'cfg.attendance.late_threshold_min', type: 'number', policy: 'BOUNDED', defaultValue: 10, min: 0, max: 60 },
    { key: 'cfg.max_upload_mb', type: 'number', policy: 'BOUNDED', defaultValue: 10, min: 1, max: 25 },
    { key: 'cfg.session.idle_timeout_min', type: 'number', policy: 'LOCKED', defaultValue: 30, securitySensitive: true },
    { key: 'cfg.ui.page_size', type: 'number', policy: 'BOUNDED', defaultValue: 25, min: 10, max: 100, allowUserOverride: true },

    // 10-14: String keys (including empty string override & locked)
    { key: 'cfg.school.locale', type: 'string', policy: 'OVERRIDABLE', defaultValue: 'ar-SA', allowUserOverride: true },
    { key: 'cfg.school.banner_text', type: 'string', policy: 'OVERRIDABLE', defaultValue: 'Welcome' },
    { key: 'cfg.support.email', type: 'string', policy: 'LOCKED', defaultValue: 'security@platform.edu' },
    { key: 'cfg.report.footer', type: 'string', policy: 'OVERRIDABLE', defaultValue: 'Official Report' },
    { key: 'cfg.calendar.timezone', type: 'string', policy: 'OVERRIDABLE', defaultValue: 'Asia/Riyadh' },

    // 15-20: Enum keys & edge cases (invalid type, user override forbidden, out of bounds at Platform/School/User)
    { key: 'cfg.theme.mode', type: 'enum', policy: 'OVERRIDABLE', defaultValue: 'system', enumValues: ['light', 'dark', 'system'], allowUserOverride: true },
    { key: 'cfg.grading.scale', type: 'enum', policy: 'OVERRIDABLE', defaultValue: 'percentage', enumValues: ['percentage', 'gpa', 'letters'] },
    { key: 'cfg.retention.policy', type: 'enum', policy: 'LOCKED', defaultValue: '7y', enumValues: ['1y', '3y', '7y'] },
    { key: 'cfg.export.format', type: 'enum', policy: 'OVERRIDABLE', defaultValue: 'csv', enumValues: ['csv', 'xlsx', 'pdf'], allowUserOverride: true },
    { key: 'cfg.chat.max_attachments', type: 'number', policy: 'BOUNDED', defaultValue: 5, min: 0, max: 10 },
    { key: 'cfg.homework.allow_late', type: 'boolean', policy: 'OVERRIDABLE', defaultValue: true },
  ];

  assert.equal(definitions.length, 20, 'PoC-02 must test 20 keys');

  const resolved = resolveEffectiveConfig(definitions, {
    platform: {
      'cfg.audit.strict': true,
      'cfg.session.idle_timeout_min': 30,
      'cfg.calendar.timezone': 'Asia/Riyadh',
      'cfg.max_upload_mb': 0, // OUT_OF_BOUNDS (< min 1) at PLATFORM level -> must be rejected!
    },
    school: {
      'cfg.chat.enabled': false, // falsy false must win over default true
      'cfg.audit.strict': false, // LOCKED -> must be rejected
      'cfg.homework.grace_days': 0, // falsy 0 must win over default 3
      'cfg.attendance.late_threshold_min': 15,
      'cfg.max_upload_mb': 999, // OUT_OF_BOUNDS (> max 25) at SCHOOL level -> must be rejected
      'cfg.session.idle_timeout_min': 120, // LOCKED -> must be rejected
      'cfg.school.banner_text': '', // empty string override
      'cfg.support.email': 'fake@school.edu', // LOCKED -> must be rejected
      'cfg.report.footer': 'Al-Noor School',
      'cfg.grading.scale': 'gpa',
      'cfg.retention.policy': '1y', // LOCKED -> must be rejected
      'cfg.chat.max_attachments': 'not-a-number', // INVALID_TYPE -> must be rejected
      'cfg.homework.allow_late': false,
    },
    user: {
      'cfg.parent.direct_msg': false, // allowed user override to false
      'cfg.notify.sound': false, // allowed user override to false
      'cfg.ui.page_size': 500, // OUT_OF_BOUNDS (> max 100) at USER level -> must be rejected!
      'cfg.school.locale': 'en-US', // allowed user override
      'cfg.theme.mode': 'dark', // allowed enum user override
      'cfg.export.format': 'exe', // INVALID_TYPE (not in enum) -> must be rejected
      'cfg.grading.scale': 'letters', // USER_OVERRIDE_FORBIDDEN -> must stay SCHOOL ('gpa')
    },
  });

  const expectations: Array<[string, boolean | number | string, ConfigSource]> = [
    ['cfg.chat.enabled', false, 'SCHOOL'],
    ['cfg.parent.direct_msg', false, 'USER'],
    ['cfg.audit.strict', true, 'PLATFORM'],
    ['cfg.notify.sound', false, 'USER'],
    ['cfg.homework.grace_days', 0, 'SCHOOL'],
    ['cfg.attendance.late_threshold_min', 15, 'SCHOOL'],
    ['cfg.max_upload_mb', 10, 'PLATFORM'],
    ['cfg.session.idle_timeout_min', 30, 'PLATFORM'],
    ['cfg.ui.page_size', 25, 'PLATFORM'],
    ['cfg.school.locale', 'en-US', 'USER'],
    ['cfg.school.banner_text', '', 'SCHOOL'],
    ['cfg.support.email', 'security@platform.edu', 'PLATFORM'],
    ['cfg.report.footer', 'Al-Noor School', 'SCHOOL'],
    ['cfg.calendar.timezone', 'Asia/Riyadh', 'PLATFORM'],
    ['cfg.theme.mode', 'dark', 'USER'],
    ['cfg.grading.scale', 'gpa', 'SCHOOL'],
    ['cfg.retention.policy', '7y', 'PLATFORM'],
    ['cfg.export.format', 'csv', 'PLATFORM'],
    ['cfg.chat.max_attachments', 5, 'PLATFORM'],
    ['cfg.homework.allow_late', false, 'SCHOOL'],
  ];

  let valueErrors = 0;
  let sourceErrors = 0;

  for (const [key, expectedVal, expectedSource] of expectations) {
    const entry = resolved[key];
    if (!entry || entry.value !== expectedVal) valueErrors += 1;
    if (!entry || entry.source !== expectedSource) sourceErrors += 1;
  }

  const falsyPreservationVerified =
    resolved['cfg.chat.enabled'].value === false &&
    resolved['cfg.homework.grace_days'].value === 0 &&
    resolved['cfg.school.banner_text'].value === '';

  const lockedBoundedAllLayersVerified =
    resolved['cfg.max_upload_mb'].rejectedOverrides.some(
      (r) => r.source === 'PLATFORM' && r.reason === 'OUT_OF_BOUNDS',
    ) &&
    resolved['cfg.max_upload_mb'].rejectedOverrides.some(
      (r) => r.source === 'SCHOOL' && r.reason === 'OUT_OF_BOUNDS',
    ) &&
    resolved['cfg.ui.page_size'].rejectedOverrides.some(
      (r) => r.source === 'USER' && r.reason === 'OUT_OF_BOUNDS',
    ) &&
    resolved['cfg.audit.strict'].rejectedOverrides.some(
      (r) => r.reason === 'LOCKED_BY_PLATFORM',
    ) &&
    resolved['cfg.grading.scale'].rejectedOverrides.some(
      (r) => r.reason === 'USER_OVERRIDE_FORBIDDEN',
    );

  // Additional registry & fail-closed security tests:
  // 1. Duplicate key prevention
  let duplicateKeysRejected = false;
  try {
    validateConfigDefinitions([definitions[0], definitions[0]]);
  } catch (err) {
    duplicateKeysRejected =
      err instanceof ConfigRegistryError && err.code === 'DUPLICATE_CONFIG_KEY';
  }
  assert.equal(duplicateKeysRejected, true);

  // 2. Invalid defaultValue / bounds prevention
  let invalidDefaultsRejected = false;
  try {
    validateConfigDefinitions([
      { key: 'cfg.bad.default', type: 'number', policy: 'BOUNDED', defaultValue: 99, min: 1, max: 10 },
    ]);
  } catch (err) {
    invalidDefaultsRejected =
      err instanceof ConfigRegistryError && err.code === 'INVALID_DEFAULT_VALUE';
  }
  assert.equal(invalidDefaultsRejected, true);

  // 3. Invalid security-sensitive configuration must FAIL CLOSED (throw, never insecure fallback)
  let invalidSecurityConfigFailClosed = false;
  try {
    resolveEffectiveConfig(definitions, {
      platform: { 'cfg.audit.strict': 'false-string' },
    });
  } catch (err) {
    invalidSecurityConfigFailClosed =
      err instanceof ConfigRegistryError && err.code === 'INVALID_SECURITY_CONFIG';
  }
  assert.equal(invalidSecurityConfigFailClosed, true);

  const hypothesisPassed =
    valueErrors === 0 &&
    sourceErrors === 0 &&
    falsyPreservationVerified &&
    lockedBoundedAllLayersVerified &&
    duplicateKeysRejected &&
    invalidDefaultsRejected &&
    invalidSecurityConfigFailClosed;

  return {
    poc: 'PoC-02',
    hypothesis: 'HYP-02',
    totalKeysTested: expectations.length,
    valueErrors,
    sourceErrors,
    falsyPreservationVerified,
    lockedBoundedAllLayersVerified,
    duplicateKeysRejected,
    invalidDefaultsRejected,
    invalidSecurityConfigFailClosed,
    hypothesisPassed,
  };
}

if (require.main === module) {
  const res = runPoc02();
  console.log(JSON.stringify(res, null, 2));
  if (!res.hypothesisPassed) process.exitCode = 1;
}
