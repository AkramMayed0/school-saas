/**
 * Strict SemVer 2.0.0 parser and range evaluator for SectorManifest validation.
 *
 * Supported version syntax:
 *   MAJOR.MINOR.PATCH[-PRERELEASE][+BUILD]
 *   - MAJOR, MINOR, PATCH: non-negative integers without leading zeros, within Number.MAX_SAFE_INTEGER.
 *   - PRERELEASE: dot-separated [0-9A-Za-z-]+ identifiers; purely numeric identifiers
 *     must not have leading zeros and must be within Number.MAX_SAFE_INTEGER.
 *   - BUILD: dot-separated [0-9A-Za-z-]+ identifiers (ignored in precedence/range checks).
 *
 * Supported range syntax:
 *   - `*` (matches any stable version >= 0.0.0; does not match prereleases)
 *   - Exact / comparator: `1.2.3`, `=1.2.3`, `<1.2.3`, `<=1.2.3`, `>1.2.3`, `>=1.2.3`
 *   - Caret: `^1.2.3` (minor/patch updates within major > 0; patch within 0.x; exact within 0.0.x)
 *   - Tilde: `~1.2.3` (patch updates within same major.minor)
 *   - Space-separated AND comparator sets (e.g. `>=1.0.0 <2.0.0`)
 *   - `||`-separated OR clauses (e.g. `^1.0.0 || ^2.0.0`)
 *
 * Prerelease compatibility semantics:
 *   A prerelease version (e.g. `1.1.0-beta.1`) only satisfies an AND comparator set if
 *   all comparators pass AND at least one comparator in that same AND set declares a
 *   prerelease on the exact same `[major, minor, patch]` tuple.
 */

export interface ParsedSemVer {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly (number | string)[];
}

const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const NUMERIC_IDENT_REGEX = /^\d+$/;
const VALID_NUMERIC_IDENT_REGEX = /^(0|[1-9]\d*)$/;
const COMPARATOR_REGEX = /^(<=|>=|<|>|=)?([^\s]+)$/;

function parseSafeNonNegativeInt(raw: string): number | null {
  if (!VALID_NUMERIC_IDENT_REGEX.test(raw)) return null;
  const num = Number(raw);
  if (!Number.isSafeInteger(num) || num < 0) return null;
  return num;
}

export function parseSemVer(version: string): ParsedSemVer | null {
  if (typeof version !== 'string') return null;
  if (version !== version.trim() || version.length === 0) return null;

  const match = SEMVER_REGEX.exec(version);
  if (!match) return null;

  const major = parseSafeNonNegativeInt(match[1]);
  const minor = parseSafeNonNegativeInt(match[2]);
  const patch = parseSafeNonNegativeInt(match[3]);
  if (major === null || minor === null || patch === null) return null;

  const prerelease: (number | string)[] = [];
  if (match[4]) {
    const parts = match[4].split('.');
    for (const part of parts) {
      if (NUMERIC_IDENT_REGEX.test(part)) {
        const num = parseSafeNonNegativeInt(part);
        if (num === null) return null; // Rejects leading zeros (e.g. -01) and overflow
        prerelease.push(num);
      } else {
        prerelease.push(part);
      }
    }
  }

  return { major, minor, patch, prerelease };
}

export function isValidSemVer(version: string): boolean {
  return parseSemVer(version) !== null;
}

export function compareSemVer(a: ParsedSemVer, b: ParsedSemVer): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;

  // Release version > prerelease version
  if (a.prerelease.length === 0 && b.prerelease.length === 0) return 0;
  if (a.prerelease.length === 0) return 1;
  if (b.prerelease.length === 0) return -1;

  const len = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const pa = a.prerelease[i];
    const pb = b.prerelease[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    if (pa === pb) continue;

    const aNum = typeof pa === 'number';
    const bNum = typeof pb === 'number';
    if (aNum && bNum) return pa < pb ? -1 : 1;
    if (aNum) return -1;
    if (bNum) return 1;
    return String(pa) < String(pb) ? -1 : 1;
  }
  return 0;
}

interface RangeComparator {
  readonly op: '<' | '<=' | '>' | '>=' | '=';
  readonly target: ParsedSemVer;
}

function expandToken(token: string): RangeComparator[] | null {
  if (token === '*') {
    return [
      {
        op: '>=',
        target: { major: 0, minor: 0, patch: 0, prerelease: [] },
      },
    ];
  }

  if (token.startsWith('^')) {
    const base = parseSemVer(token.slice(1));
    if (!base) return null;

    let upper: ParsedSemVer;
    if (base.major > 0) {
      if (!Number.isSafeInteger(base.major + 1)) return null;
      upper = { major: base.major + 1, minor: 0, patch: 0, prerelease: [] };
    } else if (base.minor > 0) {
      if (!Number.isSafeInteger(base.minor + 1)) return null;
      upper = { major: 0, minor: base.minor + 1, patch: 0, prerelease: [] };
    } else {
      if (!Number.isSafeInteger(base.patch + 1)) return null;
      upper = { major: 0, minor: 0, patch: base.patch + 1, prerelease: [] };
    }

    return [
      { op: '>=', target: base },
      { op: '<', target: upper },
    ];
  }

  if (token.startsWith('~')) {
    const base = parseSemVer(token.slice(1));
    if (!base) return null;
    if (!Number.isSafeInteger(base.minor + 1)) return null;

    const upper: ParsedSemVer = {
      major: base.major,
      minor: base.minor + 1,
      patch: 0,
      prerelease: [],
    };
    return [
      { op: '>=', target: base },
      { op: '<', target: upper },
    ];
  }

  const match = COMPARATOR_REGEX.exec(token);
  if (!match) return null;

  const op = (match[1] ?? '=') as RangeComparator['op'];
  const parsed = parseSemVer(match[2]);
  if (!parsed) return null;

  return [{ op, target: parsed }];
}

function parseRange(range: string): RangeComparator[][] | null {
  if (typeof range !== 'string') return null;
  const trimmed = range.trim();
  if (!trimmed) return null;

  const orClauses = trimmed.split('||').map((c) => c.trim());
  if (orClauses.some((c) => !c)) return null;

  const parsedOr: RangeComparator[][] = [];
  for (const clause of orClauses) {
    const tokens = clause.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return null;

    const andComparators: RangeComparator[] = [];
    for (const token of tokens) {
      const expanded = expandToken(token);
      if (!expanded) return null;
      andComparators.push(...expanded);
    }
    parsedOr.push(andComparators);
  }

  return parsedOr;
}

export function isValidSemVerRange(range: string): boolean {
  return parseRange(range) !== null;
}

function matchesComparator(version: ParsedSemVer, comp: RangeComparator): boolean {
  const cmp = compareSemVer(version, comp.target);
  switch (comp.op) {
    case '=':
      return cmp === 0;
    case '>':
      return cmp > 0;
    case '>=':
      return cmp >= 0;
    case '<':
      return cmp < 0;
    case '<=':
      return cmp <= 0;
  }
}

function matchesAndSet(
  version: ParsedSemVer,
  andSet: readonly RangeComparator[],
): boolean {
  if (!andSet.every((comp) => matchesComparator(version, comp))) {
    return false;
  }

  // SemVer range prerelease rule: a prerelease version only matches an AND set
  // if at least one comparator in that set has a prerelease on the same [major, minor, patch].
  if (version.prerelease.length > 0) {
    const hasMatchingPrereleaseTuple = andSet.some(
      (comp) =>
        comp.target.prerelease.length > 0 &&
        comp.target.major === version.major &&
        comp.target.minor === version.minor &&
        comp.target.patch === version.patch,
    );
    if (!hasMatchingPrereleaseTuple) {
      return false;
    }
  }

  return true;
}

export function satisfiesSemVerRange(version: string, range: string): boolean {
  const parsedVersion = parseSemVer(version);
  const parsedRange = parseRange(range);
  if (!parsedVersion || !parsedRange) return false;

  return parsedRange.some((andSet) => matchesAndSet(parsedVersion, andSet));
}
