'use client';

import { useId, useState } from 'react';
import { Download, Eye, Upload, X } from 'lucide-react';
import { API_URL, apiFetch, getSession } from '@/lib/api';
import { Locale } from '@/lib/design-tokens';
import { Button, ErrorBanner, Select, Surface } from '@/components/ui';
import { MAX_IMPORT_BYTES, validateImportRows, validateWorkbook } from '@/lib/student-import-limits';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === '\n' && !inQuotes) {
      cells.push(current.trim());
      if (cells.some(Boolean)) rows.push(cells);
      cells = [];
      current = '';
    } else if ((ch === ',' || ch === ';' || ch === '\t') && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (inQuotes) throw new Error('Unclosed quoted cell');
  cells.push(current.trim());
  if (cells.some(Boolean)) rows.push(cells);
  return rows;
}

function toEditableCsv(rows: string[][]) {
  return rows.map((row) =>
    row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','),
  ).join('\n');
}

const CORE_KEYS = new Set([
  'fullName',
  'academicCode',
  'birthDate',
  'district',
  'address',
  'guardianPhone',
  'studentPhone',
]);

export function BulkImportStudentsPanel({
  schoolId,
  classrooms,
  locale,
  onImported,
  onClose,
}: {
  schoolId: string;
  classrooms: { id: string; name: string; grade: { name: string } }[];
  locale: Locale;
  onImported: () => Promise<void>;
  onClose?: () => void;
}) {
  const isAr = locale === 'ar';
  const formId = useId();
  const [rawText, setRawText] = useState('');
  const [headerKeys, setHeaderKeys] = useState<string[] | null>(null);
  const [classroomId, setClassroomId] = useState('');
  const [loading, setLoading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [reading, setReading] = useState(false);
  const [mode, setMode] = useState<'skip_invalid' | 'all_or_nothing'>('skip_invalid');
  const [credentialsVisible, setCredentialsVisible] = useState(false);
  const busy = reading || previewing || loading;
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{
    batchId: string;
    previewSignature: string;
    totalRows: number;
    validCount: number;
    duplicateCount: number;
    invalidCount: number;
    rows: {
      rowNumber: number;
      fullName: string;
      academicCode?: string;
      status: 'VALID' | 'DUPLICATE' | 'INVALID';
      reason?: string;
    }[];
    errorsCsv: string | null;
  } | null>(null);
  const cannotConfirm = busy || !preview?.validCount ||
    (mode === 'all_or_nothing' && Boolean(preview.invalidCount || preview.duplicateCount));
  const [resultRows, setResultRows] = useState<
    {
      fullName: string;
      academicCode: string;
      username: string;
      temporaryPassword: string;
      parentInviteCode: string;
    }[]
  >([]);
  const [skippedRows, setSkippedRows] = useState<
    { fullName: string; academicCode?: string; reason: string }[]
  >([]);

  async function downloadTemplate() {
    setError('');
    try {
      const session = getSession();
      const res = await fetch(`${API_URL}/school-admin/students/import-template`, {
        headers: {
          ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
          'x-school-id': schoolId,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'students-import-template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download template');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');
    setPreview(null);
    setHeaderKeys(null);
    setRawText('');
    if (!/\.(csv|txt|xlsx)$/i.test(file.name)) {
      setError(isAr ? 'اختر ملف CSV أو XLSX' : 'Choose a CSV or XLSX file');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      setError(isAr ? 'حجم الملف يتجاوز الحد الأقصى (2 ميجابايت)' : 'File exceeds 2 MB limit');
      return;
    }
    setReading(true);
    try {
      let rows: string[][];
      if (/\.xlsx$/i.test(file.name)) {
        await validateWorkbook(file);
        const { readSheet } = await import('read-excel-file/browser');
        const worksheet = await readSheet(file, 1, { parseNumber: (value) => value });
        rows = worksheet.map((row) => row.map((cell) => {
          if (cell instanceof Date) return cell.toISOString().slice(0, 10);
          return String(cell ?? '').trim();
        })).filter((row) => row.some(Boolean));
      } else {
        rows = parseCsv((await file.text()).replace(/^\uFEFF/, ''));
      }
      validateImportRows(rows, true);
      if (rows.length === 0) return;
      const firstCells = rows[0];
      const extractedKeys = firstCells.map((cell) => {
        const match = cell.match(/\[([a-zA-Z0-9_]+)\]\s*$/);
        return match ? match[1] : '';
      });
      if (extractedKeys.some(Boolean)) {
        const keys = extractedKeys.filter(Boolean);
        if (new Set(keys).size !== keys.length) {
          setError(isAr ? 'يحتوي الملف على أعمدة مكررة' : 'File contains duplicate column keys');
          return;
        }
        setHeaderKeys(extractedKeys);
        setRawText(toEditableCsv(rows.slice(1)));
      } else if (
        firstCells[0]?.startsWith('الاسم') ||
        firstCells[0]?.toLowerCase().startsWith('full')
      ) {
        setHeaderKeys(null);
        setRawText(toEditableCsv(rows.slice(1)));
      } else {
        setHeaderKeys(null);
        setRawText(toEditableCsv(rows));
      }
    } catch {
      setError(isAr ? 'تعذّرت قراءة ملف الاستيراد' : 'Could not read the import file');
    } finally {
      setReading(false);
    }
  }

  function buildStudentPayload() {
    const rows = parseCsv(rawText);
    validateImportRows(rows);
    return rows.map((cells) => {
      if (headerKeys && headerKeys.length > 0) {
        const item: Record<string, unknown> = {
          classroomId: classroomId || undefined,
        };
        const customFields: Record<string, unknown> = Object.create(null);
        headerKeys.forEach((key, idx) => {
          const val = cells[idx] ?? '';
          if (!key || !val) return;
          if (CORE_KEYS.has(key)) {
            item[key] = val;
          } else {
            customFields[key] = val;
          }
        });
        if (Object.keys(customFields).length > 0) {
          item.customFields = customFields;
        }
        return item;
      }

      const [fullName, academicCode, birthDate, district, address, guardianPhone, studentPhone] =
        cells;
      return {
        fullName,
        academicCode: academicCode || undefined,
        birthDate: birthDate || undefined,
        district: district || undefined,
        address: address || undefined,
        guardianPhone: guardianPhone || undefined,
        studentPhone: studentPhone || undefined,
        classroomId: classroomId || undefined,
      };
    });
  }

  async function handlePreview() {
    setError('');
    setPreview(null);
    let students: ReturnType<typeof buildStudentPayload>;
    try {
      students = buildStudentPayload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid input');
      return;
    }
    if (students.length === 0) return;

    setPreviewing(true);
    try {
      const res = await apiFetch<NonNullable<typeof preview>>(
        '/school-admin/students/bulk-preview',
        {
          method: 'POST',
          schoolId,
          body: JSON.stringify({ students, mode }),
        },
      );
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (cannotConfirm || !preview) return;
    let students: ReturnType<typeof buildStudentPayload>;
    try {
      students = buildStudentPayload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid input');
      return;
    }
    if (students.length === 0) return;

    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        students: typeof resultRows;
        skipped: typeof skippedRows;
      }>('/school-admin/students/bulk', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          students, mode, batchId: preview.batchId, previewSignature: preview.previewSignature,
        }),
      });
      setCredentialsVisible(false);
      setResultRows(res.students);
      setSkippedRows(res.skipped || []);
      setPreview(null);
      setRawText('');
      setHeaderKeys(null);
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import students');
    } finally {
      setLoading(false);
    }
  }

  function downloadErrorReport() {
    if (!preview?.errorsCsv) return;
    const blob = new Blob([preview.errorsCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'import-errors.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Surface className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-academic-border pb-2.5">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
          <div>
            <h3 className="text-[13px] font-semibold">
              {isAr ? 'استيراد طلاب دفعة واحدة' : 'Bulk Import Students'}
            </h3>
            <p className="text-[11px] text-academic-muted">
              {isAr
                ? 'حمّل القالب، ثم ارفع ملف CSV أو XLSX للمعاينة قبل الاعتماد (500 طالب / 2 ميجابايت)'
                : 'Download the template, then upload CSV or XLSX and preview before confirming (500 rows / 2 MB).'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={downloadTemplate}>
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تحميل القالب الديناميكي' : 'Download Dynamic Template'}</span>
          </Button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-academic-muted hover:text-academic-text"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} />

      <form id={formId} onSubmit={handleImport} className="space-y-2.5">
        <h4 className="text-sm font-semibold">{isAr ? '١. اختيار الملف وتحديد الأعمدة' : '1. Select a file and check the mapping'}</h4>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-[12px] font-medium cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
            <span>{isAr ? 'رفع ملف CSV أو XLSX' : 'Choose CSV or XLSX file'}</span>
            <input type="file" accept=".csv,.txt,.xlsx" onChange={handleFileUpload} disabled={busy} className="hidden" />
          </label>
          <span className="text-[11px] text-academic-muted">
            {isAr ? 'أو اكتب الأسماء مباشرة (اسم في كل سطر):' : 'Or type one name per line:'}
          </span>
        </div>

        <textarea
          rows={3}
          value={rawText}
          disabled={busy}
          onChange={(e) => {
            setRawText(e.target.value);
            setPreview(null);
          }}
          placeholder={isAr ? 'يوسف أحمد السالم\nليان خالد الحربي' : 'Yusuf Ahmed\nLayan Khalid'}
          className="w-full rounded-[4px] border border-academic-border bg-academic-surface p-2.5 text-[12px] text-academic-text focus:border-academic-primary focus:outline-none"
        />
        {headerKeys && (
          <p className="break-words text-xs text-academic-muted">
            {isAr ? 'الأعمدة المطابقة' : 'Mapped columns'} {' · '} {headerKeys.filter(Boolean).join('، ')}
          </p>
        )}
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold">{isAr ? '٢. طريقة الاستيراد والتحقق' : '2. Choose an import mode and validate'}</legend>
          <Select aria-label={isAr ? 'طريقة الاستيراد' : 'Import mode'} value={mode} disabled={busy} onChange={(e) => {
            setMode(e.target.value === 'all_or_nothing' ? 'all_or_nothing' : 'skip_invalid');
            setPreview(null);
          }}>
            <option value="skip_invalid">{isAr ? 'استيراد السجلات الصالحة فقط' : 'Skip invalid and duplicate rows'}</option>
            <option value="all_or_nothing">{isAr ? 'استيراد الدفعة كاملة أو إلغاؤها' : 'All or nothing'}</option>
          </Select>
          <p className="text-xs text-academic-muted">
            {mode === 'all_or_nothing'
              ? (isAr ? 'إذا تعذر تسجيل أي طالب، لن تحفظ الدفعة.' : 'If any row cannot be imported, the entire batch is rolled back.')
              : (isAr ? 'تُحفظ السجلات الصالحة ويمكن تصحيح باقي الصفوف وإعادة رفعها.' : 'Valid rows are saved. Correct the remaining rows and upload them again.')}
          </p>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-56">
            <Select value={classroomId} disabled={busy} onChange={(e) => {
              setClassroomId(e.target.value);
              setPreview(null);
            }}>
              <option value="">{isAr ? 'بدون فصل محدد' : 'No classroom'}</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={handlePreview}>
            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {previewing
                ? isAr ? 'جاري الفحص...' : 'Validating...'
                : isAr ? 'معاينة وفحص' : 'Preview & Validate'}
            </span>
          </Button>
        </div>
      </form>

      {preview && (
        <div role="region" aria-label={isAr ? 'نتائج التحقق' : 'Validation results'} className="p-3 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2">
          <h4 className="text-sm font-semibold">{isAr ? '٣. مراجعة النتائج قبل الاعتماد' : '3. Review before confirming'}</h4>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap gap-3">
              <span>{isAr ? `الإجمالي: ${preview.totalRows}` : `Total: ${preview.totalRows}`}</span>
              <span className="text-emerald-700 font-semibold">
                {isAr ? `صالح: ${preview.validCount}` : `Valid: ${preview.validCount}`}
              </span>
              <span className="text-amber-700">
                {isAr ? `مكرر: ${preview.duplicateCount}` : `Duplicate: ${preview.duplicateCount}`}
              </span>
              <span className="text-red-700">
                {isAr ? `غير صالح: ${preview.invalidCount}` : `Invalid: ${preview.invalidCount}`}
              </span>
            </div>
            {preview.errorsCsv && (
              <Button type="button" size="sm" variant="secondary" onClick={downloadErrorReport}>
                <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isAr ? 'تحميل تقرير الأخطاء' : 'Download Error Report'}</span>
              </Button>
            )}
          </div>
          {preview.validCount > 0 && (
            <ul className="space-y-1 text-xs">
              {preview.rows.filter((row) => row.status === 'VALID').slice(0, 5).map((row) => (
                <li key={row.rowNumber}>{row.rowNumber}. {row.fullName}{row.academicCode && ' · ' + row.academicCode}</li>
              ))}
            </ul>
          )}
          {preview.rows.some((r) => r.status !== 'VALID') && (
            <div className="max-h-36 overflow-y-auto text-[11px] space-y-1">
              {preview.rows
                .filter((r) => r.status !== 'VALID')
                .map((r) => (
                  <p key={r.rowNumber} className="text-red-700">
                    #{r.rowNumber} {r.fullName} {r.academicCode ? `(${r.academicCode})` : ''} — {r.reason}
                  </p>
                ))}
            </div>
          )}
          <div className="flex justify-end border-t border-academic-border pt-2">
            <Button type="submit" form={formId} size="sm" disabled={cannotConfirm}>
              {loading ? (isAr ? 'جاري الاستيراد…' : 'Importing…') : (isAr ? 'تأكيد الاستيراد وتوليد الأكواد' : 'Confirm Import & Generate Codes')}
            </Button>
          </div>
        </div>
      )}

      {skippedRows.length > 0 && (
        <div className="p-2.5 rounded-[4px] border border-academic-accent/40 bg-[#F7F3EA] text-[12px] text-[#846E3E]">
          <p className="font-semibold mb-1">
            {isAr
              ? `تم تخطي ${skippedRows.length} طالب:`
              : `Skipped ${skippedRows.length} row(s):`}
          </p>
          {skippedRows.map((s, idx) => (
            <p key={idx} className="text-[11px]">
              • {s.fullName} {s.academicCode ? `(${s.academicCode})` : ''} — {s.reason}
            </p>
          ))}
        </div>
      )}

      {resultRows.length > 0 && (
        <div className="pt-2 border-t border-academic-border">
          <p className="text-[12px] font-semibold text-academic-primary mb-2">
            {isAr
              ? `تم استيراد ${resultRows.length} طالب بنجاح — احفظ بيانات الدخول والأكواد:`
              : `Imported ${resultRows.length} students — save credentials:`}
          </p>
          <Button type="button" variant="secondary" size="sm" aria-expanded={credentialsVisible} onClick={() => setCredentialsVisible(!credentialsVisible)}>
            {credentialsVisible ? (isAr ? 'إخفاء بيانات الدخول' : 'Hide credentials') : (isAr ? 'إظهار بيانات الدخول' : 'Reveal credentials')}
          </Button>
          {credentialsVisible && <div className="overflow-x-auto">
            <table className="w-full text-[12px] text-start border-collapse">
              <thead>
                <tr className="border-b border-academic-border bg-academic-bg text-academic-muted">
                  <th className="py-1.5 px-2 text-start">{isAr ? 'الطالب' : 'Name'}</th>
                  <th className="py-1.5 px-2 text-start">{isAr ? 'المستخدم' : 'Username'}</th>
                  <th className="py-1.5 px-2 text-start">{isAr ? 'كلمة المرور' : 'Password'}</th>
                  <th className="py-1.5 px-2 text-start">{isAr ? 'كود ولي الأمر' : 'Parent Code'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-academic-border">
                {resultRows.map((r) => (
                  <tr key={r.username}>
                    <td className="py-1.5 px-2 font-medium">{r.fullName}</td>
                    <td className="py-1.5 px-2 font-mono">{r.username}</td>
                    <td className="py-1.5 px-2 font-mono">{r.temporaryPassword}</td>
                    <td className="py-1.5 px-2 font-mono text-academic-primary font-semibold">
                      {r.parentInviteCode}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </div>
      )}
    </Surface>
  );
}
