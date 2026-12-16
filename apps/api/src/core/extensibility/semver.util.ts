export interface ParsedSemVer {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly (number | string)[];
}

const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

const COMPARATOR_REGEX = /^(<=|>=|<|>|=)?\s*(.+)$/;

export function parseSemVer(version: string): ParsedSemVer | null {
  if (typeof version !== 'string') return null;
  const trimmed = version.trim();
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const prerelease = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];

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
      upper = { major: base.major + 1, minor: 0, patch: 0, prerelease: [] };
    } else if (base.minor > 0) {
      upper = { major: 0, minor: base.minor + 1, patch: 0, prerelease: [] };
    } else {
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

export function satisfiesSemVerRange(version: string, range: string): boolean {
  const parsedVersion = parseSemVer(version);
  const parsedRange = parseRange(range);
  if (!parsedVersion || !parsedRange) return false;

  return parsedRange.some((andSet) =>
    andSet.every((comp) => matchesComparator(parsedVersion, comp)),
  );
}
