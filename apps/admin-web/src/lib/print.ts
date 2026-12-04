export function openPrintDocument(title: string, bodyHtml: string, dir: 'rtl' | 'ltr' = 'rtl') {
  if (typeof window === 'undefined') return;
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;

  win.document.open();
  win.document.write(`<!doctype html>
<html lang="${dir === 'rtl' ? 'ar' : 'en'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap');
    * { box-sizing: border-box; }
    body {
      font-family: 'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif;
      color: #222824;
      background: #ffffff;
      margin: 0;
      padding: 32px;
      line-height: 1.5;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      border: 1px solid #E0E3DD;
      border-radius: 6px;
      padding: 28px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #204D3B;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .brand h1 {
      margin: 0;
      font-size: 18px;
      color: #204D3B;
    }
    .brand p {
      margin: 2px 0 0;
      font-size: 12px;
      color: #687169;
    }
    .doc-meta {
      text-align: end;
      font-size: 12px;
      color: #687169;
    }
    .doc-meta strong {
      display: block;
      font-size: 15px;
      color: #222824;
      margin-bottom: 2px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 18px;
      background: #F7F7F3;
      border: 1px solid #E0E3DD;
      border-radius: 4px;
      padding: 12px 14px;
      margin-bottom: 18px;
      font-size: 13px;
    }
    .info-item span {
      color: #687169;
      font-size: 11px;
      display: block;
    }
    .info-item strong {
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
      font-size: 13px;
    }
    th, td {
      border: 1px solid #E0E3DD;
      padding: 8px 10px;
      text-align: start;
    }
    th {
      background: #F7F7F3;
      color: #204D3B;
      font-size: 12px;
      font-weight: 600;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #E9F0EA;
      border: 1px solid #204D3B33;
      border-radius: 4px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 600;
      color: #204D3B;
      margin-bottom: 24px;
    }
    .signatures {
      display: flex;
      justify-content: space-between;
      margin-top: 32px;
      padding-top: 16px;
      border-top: 1px dashed #E0E3DD;
      font-size: 12px;
      color: #687169;
    }
    .sig-box {
      width: 200px;
      text-align: center;
    }
    .sig-line {
      margin-top: 28px;
      border-top: 1px solid #687169;
      padding-top: 4px;
    }
    @media print {
      body { padding: 0; }
      .sheet { border: none; padding: 12px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${bodyHtml}
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
  win.document.close();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function printPaymentReceipt(params: {
  schoolName: string;
  studentName: string;
  classroomLabel?: string;
  invoiceTitle: string;
  totalAmount: number;
  totalPaid: number;
  remaining: number;
  paymentAmount: number;
  paymentMethodLabel: string;
  paidAt: string;
  receiptId: string;
}) {
  const html = `
    <div class="header">
      <div class="brand">
        <h1>${escapeHtml(params.schoolName)}</h1>
        <p>الإدارة المالية وشؤون الطلاب</p>
      </div>
      <div class="doc-meta">
        <strong>إيصال سداد رسوم</strong>
        <span class="mono">#${escapeHtml(params.receiptId.slice(-8).toUpperCase())}</span>
        <div>التاريخ: <span class="mono">${escapeHtml(params.paidAt)}</span></div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-item">
        <span>اسم الطالب</span>
        <strong>${escapeHtml(params.studentName)}</strong>
      </div>
      <div class="info-item">
        <span>الفصل الدراسي</span>
        <strong>${escapeHtml(params.classroomLabel || '—')}</strong>
      </div>
      <div class="info-item">
        <span>بيان الفاتورة</span>
        <strong>${escapeHtml(params.invoiceTitle)}</strong>
      </div>
      <div class="info-item">
        <span>طريقة الدفع</span>
        <strong>${escapeHtml(params.paymentMethodLabel)}</strong>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>البيان</th>
          <th>المبلغ</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>إجمالي قيمة الفاتورة</td>
          <td class="mono">${params.totalAmount.toLocaleString()}</td>
        </tr>
        <tr>
          <td><strong>المبلغ المسدد في هذا الإيصال</strong></td>
          <td class="mono"><strong>${params.paymentAmount.toLocaleString()}</strong></td>
        </tr>
        <tr>
          <td>إجمالي المدفوع حتى تاريخه</td>
          <td class="mono">${params.totalPaid.toLocaleString()}</td>
        </tr>
        <tr>
          <td>المتبقي على الفاتورة</td>
          <td class="mono">${params.remaining.toLocaleString()}</td>
        </tr>
      </tbody>
    </table>

    <div class="summary-row">
      <span>حالة السداد</span>
      <span>${params.remaining <= 0 ? 'مسددة بالكامل ✓' : `متبقي ${params.remaining.toLocaleString()}`}</span>
    </div>

    <div class="signatures">
      <div class="sig-box">
        <div>المستلم / المحاسب</div>
        <div class="sig-line">التوقيع والختم</div>
      </div>
      <div class="sig-box">
        <div>ولي الأمر</div>
        <div class="sig-line">الاسم والتوقيع</div>
      </div>
    </div>
  `;

  openPrintDocument(`إيصال سداد - ${params.studentName}`, html, 'rtl');
}

export function printStudentReportCard(params: {
  schoolName: string;
  studentName: string;
  academicCode: string;
  classroomLabel: string;
  grades: { subjectName: string; term: string; score: string; maxScore: string }[];
}) {
  const totalScore = params.grades.reduce((s, g) => s + Number(g.score), 0);
  const totalMax = params.grades.reduce((s, g) => s + Number(g.maxScore || 0), 0);
  const overallPct = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0;

  const rowsHtml = params.grades
    .map((g) => {
      const pct = Math.round((Number(g.score) / Number(g.maxScore || 1)) * 100);
      return `
        <tr>
          <td>${escapeHtml(g.subjectName)}</td>
          <td>${escapeHtml(g.term)}</td>
          <td class="mono">${escapeHtml(String(g.score))} / ${escapeHtml(String(g.maxScore))}</td>
          <td class="mono">${pct}%</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div class="header">
      <div class="brand">
        <h1>${escapeHtml(params.schoolName)}</h1>
        <p>الشؤون التعليمية والاختبارات</p>
      </div>
      <div class="doc-meta">
        <strong>كشف درجات الطالب</strong>
        <div>التاريخ: <span class="mono">${new Date().toISOString().slice(0, 10)}</span></div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-item">
        <span>اسم الطالب</span>
        <strong>${escapeHtml(params.studentName)}</strong>
      </div>
      <div class="info-item">
        <span>الرقم الأكاديمي</span>
        <strong class="mono">${escapeHtml(params.academicCode)}</strong>
      </div>
      <div class="info-item">
        <span>الفصل الدراسي</span>
        <strong>${escapeHtml(params.classroomLabel)}</strong>
      </div>
      <div class="info-item">
        <span>عدد المواد المرصودة</span>
        <strong class="mono">${params.grades.length}</strong>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>المادة</th>
          <th>الفترة / الاختبار</th>
          <th>الدرجة</th>
          <th>النسبة</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="summary-row">
      <span>المجموع العام: <span class="mono">${totalScore} / ${totalMax}</span></span>
      <span>المعدل العام: <span class="mono">${overallPct}%</span></span>
    </div>

    <div class="signatures">
      <div class="sig-box">
        <div>مسؤول الاختبارات</div>
        <div class="sig-line">التوقيع</div>
      </div>
      <div class="sig-box">
        <div>مدير المدرسة</div>
        <div class="sig-line">الختم والاعتماد</div>
      </div>
    </div>
  `;

  openPrintDocument(`كشف درجات - ${params.studentName}`, html, 'rtl');
}
