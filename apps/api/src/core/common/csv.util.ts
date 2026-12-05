/**
 * Neutralizes spreadsheet formula injection (CSV Injection) on untrusted cell values.
 * Prefixes `'` before `=`, `+`, `-`, `@`, `\t`, `\r` (including after leading whitespace).
 */
export function sanitizeCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  const str = String(value ?? '');
  const trimmedLeading = str.replace(/^[\s\u00A0]+/, '');
  const needsPrefix =
    /^[=+\-@\t\r\n]/.test(str) || /^[=+\-@]/.test(trimmedLeading);
  const safe = needsPrefix ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Serializes headers and rows as a UTF-8 BOM CSV string.
 */
export function serializeCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): string {
  const BOM = '\uFEFF';
  return (
    BOM +
    [headers, ...rows]
      .map((row) => row.map((v) => sanitizeCsvCell(v)).join(','))
      .join('\r\n')
  );
}
