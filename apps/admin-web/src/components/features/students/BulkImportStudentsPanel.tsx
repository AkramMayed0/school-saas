'use client';

import { useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import { Button, ErrorBanner, Select, Surface } from '@/components/ui';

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
  const [rawText, setRawText] = useState('');
  const [classroomId, setClassroomId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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

  function downloadTemplate() {
    exportToCsv(
      'students-template.csv',
      ['الاسم الكامل', 'الرقم الأكاديمي (اختياري)', 'تاريخ الميلاد', 'المنطقة', 'السكن', 'جوال ولي الأمر', 'جوال الطالب'],
      [
        ['يوسف أحمد السالم', '', '2014-05-12', 'النرجس', 'شارع الأمير فيصل', '0501234567', ''],
        ['ليان خالد الحربي', '', '2015-08-20', 'الياسمين', 'حي الياسمين مربع 4', '0559876543', ''],
      ],
    );
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('الاسم') && !l.toLowerCase().startsWith('full'));
      setRawText(lines.join('\n'));
    };
    reader.readAsText(file);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setLoading(true);
    setError('');
    try {
      const students = lines.map((line) => {
        const [fullName, academicCode, birthDate, district, address, guardianPhone, studentPhone] =
          line.split(/[,;\t]/).map((s) => s.trim());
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
      const res = await apiFetch<{
        students: typeof resultRows;
        skipped: typeof skippedRows;
      }>('/school-admin/students/bulk', {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ students }),
      });
      setResultRows(res.students);
      setSkippedRows(res.skipped || []);
      setRawText('');
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import students');
    } finally {
      setLoading(false);
    }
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
                ? 'فقط اكتب اسم كل طالب في سطر (أو ارفع ملف CSV) وسيتم تخطي المكررين تلقائياً'
                : 'Enter one student name per line (or upload CSV); duplicates are skipped safely'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={downloadTemplate}>
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تحميل قالب Excel/CSV' : 'Download CSV Template'}</span>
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

      <form onSubmit={handleImport} className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-academic-border bg-academic-bg hover:bg-academic-selected text-[12px] font-medium cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
            <span>{isAr ? 'رفع ملف CSV' : 'Choose CSV file'}</span>
            <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
          </label>
          <span className="text-[11px] text-academic-muted">
            {isAr ? 'أو اكتب الأسماء مباشرة (اسم في كل سطر):' : 'Or type one name per line:'}
          </span>
        </div>

        <textarea
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={isAr ? 'يوسف أحمد السالم\nليان خالد الحربي' : 'Yusuf Ahmed\nLayan Khalid'}
          className="w-full rounded-[4px] border border-academic-border bg-academic-surface p-2.5 text-[12px] text-academic-text focus:border-academic-primary focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-56">
            <Select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
              <option value="">{isAr ? 'بدون فصل محدد' : 'No classroom'}</option>
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.name} — {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" disabled={loading}>
            {loading
              ? isAr
                ? 'جاري الاستيراد...'
                : 'Importing...'
              : isAr
                ? 'استيراد وتوليد الأكواد'
                : 'Import & Generate Codes'}
          </Button>
        </div>
      </form>

      {skippedRows.length > 0 && (
        <div className="p-2.5 rounded-[4px] border border-academic-accent/40 bg-[#F7F3EA] text-[12px] text-[#846E3E]">
          <p className="font-semibold mb-1">
            {isAr
              ? `تم تخطي ${skippedRows.length} طالب لأنهم مسجلون مسبقاً:`
              : `Skipped ${skippedRows.length} duplicate(s):`}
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
          <div className="overflow-x-auto">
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
          </div>
        </div>
      )}
    </Surface>
  );
}
