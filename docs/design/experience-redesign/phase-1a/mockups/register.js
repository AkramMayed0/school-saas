'use strict';

const params = new URLSearchParams(location.search);
const selectedLayout = ['a', 'b', 'c', 'd'].includes(params.get('layout')) ? params.get('layout') : 'b';
const adaptive = selectedLayout === 'd';
const locale = params.get('lang') === 'en' ? 'en' : 'ar';
const rtl = locale === 'ar';
const t = (ar, en) => rtl ? ar : en;
const layouts = {
  a: t('السجل المدمج', 'Compact Register'),
  b: t('مساحة العمل الأكاديمية', 'Balanced Academic Workspace'),
  c: t('مساحة العمليات', 'Operations Workspace'),
  d: t('مساحة العمل الأكاديمية المرنة', 'Adaptive Academic Workspace'),
};
document.documentElement.lang = locale;
document.documentElement.dir = rtl ? 'rtl' : 'ltr';
document.body.classList.add('layout-' + selectedLayout);
document.title = layouts[selectedLayout] + ' | ' + t('دليل الطلاب', 'Student Directory');

// Synthetic review fixture shared by every layout and locale. No application access.
const students = [
  ['ST-1042', 'مريم العتيبي', 'Maryam Al-Otaibi', 4, 'A', 'active', true, 'science'],
  ['ST-1048', 'عمر القحطاني', 'Omar Al-Qahtani', 4, 'A', 'active', false, 'arts'],
  ['ST-1051', 'ليان الحربي', 'Layan Al-Harbi', 4, 'B', 'active', true, ''],
  ['ST-1056', 'يوسف الشريف', 'Yousef Al-Sharif', 5, 'A', 'active', true, 'science'],
  ['ST-1060', 'نورة الغامدي', 'Noura Al-Ghamdi', 5, 'A', 'active', false, 'arts'],
  ['ST-1064', 'عبدالله الزهراني', 'Abdullah Al-Zahrani', 5, 'B', 'active', true, ''],
  ['ST-1072', 'سارة المالكي', 'Sarah Al-Malki', 6, 'A', 'transferred', true, 'science'],
  ['ST-1078', 'راشد الدوسري', 'Rashid Al-Dosari', 6, 'B', 'graduated', false, 'arts'],
  ['ST-1081', 'دانة الشمري', 'Dana Al-Shammari', 4, 'B', 'active', true, 'science'],
  ['ST-1083', 'فهد السبيعي', 'Fahad Al-Subaie', 5, 'B', 'active', true, 'arts'],
  ['ST-1086', 'هيا المطيري', 'Haya Al-Mutairi', 6, 'A', 'active', false, ''],
  ['ST-1090', 'خالد العنزي', 'Khalid Al-Enezi', 6, 'B', 'active', true, 'arts'],
];
const statuses = { active: t('نشط', 'Active'), transferred: t('منقول', 'Transferred'), graduated: t('متخرج', 'Graduated') };
const subjects = { science: t('علوم', 'Science'), arts: t('فنون', 'Arts'), '': '—' };
const gradeLabel = (grade) => t('الصف ' + grade, 'Grade ' + grade);
const roomLabel = (grade, section) => grade + (rtl ? ' / ' + (section === 'A' ? 'أ' : 'ب') : ' / ' + section);
const cols = {
  id: t('الرقم الأكاديمي', 'Academic ID'), grade: t('الصف / الفصل', 'Grade / class'),
  status: t('الحالة', 'Status'), parent: t('ربط ولي الأمر', 'Parent link'), focus: t('النشاط المفضل', 'Activity preference'),
};
const scenarios = { ready: t('نتائج', 'Results'), loading: t('تحميل', 'Loading'), empty: t('سجل فارغ', 'Empty'), none: t('لا نتائج', 'No results'), error: t('خطأ', 'Error') };
const state = { grade: '', room: '', status: '', focus: '', queue: '', q: '', page: 1, scenario: params.get('state') || 'ready' };
const chosen = new Set();
const hidden = new Set();
let combineIdentity = adaptive;
const columnKeys = () => Object.keys(cols).filter(key => !hidden.has(key) && (key !== 'id' || !combineIdentity));
const pageSize = 8;
const $ = (id) => document.getElementById(id);
const option = (value, label) => '<option value="' + value + '">' + label + '</option>';
const button = (text, action, clazz = 'secondary') => '<button type="button" class="' + clazz + '" data-action="' + action + '">' + text + '</button>';
const link = (layout, lang) => '?layout=' + layout + '&lang=' + lang;

$('review').innerHTML = '<nav aria-label="' + t('بدائل التصميم', 'Design alternatives') + '">' + Object.entries(layouts).map(([key, name]) =>
  '<a href="' + link(key, locale) + '"' + (key === selectedLayout ? ' aria-current="page"' : '') + '>' + key.toUpperCase() + ' · ' + name + '</a>').join('') + '</nav>' +
  '<label class="review-state">' + t('معاينة الحالة', 'Preview state') + ' <select id="scenario" class="control">' +
  Object.entries(scenarios).map(([key, name]) => option(key, name)).join('') + '</select></label>' +
  '<nav aria-label="' + t('اللغة', 'Language') + '"><a href="' + link(selectedLayout, 'ar') + '"' + (rtl ? ' aria-current="page"' : '') + '>العربية</a><a href="' + link(selectedLayout, 'en') + '"' + (!rtl ? ' aria-current="page"' : '') + '>English</a></nav>';

const actionMenu = '<details><summary>' + t('إجراءات الدليل', 'Directory actions') + '</summary><div class="popover">' +
  button(t('استيراد ملف', 'Import file'), 'import', 'quiet') + button(t('تصدير النتائج', 'Export results'), 'export', 'quiet') +
  button(t('اكتمال البيانات', 'Data completeness'), 'completeness', 'quiet') + '</div></details>';
const actionStrip = selectedLayout === 'a' ? actionMenu : [
  button(t('استيراد', 'Import'), 'import'), button(t('تصدير النتائج', 'Export results'), 'export'),
  button(t('اكتمال البيانات', 'Data completeness'), 'completeness', 'quiet'),
].join('');
const queue = selectedLayout !== 'c' ? '' : '<aside class="queue" aria-label="' + t('متابعة السجلات', 'Record follow-up') + '"><h2>' + t('متابعة السجلات', 'Record follow-up') + '</h2><p>' + t('اختر مجموعة عمل في الدليل.', 'Choose a working set in the directory.') + '</p><div class="queue-links">' +
  [['all', t('جميع الطلاب', 'All students'), students.length], ['missing', t('نشاط غير مسجل', 'Activity missing'), students.filter(row => !row[7]).length],
    ['parent', t('ولي أمر غير مرتبط', 'Parent unlinked'), students.filter(row => !row[6]).length]]
    .map(([key, label, count]) => '<button type="button" data-queue="' + key + '" aria-pressed="' + (key === 'all') + '">' + label + '<b>' + count + '</b></button>').join('') +
  '</div></aside>';
const quickViews = adaptive ? '<div class="quick-views"><div class="quick-switch" role="group" aria-label="' + t('عروض سريعة', 'Quick views') + '">' +
  [['all', t('جميع الطلاب', 'All students')], ['parent', t('ولي أمر غير مرتبط', 'Unlinked parents')], ['missing', t('نشاط غير مسجل', 'Missing activity')]]
    .map(([key, label]) => '<button type="button" data-queue="' + key + '" aria-pressed="' + (key === 'all') + '">' + label + '</button>').join('') +
  '</div><details class="follow-up"><summary>' + t('متابعة السجلات', 'Record follow-up') + '</summary><div class="follow-body"><div><strong>' +
  t('بيانات الطلاب التي تحتاج إلى متابعة', 'Records that need follow-up') + '</strong><p>' +
  t('استخدم العروض السريعة لمراجعة ربط ولي الأمر أو النشاط المفضل غير المسجل ضمن نطاقك.', 'Use the quick views to review parent-link status or a missing activity preference within your scope.') +
  '</p></div>' + button(t('فتح تقرير اكتمال البيانات', 'Open completeness report'), 'completeness') + '</div></details></div>' : '';
const activityFilter = '<label><span class="sr">' + cols.focus + '</span><select id="focus" class="control">' + option('', t('النشاط المفضل', 'Activity preference')) +
  option('science', subjects.science) + option('arts', subjects.arts) + option('missing', t('نشاط غير مسجل', 'Activity missing')) + '</select></label>';
const extraFilters = adaptive ? '<details class="extra-filters"><summary>' + t('حقول إضافية', 'Additional fields') + '</summary><div class="popover">' + activityFilter + '</div></details>' : activityFilter;
const densityTools = adaptive ? '<div class="density-tools" role="group" aria-label="' + t('كثافة الجدول', 'Table density') + '">' +
  '<button type="button" data-density="compact" aria-pressed="false">' + t('مدمج', 'Compact') + '</button>' +
  '<button type="button" data-density="comfortable" aria-pressed="true">' + t('مريح', 'Comfortable') + '</button></div>' : '';

$('workspace').innerHTML = '<aside class="shell" aria-label="' + t('سياق المدرسة', 'School context') + '"><div class="school"><span class="crest" aria-hidden="true">' + t('ر', 'R') + '</span><div>' + t('مدارس الروابي', 'Al Rawabi School') + '<small>' + t('إدارة المدرسة', 'School administration') + '</small></div></div><ul>' +
  [t('نظرة عامة', 'Overview'), t('الطلاب', 'Students'), t('المعلمون', 'Staff'), t('الفصول', 'Classes'), t('الإعدادات', 'Settings')]
    .map((text, index) => '<li' + (index === 1 ? ' class="current" aria-current="page"' : '') + '>' + text + '</li>').join('') +
  '</ul></aside><main><header class="page-title"><div><h1>' + t('دليل الطلاب', 'Student Directory') + '</h1><p>' +
  t('ابحث عن الطلاب وتابع تسجيلهم وبياناتهم المدرسية.', 'Find students and review their enrollment records.') +
  '</p></div><div class="actions">' + actionStrip + button(t('＋ تسجيل طالب', '＋ Enroll student'), 'enroll', 'primary') +
  '</div></header><div class="operation-grid">' + queue + quickViews + '<section class="register" aria-label="' + t('سجل الطلاب', 'Student register') + '">' +
  '<div class="filter-set"><div class="filter-line"><label class="search"><span class="sr">' + t('البحث عن طالب', 'Search students') + '</span><input class="control" id="search" type="search" placeholder="' +
  t('ابحث بالاسم أو الرقم الأكاديمي', 'Search by name or academic ID') + '"></label>' +
  '<label><span class="sr">' + t('الصف', 'Grade') + '</span><select id="grade" class="control">' + option('', t('كل الصفوف', 'All grades')) + [4, 5, 6].map(value => option(value, gradeLabel(value))).join('') + '</select></label>' +
  '<label><span class="sr">' + t('الفصل', 'Classroom') + '</span><select id="room" class="control"></select></label>' +
  '<label><span class="sr">' + t('الحالة', 'Status') + '</span><select id="status" class="control">' + option('', t('كل الحالات', 'All statuses')) +
  Object.entries(statuses).map(([key, name]) => option(key, name)).join('') + '</select></label>' +
  extraFilters + '</div><div id="chips" class="chips"></div></div>' +
  '<div class="record-head"><div id="results" class="result" role="status"></div><div class="record-tools">' + densityTools + '<details><summary>' + t('الأعمدة', 'Columns') + '</summary><div class="popover">' +
  (adaptive ? '<label><input id="combine-identity" type="checkbox" checked>' + t('الرقم أسفل الاسم', 'ID under student name') + '</label>' : '') +
  Object.entries(cols).map(([key, label]) => '<label><input type="checkbox" data-column="' + key + '" checked>' + label + '</label>').join('') +
  '</div></details></div></div><div id="selection" class="selection" hidden></div><div id="records"></div></section></div></main>';

function rooms() {
  $('room').innerHTML = option('', t('كل الفصول', 'All classes')) +
    [4, 5, 6].filter(grade => !state.grade || Number(state.grade) === grade).flatMap(grade =>
      ['A', 'B'].map(section => option(grade + section, roomLabel(grade, section)))).join('');
  $('room').value = state.room;
}
function reset() {
  Object.assign(state, { grade: '', room: '', status: '', focus: '', queue: '', q: '', page: 1, scenario: 'ready' });
  for (const key of ['grade', 'status', 'focus', 'search']) $(key).value = '';
  $('scenario').value = 'ready';
  chosen.clear();
  rooms();
  render();
}
function parentStatus(linked) {
  return '<span class="parent-status' + (linked ? '' : ' pending') + '">' + (linked ? t('مرتبط', 'Linked') : t('غير مرتبط', 'Unlinked')) + '</span>';
}
function row(student) {
  const [id, ar, en, grade, section, status, linked, focus] = student;
  const name = rtl ? ar : en;
  const cells = {
    id: '<bdi class="record-id" dir="ltr">' + id + '</bdi>',
    grade: '<bdi>' + roomLabel(grade, section) + '</bdi>',
    status: '<span class="status ' + status + '">' + statuses[status] + '</span>',
    parent: parentStatus(linked),
    focus: subjects[focus],
  };
  return '<tr' + (chosen.has(id) ? ' class="is-selected"' : '') + '><td class="select-cell"><input type="checkbox" data-row-select="' + id +
    '" aria-label="' + t('تحديد ', 'Select ') + name + '"' + (chosen.has(id) ? ' checked' : '') + '></td><td><button class="record-name" type="button" data-record="' + id +
    '"><bdi>' + name + '</bdi></button>' +
    (combineIdentity && !hidden.has('id') ? '<span class="combined-id">' + cells.id + '</span>' : '') +
    '<span class="mobile-meta">' + (combineIdentity || hidden.has('id') ? '' : '<bdi dir="ltr">' + id + '</bdi> · ') + '<bdi>' + roomLabel(grade, section) + '</bdi> · ' + statuses[status] + '</span></td>' +
    columnKeys().map(key => '<td class="xs-hidden">' + cells[key] + '</td>').join('') +
    '<td><button class="row-action secondary" type="button" data-row-menu="' + id + '" aria-label="' + t('إجراءات ', 'Actions for ') + name + '">⋯</button></td></tr>';
}
function records() {
  const term = state.q.trim().toLocaleLowerCase();
  return students.filter(([id, ar, en, grade, section, status, linked, focus]) =>
    (!term || [id, ar, en].some(value => value.toLocaleLowerCase().includes(term))) &&
    (!state.grade || Number(state.grade) === grade) && (!state.room || state.room === grade + section) &&
    (!state.status || state.status === status) && (!state.focus || (state.focus === 'missing' ? !focus : state.focus === focus)) &&
    (state.queue !== 'parent' || !linked));
}
function render() {
  const filters = [['q', state.q], ['grade', state.grade && gradeLabel(state.grade)],
    ['room', state.room && roomLabel(state.room[0], state.room[1])], ['status', statuses[state.status]],
    ['focus', state.focus === 'missing' ? t('نشاط غير مسجل', 'Activity missing') : subjects[state.focus] === '—' ? '' : subjects[state.focus]],
    ['queue', state.queue === 'parent' ? t('ولي أمر غير مرتبط', 'Parent unlinked') : '']].filter(([, value]) => value);
  // User search text is rendered via textContent, never via HTML interpolation.
  $('chips').replaceChildren();
  for (const [key, label] of filters) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'chip';
    control.textContent = label + ' ×';
    control.dataset.remove = key;
    control.setAttribute('aria-label', t('إزالة عامل التصفية ', 'Remove filter ') + label);
    $('chips').append(control);
  }
  if (filters.length) $('chips').insertAdjacentHTML('beforeend', button(t('مسح التصفية', 'Clear filters'), 'clear', 'quiet clear'));
  else $('chips').textContent = t('كل الطلاب ضمن نطاق صلاحيتك', 'All students in your authorized scope');
  document.querySelectorAll('[data-queue]').forEach(control => {
    const current = state.queue || (state.focus === 'missing' ? 'missing' : 'all');
    control.setAttribute('aria-pressed', String(control.dataset.queue === current));
  });
  const matching = state.scenario === 'empty' || state.scenario === 'none' ? [] : records();
  const start = (state.page - 1) * pageSize;
  const visible = matching.slice(start, start + pageSize);
  $('results').textContent = state.scenario === 'loading' ? t('جارٍ تحميل الطلاب…', 'Loading students…') :
    state.scenario === 'error' ? t('النتائج غير متاحة', 'Results unavailable') :
      matching.length + t(' طالب', matching.length === 1 ? ' student' : ' students');
  $('selection').hidden = chosen.size === 0;
  $('selection').innerHTML = chosen.size ? '<strong>' + chosen.size + t(' محددون في هذه الصفحة', ' selected on this page') +
    '</strong>' + button(t('مسح التحديد', 'Clear selection'), 'unselect', 'quiet') : '';
  if (!visible.length || state.scenario === 'error' || state.scenario === 'loading') {
    const states = {
      error: [t('تعذّر تحميل الطلاب', 'Could not load students'), t('حُفظت عوامل التصفية. حاول مرة أخرى.', 'Your filters are preserved. Try again.'), button(t('إعادة المحاولة', 'Retry'), 'retry')],
      loading: [t('جارٍ تحميل الطلاب', 'Loading students'), t('جارٍ جلب السجلات المطابقة.', 'Retrieving matching records.'), ''],
      empty: [t('لا توجد سجلات طلاب بعد', 'No student records yet'), t('ابدأ بتسجيل طالب أو استيراد ملف.', 'Enroll a student or import a file to begin.'), button(t('تسجيل طالب', 'Enroll student'), 'enroll', 'primary')],
      none: [t('لا توجد نتائج مطابقة', 'No matching students'), t('جرّب تغيير البحث أو مسح التصفية.', 'Change the search or clear your filters.'), button(t('مسح التصفية', 'Clear filters'), 'clear')],
    };
    const [heading, note, action] = states[state.scenario] || states.none;
    $('records').innerHTML = '<div class="state-panel"' + (state.scenario === 'error' ? ' role="alert"' : '') + '><h2>' + heading + '</h2><p>' + note + '</p>' + action + '</div>';
    return;
  }
  $('records').innerHTML = '<div class="spread" tabindex="0" role="region" aria-label="' + t('نتائج دليل الطلاب', 'Student results') + '"><table><thead><tr><th class="select-cell" scope="col"><input id="select-page" type="checkbox" aria-label="' +
    t('تحديد الطلاب الظاهرين في الصفحة', 'Select visible students on this page') + '"></th><th scope="col">' + t('اسم الطالب', 'Student name') + '</th>' +
    columnKeys().map(key => '<th scope="col" class="xs-hidden">' + cols[key] + '</th>').join('') +
    '<th scope="col"><span class="sr">' + t('إجراءات', 'Actions') + '</span></th></tr></thead><tbody>' + visible.map(row).join('') + '</tbody></table></div>' +
    '<nav class="pager" aria-label="' + t('صفحات دليل الطلاب', 'Student pages') + '"><span><bdi>' + (start + 1) + '–' + (start + visible.length) + '</bdi>' +
    t(' من ', ' of ') + matching.length + '</span><div class="pager-nav"><button type="button" data-action="prev"' + (state.page <= 1 ? ' disabled' : '') + '>' +
    t('السابق', 'Previous') + '</button><strong aria-current="page"><bdi dir="ltr">' + state.page + ' / ' + Math.ceil(matching.length / pageSize) + '</bdi></strong><button type="button" data-action="next"' +
    (start + pageSize >= matching.length ? ' disabled' : '') + '>' + t('التالي', 'Next') + '</button></div></nav>';
  const pick = $('select-page');
  pick.checked = visible.every(([id]) => chosen.has(id));
  pick.indeterminate = !pick.checked && chosen.size > 0;
}

function disclose(title, description) {
  const dialog = $('explain');
  dialog.innerHTML = '<h2 id="explain-title"></h2><p></p><form method="dialog"><button autofocus>' + t('إغلاق', 'Close') + '</button></form>';
  dialog.setAttribute('aria-labelledby', 'explain-title');
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = description;
  dialog.showModal();
}
const notes = {
  enroll: [t('تسجيل طالب', 'Enroll student'), t('يفتح نموذج التسجيل الحالي بعد الموافقة على التنفيذ.', 'This entry point would open the existing enrollment workflow.')],
  import: [t('استيراد ملف', 'Import file'), t('يبقى معالج CSV وXLSX الحالي بخطوات المعاينة والتأكيد.', 'This entry point retains the current CSV and XLSX wizard with signed preview and confirmation.')],
  export: [t('تصدير النتائج', 'Export results'), t('التصدير يخص كل النتائج المطابقة المصرح بها، وليس التحديد في هذه الصفحة.', 'The audited export follows the authorized matching filters. Page selection does not define export scope.')],
  completeness: [t('اكتمال البيانات', 'Data completeness'), t('يعرض التقرير الحالي الحقول المسموح بها وخيارات تصفية القيم الناقصة.', 'The existing report shows authorized fields and offers a missing-value filter.')],
};
function restoreRenderedFocus(target) {
  if (target?.dataset.rowSelect) document.querySelector('[data-row-select="' + target.dataset.rowSelect + '"]')?.focus();
  else if (target?.id === 'select-page') $('select-page')?.focus();
  else if (target?.dataset.action === 'prev' || target?.dataset.action === 'next') {
    const control = document.querySelector('[data-action="' + target.dataset.action + '"]:not(:disabled)');
    (control || document.querySelector('.spread'))?.focus();
  }
}
document.addEventListener('input', (event) => {
  if (event.target.id !== 'search') return;
  state.q = event.target.value;
  state.page = 1;
  chosen.clear();
  render();
});
document.addEventListener('change', (event) => {
  const target = event.target;
  const key = target.id;
  if (['grade', 'room', 'status', 'focus', 'scenario'].includes(key)) {
    state[key] = target.value;
    if (key === 'grade') { state.room = ''; rooms(); }
    if (key === 'focus') {
      state.queue = '';
      if (adaptive) {
        const disclosure = target.closest('details');
        disclosure.open = false;
        disclosure.querySelector('summary').focus();
      }
    }
    state.page = 1;
    chosen.clear();
  } else if (key === 'combine-identity') {
    combineIdentity = target.checked;
  } else if (target.dataset.column) {
    if (target.checked) hidden.delete(target.dataset.column); else hidden.add(target.dataset.column);
  } else if (target.dataset.rowSelect) {
    if (target.checked) chosen.add(target.dataset.rowSelect); else chosen.delete(target.dataset.rowSelect);
  } else if (key === 'select-page') {
    chosen.clear();
    if (target.checked) records().slice((state.page - 1) * pageSize, state.page * pageSize).forEach(([id]) => chosen.add(id));
  } else return;
  render();
  restoreRenderedFocus(target);
});
document.addEventListener('click', (event) => {
  if (adaptive) {
    document.querySelectorAll('.extra-filters[open], .record-tools details[open]').forEach(disclosure => {
      if (!disclosure.contains(event.target)) disclosure.open = false;
    });
  }
  const control = event.target.closest('button');
  if (!control) return;
  const { action, record, rowMenu, remove, queue: queueFilter } = control.dataset;
  if (control.dataset.density) {
    document.body.classList.toggle('density-compact', control.dataset.density === 'compact');
    document.querySelectorAll('[data-density]').forEach(item => {
      item.setAttribute('aria-pressed', String(item === control));
    });
    return;
  }
  if (notes[action]) { disclose(...notes[action]); return; }
  if (record || rowMenu) {
    const student = students.find(([id]) => id === (record || rowMenu));
    const name = student[rtl ? 1 : 2];
    disclose(rowMenu ? t('إجراءات الطالب', 'Student actions') : name, t(
      'في النسخة المعتمدة يفتح هذا الإجراء سجل الطالب الحالي بحسب صلاحيات المستخدم.',
      'The approved entry point would open the existing student record, subject to server permissions.',
    ));
    if (rowMenu) {
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'primary';
      open.textContent = t('فتح سجل ', 'Open record for ') + name;
      open.addEventListener('click', () => {
        $('explain-title').textContent = name;
        $('explain').querySelector('p').textContent = t('معاينة تصميم لسجل الطالب الحالي.', 'Design handoff to the existing student record.');
        open.nextElementSibling.focus();
        open.remove();
      });
      $('explain').querySelector('form').prepend(open);
      open.focus();
    }
    return;
  }
  if (action === 'clear') { reset(); $('search').focus(); return; }
  if (action === 'retry') { state.scenario = 'ready'; $('scenario').value = 'ready'; }
  else if (action === 'unselect') chosen.clear();
  else if (action === 'prev' || action === 'next') { state.page += action === 'next' ? 1 : -1; chosen.clear(); }
  else if (remove) {
    state[remove] = '';
    if (remove === 'grade') { state.room = ''; rooms(); }
    const input = $(remove === 'q' ? 'search' : remove);
    if (input) input.value = '';
    state.page = 1;
    chosen.clear();
  } else if (queueFilter) {
    state.focus = queueFilter === 'missing' ? 'missing' : '';
    state.queue = queueFilter === 'parent' ? 'parent' : '';
    $('focus').value = state.focus;
    state.page = 1;
    chosen.clear();
  } else return;
  render();
  restoreRenderedFocus(control);
  if (remove) $('search').focus();
  if (action === 'retry') document.querySelector('.spread')?.focus();
  if (action === 'unselect') $('select-page')?.focus();
});
if (adaptive) document.addEventListener('keydown', (event) => {
  const disclosure = event.target.closest('.extra-filters[open], .record-tools details[open]');
  if (event.key === 'Escape' && disclosure) {
    disclosure.open = false;
    disclosure.querySelector('summary').focus();
  }
});
$('scenario').value = state.scenario;
for (const [id, label] of [
  ['grade', t('الصف', 'Grade')], ['room', t('الفصل', 'Classroom')],
  ['status', t('الحالة', 'Status')], ['focus', cols.focus],
]) $(id).setAttribute('aria-label', label);
rooms();
render();
