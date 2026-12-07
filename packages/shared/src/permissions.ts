export interface PermissionNode {
  key: string;
  labelAr: string;
  labelEn: string;
  descriptionAr?: string;
}

export interface PermissionGroup {
  key: string;
  labelAr: string;
  labelEn: string;
  moduleKey?: string;
  permissions: PermissionNode[];
}

export const PERMISSION_TREE: PermissionGroup[] = [
  {
    key: 'overview',
    labelAr: 'لوحة التحكم والتقارير',
    labelEn: 'Overview & Dashboard',
    permissions: [
      { key: 'overview.view', labelAr: 'عرض الإحصائيات والتنبيهات', labelEn: 'View Overview & Alerts' },
      { key: 'dashboard_layout.manage', labelAr: 'تخصيص تخطيط اللوحة', labelEn: 'Customize Dashboard Layout' },
    ],
  },
  {
    key: 'students',
    labelAr: 'شؤون الطلاب',
    labelEn: 'Student Affairs',
    permissions: [
      { key: 'students.view', labelAr: 'عرض ملفات الطلاب', labelEn: 'View Students' },
      { key: 'students.create', labelAr: 'إضافة وتسجيل الطلاب', labelEn: 'Create & Register Students' },
      { key: 'students.edit', labelAr: 'تعديل بيانات وحالة الطالب', labelEn: 'Edit Students & Status' },
      { key: 'students.import', labelAr: 'الاستيراد الجماعي للطلاب', labelEn: 'Bulk Import Students' },
      { key: 'students.export', labelAr: 'تصدير بيانات الطلاب', labelEn: 'Export Students' },
    ],
  },
  {
    key: 'parents',
    labelAr: 'أولياء الأمور',
    labelEn: 'Parents',
    permissions: [
      { key: 'parents.view', labelAr: 'عرض أولياء الأمور', labelEn: 'View Parents' },
      { key: 'parents.manage', labelAr: 'إدارة حسابات وكلمات مرور أولياء الأمور', labelEn: 'Manage Parents' },
    ],
  },
  {
    key: 'staff',
    labelAr: 'الكادر والأدوار',
    labelEn: 'Staff & Roles',
    permissions: [
      { key: 'staff.view', labelAr: 'عرض الموظفين', labelEn: 'View Staff' },
      { key: 'staff.manage', labelAr: 'إضافة وتعديل الموظفين', labelEn: 'Manage Staff' },
      { key: 'roles.manage', labelAr: 'إدارة الأدوار وشجرة الصلاحيات', labelEn: 'Manage Roles & Permissions' },
    ],
  },
  {
    key: 'academic',
    labelAr: 'الهيكل الأكاديمي والجداول',
    labelEn: 'Academic Structure & Timetable',
    permissions: [
      { key: 'academic.view', labelAr: 'عرض السنوات والصفوف والفصول والمواد', labelEn: 'View Academic Structure' },
      { key: 'academic.manage', labelAr: 'تعديل السنوات والصفوف والفصول والمواد', labelEn: 'Manage Academic Structure' },
      { key: 'timetable.view', labelAr: 'عرض الجدول الدراسي', labelEn: 'View Timetable' },
      { key: 'timetable.manage', labelAr: 'تعديل وتبديل حصص الجدول', labelEn: 'Manage Timetable' },
    ],
  },
  {
    key: 'attendance',
    labelAr: 'الحضور والسلوك',
    labelEn: 'Attendance & Behavior',
    moduleKey: 'ATTENDANCE',
    permissions: [
      { key: 'attendance.view', labelAr: 'عرض سجل الحضور والغياب', labelEn: 'View Attendance' },
      { key: 'attendance.record', labelAr: 'رصد الحضور اليومي', labelEn: 'Record Attendance' },
      { key: 'attendance.behavior', labelAr: 'تسجيل ملاحظات السلوك', labelEn: 'Record Behavior Notes' },
    ],
  },
  {
    key: 'homework',
    labelAr: 'الواجبات والدرجات والشهادات',
    labelEn: 'Homework, Grades & Certificates',
    moduleKey: 'HOMEWORK',
    permissions: [
      { key: 'homework.view', labelAr: 'عرض الواجبات', labelEn: 'View Homework' },
      { key: 'homework.manage', labelAr: 'إنشاء وتعديل وتصحيح الواجبات', labelEn: 'Manage & Grade Homework' },
      { key: 'grades.view', labelAr: 'عرض الدرجات والشهادات', labelEn: 'View Grades & Certificates' },
      { key: 'grades.manage', labelAr: 'رصد وتعديل درجات الاختبارات', labelEn: 'Manage Exam Grades' },
      { key: 'grades.config', labelAr: 'إعدادات سياسة الدرجات والشهادات', labelEn: 'Configure Grading Policy' },
    ],
  },
  {
    key: 'groups',
    labelAr: 'المجموعات والقنوات',
    labelEn: 'Groups & Channels',
    moduleKey: 'GROUPS',
    permissions: [
      { key: 'groups.view', labelAr: 'عرض المجموعات والمنشورات', labelEn: 'View Groups & Posts' },
      { key: 'groups.post', labelAr: 'النشر والتعليق في المجموعات', labelEn: 'Post & Comment in Groups' },
      { key: 'groups.manage', labelAr: 'إنشاء وإدارة المجموعات والأعضاء', labelEn: 'Manage Groups & Members' },
    ],
  },
  {
    key: 'communication',
    labelAr: 'التواصل والإشعارات',
    labelEn: 'Communication',
    moduleKey: 'COMMUNICATION',
    permissions: [
      { key: 'communication.use', labelAr: 'استخدام المحادثات الفورية والإشعارات', labelEn: 'Use Direct Messaging' },
    ],
  },
  {
    key: 'transport',
    labelAr: 'النقل المدرسي',
    labelEn: 'Transport',
    moduleKey: 'TRANSPORT',
    permissions: [
      { key: 'transport.view', labelAr: 'عرض الحافلات والرحلات', labelEn: 'View Buses & Events' },
      { key: 'transport.manage', labelAr: 'إدارة الحافلات وتعيين الطلاب', labelEn: 'Manage Buses & Assignments' },
      { key: 'transport.events', labelAr: 'تسجيل صعود ونزول الطلاب', labelEn: 'Record Bus Trip Events' },
    ],
  },
  {
    key: 'finance',
    labelAr: 'المالية والرسوم',
    labelEn: 'Finance & Fees',
    moduleKey: 'FINANCE',
    permissions: [
      { key: 'finance.view', labelAr: 'عرض الفواتير والمديونيات', labelEn: 'View Invoices & Balances' },
      { key: 'finance.invoices.manage', labelAr: 'إنشاء وتعديل وحذف الفواتير', labelEn: 'Manage Invoices' },
      { key: 'finance.payments.record', labelAr: 'تسجيل الدفعات والسندات', labelEn: 'Record Payments' },
    ],
  },
  {
    key: 'settings',
    labelAr: 'الإعدادات والتدقيق',
    labelEn: 'Settings & Audit',
    permissions: [
      { key: 'custom_fields.manage', labelAr: 'إدارة الحقول المخصصة', labelEn: 'Manage Custom Fields' },
      { key: 'audit_logs.view', labelAr: 'عرض سجل التدقيق', labelEn: 'View Audit Logs' },
    ],
  },
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_TREE.flatMap((g) =>
  g.permissions.map((p) => p.key),
);

export interface DefaultRoleTemplate {
  key: string;
  nameAr: string;
  nameEn: string;
  description: string;
  color: string;
  parentKey: string | null;
  legacyStaffRole?: 'SCHOOL_ADMIN' | 'VICE_PRINCIPAL' | 'SUPERVISOR' | 'TEACHER';
  permissions: string[];
}

export const DEFAULT_ROLE_TEMPLATES: DefaultRoleTemplate[] = [
  {
    key: 'SCHOOL_ADMIN',
    nameAr: 'مدير المدرسة',
    nameEn: 'School Admin',
    description: 'صلاحيات كاملة على جميع أقسام المدرسة وإعداداتها',
    color: '#4F46E5',
    parentKey: null,
    legacyStaffRole: 'SCHOOL_ADMIN',
    permissions: [...ALL_PERMISSION_KEYS],
  },
  {
    key: 'VICE_PRINCIPAL',
    nameAr: 'وكيل المدرسة',
    nameEn: 'Vice Principal',
    description: 'إدارة شاملة للعمليات اليومية والأكاديمية والمالية',
    color: '#0EA5E9',
    parentKey: 'SCHOOL_ADMIN',
    legacyStaffRole: 'VICE_PRINCIPAL',
    permissions: [...ALL_PERMISSION_KEYS],
  },
  {
    key: 'STUDENT_AFFAIRS',
    nameAr: 'شؤون الطلاب',
    nameEn: 'Student Affairs',
    description: 'تسجيل الطلاب، الملفات، أولياء الأمور، الشهادات، ومتابعة الغياب',
    color: '#10B981',
    parentKey: 'VICE_PRINCIPAL',
    permissions: [
      'overview.view',
      'students.view',
      'students.create',
      'students.edit',
      'students.import',
      'students.export',
      'parents.view',
      'parents.manage',
      'academic.view',
      'timetable.view',
      'attendance.view',
      'grades.view',
      'groups.view',
      'groups.post',
      'communication.use',
      'transport.view',
    ],
  },
  {
    key: 'SECRETARY',
    nameAr: 'سكرتير / سكرتيرة',
    nameEn: 'Secretary',
    description: 'الاستقبال، البيانات الأساسية، الجداول، التواصل، والمجموعات',
    color: '#8B5CF6',
    parentKey: 'VICE_PRINCIPAL',
    permissions: [
      'overview.view',
      'students.view',
      'students.create',
      'parents.view',
      'academic.view',
      'timetable.view',
      'attendance.view',
      'groups.view',
      'groups.post',
      'communication.use',
    ],
  },
  {
    key: 'ACCOUNTANT',
    nameAr: 'المالي / المحاسب',
    nameEn: 'Accountant',
    description: 'إدارة الفواتير، الأقساط، تسجيل الدفعات، ومتابعة المديونيات',
    color: '#F59E0B',
    parentKey: 'VICE_PRINCIPAL',
    permissions: [
      'overview.view',
      'students.view',
      'parents.view',
      'finance.view',
      'finance.invoices.manage',
      'finance.payments.record',
      'transport.view',
      'communication.use',
    ],
  },
  {
    key: 'SUPERVISOR',
    nameAr: 'المشرف التربوي',
    nameEn: 'Supervisor',
    description: 'الإشراف على الصفوف والفصول والحضور والسلوك والجداول',
    color: '#EC4899',
    parentKey: 'VICE_PRINCIPAL',
    legacyStaffRole: 'SUPERVISOR',
    permissions: [
      'overview.view',
      'students.view',
      'parents.view',
      'academic.view',
      'timetable.view',
      'timetable.manage',
      'attendance.view',
      'attendance.record',
      'attendance.behavior',
      'homework.view',
      'grades.view',
      'groups.view',
      'groups.post',
      'groups.manage',
      'communication.use',
      'transport.view',
      'transport.events',
    ],
  },
  {
    key: 'TEACHER',
    nameAr: 'المعلم',
    nameEn: 'Teacher',
    description: 'الحضور، الواجبات، الدرجات، المجموعات، والتواصل مع أولياء الأمور',
    color: '#06B6D4',
    parentKey: 'SUPERVISOR',
    legacyStaffRole: 'TEACHER',
    permissions: [
      'students.view',
      'academic.view',
      'timetable.view',
      'attendance.view',
      'attendance.record',
      'attendance.behavior',
      'homework.view',
      'homework.manage',
      'grades.view',
      'grades.manage',
      'groups.view',
      'groups.post',
      'communication.use',
    ],
  },
];
