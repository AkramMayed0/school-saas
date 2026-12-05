export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 500;
const MAX_COLUMNS = 64;
const MAX_CELL_LENGTH = 2_000;
const MAX_WORKBOOK_BYTES = 12 * 1024 * 1024;
const MAX_WORKBOOK_ENTRIES = 128;

export function validateImportRows(rows: string[][], includesHeader = false) {
  if (rows.length > MAX_IMPORT_ROWS + Number(includesHeader)
    || rows.some((row) => row.length > MAX_COLUMNS || row.some((cell) => cell.length > MAX_CELL_LENGTH))) {
    throw new Error('Import exceeds the row, column or cell size limit');
  }
}

export async function validateWorkbook(file: File) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Workbook is too large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const word = (offset: number) => view.getUint16(offset, true);
  const number = (offset: number) => view.getUint32(offset, true);
  const invalid = () => new Error('Invalid or unsupported workbook archive');
  const decoder = new TextDecoder();
  let end = bytes.length - 22;
  const earliest = Math.max(0, end - 65_535);
  while (end >= earliest && (number(end) !== 0x06054b50 || end + 22 + word(end + 20) !== bytes.length)) end--;
  if (end < earliest || word(end + 4) || word(end + 6)) throw invalid();
  const entries = word(end + 10);
  let cursor = number(end + 16);
  const directoryStart = cursor;
  if (!entries || entries > MAX_WORKBOOK_ENTRIES || word(end + 8) !== entries
    || cursor + number(end + 12) !== end) throw invalid();
  let expanded = 0;
  const names = new Set<string>();

  for (let entry = 0; entry < entries; entry++) {
    if (cursor + 46 > end || number(cursor) !== 0x02014b50) throw invalid();
    const method = word(cursor + 10);
    const compressed = number(cursor + 20);
    const size = number(cursor + 24);
    const nameLength = word(cursor + 28);
    const local = number(cursor + 42);
    const nameStart = cursor + 46;
    cursor = nameStart + nameLength + word(cursor + 30) + word(cursor + 32);
    if (cursor > end || local + 30 > directoryStart || number(local) !== 0x04034b50
      || (word(local + 6) & 1) || word(local + 8) !== method) throw invalid();
    const start = local + 30 + word(local + 26) + word(local + 28);
    if (start + compressed > directoryStart || ![0, 8].includes(method)) throw invalid();
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    const localName = decoder.decode(bytes.subarray(local + 30, local + 30 + word(local + 26)));
    if (!name || name !== localName || names.has(name) || name.split('/').includes('..')) throw invalid();
    names.add(name);
    expanded += size;
    if (expanded > MAX_WORKBOOK_BYTES) throw new Error('Expanded workbook exceeds 12 MiB');

    const sheet = /^xl\/worksheets\/[^/]+\.xml$/i.test(name);
    const input = bytes.slice(start, start + compressed);
    let xml = '';
    if (method === 0) {
      if (compressed !== size) throw invalid();
      if (sheet) xml = decoder.decode(input);
    } else {
      const reader = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      let remaining = size;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          remaining -= value.byteLength;
          if (remaining < 0) throw invalid();
          if (sheet) xml += decoder.decode(value, { stream: true });
        }
        if (remaining !== 0) throw invalid();
        if (sheet) xml += decoder.decode();
      } finally {
        await reader.cancel();
      }
    }
    if (!sheet) continue;
    if (/<(?:[\w.-]+:)?f(?:\s|\/?>)/i.test(xml)) {
      throw new Error('Use values instead of formulas in the workbook');
    }
    let cells = 0;
    let rows = 0;
    for (const match of xml.matchAll(/<(?:[\w.-]+:)?(c|row)\b([^>]*)>/g)) {
      const reference = /\br\s*=\s*["']([A-Z]*)(\d+)["']/i.exec(match[2]);
      const column = [...(reference?.[1].toUpperCase() ?? '')]
        .reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0);
      if ((match[1] === 'c' && ++cells > (MAX_IMPORT_ROWS + 1) * MAX_COLUMNS)
        || (match[1] === 'row' && ++rows > MAX_IMPORT_ROWS + 1)
        || column > MAX_COLUMNS || Number(reference?.[2] ?? 0) > MAX_IMPORT_ROWS + 1) {
        throw new Error('Workbook exceeds the row or column limit');
      }
    }
  }
  if (cursor !== end || !names.has('[Content_Types].xml')) throw invalid();
}
