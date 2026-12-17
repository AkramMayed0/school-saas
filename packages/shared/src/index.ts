export enum ModuleKey {
  GROUPS = 'GROUPS',
  COMMUNICATION = 'COMMUNICATION',
  ATTENDANCE = 'ATTENDANCE',
  HOMEWORK = 'HOMEWORK',
  TRANSPORT = 'TRANSPORT',
  FINANCE = 'FINANCE',
}

export enum SchoolRole {
  SCHOOL_ADMIN = 'SCHOOL_ADMIN',
  VICE_PRINCIPAL = 'VICE_PRINCIPAL',
  SUPERVISOR = 'SUPERVISOR',
  TEACHER = 'TEACHER',
  PARENT = 'PARENT',
  STUDENT = 'STUDENT',
}

export enum GroupType {
  CLASS = 'CLASS',
  SUBJECT = 'SUBJECT',
  ACTIVITY = 'ACTIVITY',
  BUS = 'BUS',
}

export interface ModuleMetadata {
  key: ModuleKey;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
}

export const MODULE_CATALOG: ModuleMetadata[] = [
  {
    key: ModuleKey.GROUPS,
    nameAr: 'المجموعات',
    nameEn: 'Groups',
    descriptionAr: 'مجموعات الفصول والأنشطة بنظام قنوات تيليجرام والتعليقات',
  },
  {
    key: ModuleKey.COMMUNICATION,
    nameAr: 'التواصل والإشعارات',
    nameEn: 'Communication',
    descriptionAr: 'محادثات خاصة فورية وساعات عمل المعلم وإشعارات الجوال',
  },
  {
    key: ModuleKey.ATTENDANCE,
    nameAr: 'الحضور والسلوك',
    nameEn: 'Attendance & Behavior',
    descriptionAr: 'التحضير اليومي ورصد السلوك وإشعار الغياب التلقائي',
  },
  {
    key: ModuleKey.HOMEWORK,
    nameAr: 'الواجبات والدرجات',
    nameEn: 'Homework & Grades',
    descriptionAr: 'الواجبات، التسليمات، الجداول، ورصد الدرجات',
  },
  {
    key: ModuleKey.TRANSPORT,
    nameAr: 'النقل المدرسي',
    nameEn: 'Transport',
    descriptionAr: 'إدارة الباصات وتنبيهات الصعود والنزول',
  },
  {
    key: ModuleKey.FINANCE,
    nameAr: 'المالية والرسوم',
    nameEn: 'Finance & Fees',
    descriptionAr: 'الفواتير، الأقساط، وتذكيرات الدفع',
  },
];

export * from './dynamic-fields';
export * from './enrollment';
export * from './grading';
export * from './ministry';
export * from './permissions';
export * from './sector-manifest';
export * from './student-policy';
