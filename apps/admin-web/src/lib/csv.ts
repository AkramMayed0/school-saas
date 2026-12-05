/**
 * Neutralizes spreadsheet formula injection (CSV Injection) on untrusted cell values.
 */
function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  const trimmedLeading = str.replace(/^[\s\u00A0]+/, '');
  const needsPrefix =
    /^[=+\-@\t\r\n]/.test(str) || /^[=+\-@]/.test(trimmedLeading);
  const safe = needsPrefix ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Downloads an array of rows as a UTF-8 BOM CSV file (Excel-safe for Arabic).
 */
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
) {
  const BOM = '\uFEFF';
  const csv =
    BOM +
    [headers, ...rows]
      .map((row) => row.map((v) => sanitizeCsvCell(v)).join(','))
      .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
