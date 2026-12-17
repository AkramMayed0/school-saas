import {
  ModuleKey,
  PLATFORM_CORE_VERSION,
  SectorManifest,
} from '@school-saas/shared';

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const prop of Object.values(value as Record<string, unknown>)) {
      deepFreeze(prop);
    }
  }
  return value;
}

const RAW_SECTOR_MANIFESTS: readonly SectorManifest[] = [
  {
    sectorId: 'SEC-01-TENANTS',
    kind: 'CORE',
    version: '1.0.0',
    dependencies: {
      required: [],
    },
    capabilities: [
      { key: 'tenants.school_management', allowedOrganizations: ['SCHOOL'] },
      { key: 'tenants.module_catalog', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-02-RBAC',
    kind: 'CORE',
    version: '1.0.0',
    dependencies: {
      required: [{ sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' }],
    },
    capabilities: [
      { key: 'rbac.roles_permissions', allowedOrganizations: ['SCHOOL'] },
      { key: 'rbac.audit_log', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'roles.manage', descriptionAr: 'إدارة الأدوار وشجرة الصلاحيات' },
      { key: 'audit_logs.view', descriptionAr: 'عرض سجل التدقيق' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  // Temporary compatibility manifest for SchoolAdminModule (core/school-admin).
  // Blueprint ownership: academic.*/timetable.* -> SEC-04, students.*/parents.* -> SEC-05.
  // Splitting SchoolAdminModule into standalone SEC-04/SEC-05 manifests requires owner approval.
  {
    sectorId: 'SEC-03-SCHOOL-ADMIN',
    kind: 'CORE',
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'school_admin.overview', allowedOrganizations: ['SCHOOL'] },
      { key: 'school_admin.academic_structure', allowedOrganizations: ['SCHOOL'] },
      { key: 'school_admin.student_affairs', allowedOrganizations: ['SCHOOL'] },
      { key: 'school_admin.staff_directory', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'overview.view', descriptionAr: 'عرض الإحصائيات والتنبيهات' },
      { key: 'dashboard_layout.manage', descriptionAr: 'تخصيص تخطيط اللوحة' },
      { key: 'students.view', descriptionAr: 'عرض ملفات الطلاب' },
      { key: 'students.create', descriptionAr: 'إضافة وتسجيل الطلاب' },
      { key: 'students.edit', descriptionAr: 'تعديل بيانات وحالة الطالب' },
      { key: 'students.import', descriptionAr: 'الاستيراد الجماعي للطلاب' },
      { key: 'students.export', descriptionAr: 'تصدير بيانات الطلاب' },
      { key: 'parents.view', descriptionAr: 'عرض أولياء الأمور' },
      { key: 'parents.manage', descriptionAr: 'إدارة حسابات وكلمات مرور أولياء الأمور' },
      { key: 'staff.view', descriptionAr: 'عرض الموظفين' },
      { key: 'staff.manage', descriptionAr: 'إضافة وتعديل الموظفين' },
      { key: 'academic.view', descriptionAr: 'عرض السنوات والصفوف والفصول والمواد' },
      { key: 'academic.manage', descriptionAr: 'تعديل السنوات والصفوف والفصول والمواد' },
      { key: 'timetable.view', descriptionAr: 'عرض الجدول الدراسي' },
      { key: 'timetable.manage', descriptionAr: 'تعديل وتبديل حصص الجدول' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-11-CUSTOMIZATION',
    kind: 'CORE',
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'customization.dynamic_fields', allowedOrganizations: ['SCHOOL'] },
      { key: 'customization.sector_registry', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'custom_fields.manage', descriptionAr: 'إدارة الحقول المخصصة' },
    ],
    customizableEntities: [
      {
        entityKey: 'STUDENT',
        labelAr: 'الطالب',
        supportsCustomFields: true,
      },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-08-COMMUNICATION',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.COMMUNICATION,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'communication.direct_messaging', allowedOrganizations: ['SCHOOL'] },
      { key: 'communication.realtime_gateway', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'communication.use', descriptionAr: 'استخدام المحادثات الفورية والإشعارات' },
    ],
    serviceContracts: {
      provides: ['communication.gateway.v1'],
    },
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-08-GROUPS',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.GROUPS,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
        { sectorId: 'SEC-08-COMMUNICATION', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'groups.channels', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'groups.view', descriptionAr: 'عرض المجموعات والمنشورات' },
      { key: 'groups.post', descriptionAr: 'النشر والتعليق في المجموعات' },
      { key: 'groups.manage', descriptionAr: 'إنشاء وإدارة المجموعات والأعضاء' },
    ],
    serviceContracts: {
      consumes: ['communication.gateway.v1'],
    },
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-06-ATTENDANCE',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.ATTENDANCE,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'attendance.daily_tracking', allowedOrganizations: ['SCHOOL'] },
      { key: 'attendance.behavior_notes', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'attendance.view', descriptionAr: 'عرض سجل الحضور والغياب' },
      { key: 'attendance.record', descriptionAr: 'رصد الحضور اليومي' },
      { key: 'attendance.behavior', descriptionAr: 'تسجيل ملاحظات السلوك' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-04-HOMEWORK',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.HOMEWORK,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'homework.assignments', allowedOrganizations: ['SCHOOL'] },
      { key: 'homework.grading', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'homework.view', descriptionAr: 'عرض الواجبات' },
      { key: 'homework.manage', descriptionAr: 'إنشاء وتعديل وتصحيح الواجبات' },
      { key: 'grades.view', descriptionAr: 'عرض الدرجات والشهادات' },
      { key: 'grades.manage', descriptionAr: 'رصد وتعديل درجات الاختبارات' },
      { key: 'grades.config', descriptionAr: 'إعدادات سياسة الدرجات والشهادات' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-09-TRANSPORT',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.TRANSPORT,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'transport.bus_management', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'transport.view', descriptionAr: 'عرض الحافلات والرحلات' },
      { key: 'transport.manage', descriptionAr: 'إدارة الحافلات وتعيين الطلاب' },
      { key: 'transport.events', descriptionAr: 'تسجيل صعود ونزول الطلاب' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
  {
    sectorId: 'SEC-07-FINANCE',
    kind: 'OPERATIONAL',
    moduleKey: ModuleKey.FINANCE,
    version: '1.0.0',
    dependencies: {
      required: [
        { sectorId: 'SEC-01-TENANTS', versionRange: '^1.0.0' },
        { sectorId: 'SEC-02-RBAC', versionRange: '^1.0.0' },
      ],
    },
    capabilities: [
      { key: 'finance.invoicing', allowedOrganizations: ['SCHOOL'] },
    ],
    permissions: [
      { key: 'finance.view', descriptionAr: 'عرض الفواتير والمديونيات' },
      { key: 'finance.invoices.manage', descriptionAr: 'إنشاء وتعديل وحذف الفواتير' },
      { key: 'finance.payments.record', descriptionAr: 'تسجيل الدفعات والسندات' },
    ],
    compatibilityRequirements: {
      minCoreVersion: PLATFORM_CORE_VERSION,
    },
  },
];

export const SECTOR_MANIFESTS: readonly SectorManifest[] = deepFreeze(
  RAW_SECTOR_MANIFESTS,
);
