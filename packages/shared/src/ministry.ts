export interface MinistryPermissions {
  canViewSchoolsStats: boolean;
  canSearchAllStudents: boolean;
  canViewAcademicRecords: boolean;
  canViewAttendance: boolean;
  canViewFinanceSummary: boolean;
  canExportReports: boolean;
}

export const DEFAULT_MINISTRY_PERMISSIONS: MinistryPermissions = {
  canViewSchoolsStats: true,
  canSearchAllStudents: true,
  canViewAcademicRecords: true,
  canViewAttendance: false,
  canViewFinanceSummary: false,
  canExportReports: true,
};

export function normalizeMinistryPermissions(raw?: unknown): MinistryPermissions {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MINISTRY_PERMISSIONS };
  }
  const obj = raw as Partial<MinistryPermissions>;
  return {
    canViewSchoolsStats: obj.canViewSchoolsStats !== false,
    canSearchAllStudents: obj.canSearchAllStudents !== false,
    canViewAcademicRecords: obj.canViewAcademicRecords !== false,
    canViewAttendance: Boolean(obj.canViewAttendance),
    canViewFinanceSummary: Boolean(obj.canViewFinanceSummary),
    canExportReports: obj.canExportReports !== false,
  };
}
