import { after, before, test } from 'node:test';
import * as assert from 'node:assert/strict';
import 'reflect-metadata';

process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'test-only-jwt-secret-key-at-least-32-chars';
import {
  INestApplication,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import {
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldVisibility,
  SchoolRole,
  StudentStatus,
} from '@prisma/client';
import { AccessScopeService } from '../src/core/access-scope/access-scope.service';
import { AuditLogService } from '../src/core/audit-log/audit-log.service';
import { JwtStrategy } from '../src/core/auth/jwt.strategy';
import { getJwtSecret } from '../src/core/config/security-config';
import { CustomFieldsService } from '../src/core/custom-fields/custom-fields.service';
import { JwtAuthGuard } from '../src/core/guards/jwt-auth.guard';
import { RateLimitGuard } from '../src/core/guards/rate-limit.guard';
import { RolesGuard } from '../src/core/guards/roles.guard';
import { SchoolAdminController } from '../src/core/school-admin/school-admin.controller';
import { SchoolAdminService } from '../src/core/school-admin/school-admin.service';
import { PrismaService } from '../src/prisma/prisma.service';

interface MockUser {
  id: string;
  username: string;
  fullName: string;
  isSuperAdmin: boolean;
  isMinistryAdmin: boolean;
  ministryPermissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  tokenVersion: number;
  passwordHash: string;
  initialPassword: string | null;
}

interface MockMembership {
  id: string;
  userId: string;
  schoolId: string;
  isActive: boolean;
  roles: SchoolRole[];
  customRoleIds: string[];
  supervisorScopes: Array<{
    id: string;
    allClassrooms: boolean;
    gradeId: string | null;
    classroomId: string | null;
  }>;
}

interface MockCustomRole {
  id: string;
  schoolId: string;
  key: string | null;
  nameAr: string;
  nameEn: string;
  color: string | null;
  isActive: boolean;
  permissions: string[];
}

interface MockStudent {
  id: string;
  schoolId: string;
  userId: string;
  classroomId: string | null;
  academicCode: string;
  status: StudentStatus;
  birthDate: string | null;
  district: string | null;
  address: string | null;
  guardianPhone: string | null;
  studentPhone: string | null;
  initialPassword: string | null;
  parentInviteCode: string | null;
  inviteMaxUses: number;
  inviteUsesCount: number;
  version: number;
  customFields: Record<string, unknown> | null;
}

const state = {
  users: new Map<string, MockUser>(),
  memberships: new Map<string, MockMembership>(),
  customRoles: new Map<string, MockCustomRole>(),
  students: new Map<string, MockStudent>(),
  auditLogs: [] as Array<Record<string, unknown>>,
  schoolPolicy: {
    'school-A': { allowTeacherSelfEdit: false },
    'school-B': { allowTeacherSelfEdit: false },
  } as Record<string, Record<string, unknown>>,
  idSeq: 1,
};

function nextId(prefix: string): string {
  state.idSeq += 1;
  return `${prefix}-${state.idSeq}`;
}

function resetState() {
  state.users.clear();
  state.memberships.clear();
  state.customRoles.clear();
  state.students.clear();
  state.auditLogs = [];
  state.idSeq = 1;

  const baseUsers: MockUser[] = [
    {
      id: 'user-admin-a',
      username: 'admin-a',
      fullName: 'School Admin A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-vp-a',
      username: 'vp-a',
      fullName: 'Vice Principal A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-teacher-a',
      username: 'teacher-a',
      fullName: 'Teacher A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-staff-mgr-a',
      username: 'staff-mgr-a',
      fullName: 'Delegated Staff Manager A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-exporter-a',
      username: 'exporter-a',
      fullName: 'Exporter Staff A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-importer-a',
      username: 'importer-a',
      fullName: 'Importer Staff A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-scoped-editor-a',
      username: 'scoped-editor-a',
      fullName: 'Scoped Teacher Editor A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-finance-only-a',
      username: 'finance-only-a',
      fullName: 'Finance Only A',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-admin-b',
      username: 'admin-b',
      fullName: 'School Admin B',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: null,
    },
    {
      id: 'user-stu-a1',
      username: 'stu-a1',
      fullName: 'Student A1',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: 'SECRET_INIT_PW_A1',
    },
    {
      id: 'user-stu-a2',
      username: 'stu-a2',
      fullName: 'Student A2',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: 'SECRET_INIT_PW_A2',
    },
    {
      id: 'user-stu-b1',
      username: 'stu-b1',
      fullName: 'Student B1',
      isSuperAdmin: false,
      isMinistryAdmin: false,
      ministryPermissions: [],
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      passwordHash: 'hash',
      initialPassword: 'SECRET_INIT_PW_B1',
    },
  ];
  for (const u of baseUsers) state.users.set(u.id, u);

  const roles: MockCustomRole[] = [
    {
      id: 'role-staff-mgr',
      schoolId: 'school-A',
      key: 'STAFF_MGR',
      nameAr: 'مدير موظفين',
      nameEn: 'Staff Manager',
      color: '#111',
      isActive: true,
      permissions: ['staff.manage', 'students.view'],
    },
    {
      id: 'role-subset-viewer',
      schoolId: 'school-A',
      key: 'SUBSET_VIEWER',
      nameAr: 'عارض طلاب',
      nameEn: 'Student Viewer',
      color: '#222',
      isActive: true,
      permissions: ['students.view'],
    },
    {
      id: 'role-finance-escalated',
      schoolId: 'school-A',
      key: 'FINANCE_ROLE',
      nameAr: 'مالي',
      nameEn: 'Finance Role',
      color: '#333',
      isActive: true,
      permissions: ['finance.view'],
    },
    {
      id: 'role-exporter',
      schoolId: 'school-A',
      key: 'EXPORTER',
      nameAr: 'مصدّر',
      nameEn: 'Exporter',
      color: '#444',
      isActive: true,
      permissions: ['students.view', 'students.export'],
    },
    {
      id: 'role-importer',
      schoolId: 'school-A',
      key: 'IMPORTER',
      nameAr: 'مستورد',
      nameEn: 'Importer',
      color: '#555',
      isActive: true,
      permissions: ['students.view', 'students.import'],
    },
    {
      id: 'role-editor',
      schoolId: 'school-A',
      key: 'EDITOR',
      nameAr: 'محرر طلاب',
      nameEn: 'Student Editor',
      color: '#666',
      isActive: true,
      permissions: ['students.view', 'students.edit'],
    },
    {
      id: 'role-cross-school-b',
      schoolId: 'school-B',
      key: 'CROSS_SCHOOL_B',
      nameAr: 'دور مدرسة ب',
      nameEn: 'School B Role',
      color: '#777',
      isActive: true,
      permissions: ['students.view'],
    },
  ];
  for (const r of roles) state.customRoles.set(r.id, r);

  const memberships: MockMembership[] = [
    {
      id: 'mem-admin-a',
      userId: 'user-admin-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.SCHOOL_ADMIN],
      customRoleIds: [],
      supervisorScopes: [],
    },
    {
      id: 'mem-vp-a',
      userId: 'user-vp-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.VICE_PRINCIPAL],
      customRoleIds: [],
      supervisorScopes: [],
    },
    {
      id: 'mem-teacher-a',
      userId: 'user-teacher-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.TEACHER],
      customRoleIds: [],
      supervisorScopes: [],
    },
    {
      id: 'mem-staff-mgr-a',
      userId: 'user-staff-mgr-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.TEACHER],
      customRoleIds: ['role-staff-mgr'],
      supervisorScopes: [],
    },
    {
      id: 'mem-exporter-a',
      userId: 'user-exporter-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.TEACHER],
      customRoleIds: ['role-exporter'],
      supervisorScopes: [],
    },
    {
      id: 'mem-importer-a',
      userId: 'user-importer-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [],
      customRoleIds: ['role-importer'],
      supervisorScopes: [],
    },
    {
      id: 'mem-scoped-editor-a',
      userId: 'user-scoped-editor-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [SchoolRole.TEACHER],
      customRoleIds: ['role-editor'],
      supervisorScopes: [],
    },
    {
      id: 'mem-finance-only-a',
      userId: 'user-finance-only-a',
      schoolId: 'school-A',
      isActive: true,
      roles: [],
      customRoleIds: ['role-finance-escalated'],
      supervisorScopes: [],
    },
    {
      id: 'mem-admin-b',
      userId: 'user-admin-b',
      schoolId: 'school-B',
      isActive: true,
      roles: [SchoolRole.SCHOOL_ADMIN],
      customRoleIds: [],
      supervisorScopes: [],
    },
  ];
  for (const m of memberships) state.memberships.set(m.id, m);

  state.students.set('stu-a1', {
    id: 'stu-a1',
    schoolId: 'school-A',
    userId: 'user-stu-a1',
    classroomId: 'room-a1',
    academicCode: 'A001',
    status: StudentStatus.ACTIVE,
    birthDate: '2012-01-01',
    district: 'Al-Olaya',
    address: 'Street 123',
    guardianPhone: '0501112222',
    studentPhone: '0503334444',
    initialPassword: 'SECRET_INIT_PW_A1',
    parentInviteCode: 'PAR-OLD1',
    inviteMaxUses: 5,
    inviteUsesCount: 1,
    version: 1,
    customFields: {
      admin_secret_note: 'CONFIDENTIAL_ADMIN_VALUE',
      allergy_info: 'Peanuts',
    },
  });

  state.students.set('stu-a2', {
    id: 'stu-a2',
    schoolId: 'school-A',
    userId: 'user-stu-a2',
    classroomId: 'room-a2',
    academicCode: 'A002',
    status: StudentStatus.ACTIVE,
    birthDate: '2012-02-02',
    district: 'Al-Malqa',
    address: 'Street 456',
    guardianPhone: '0505556666',
    studentPhone: '0507778888',
    initialPassword: 'SECRET_INIT_PW_A2',
    parentInviteCode: 'PAR-OLD2',
    inviteMaxUses: 5,
    inviteUsesCount: 0,
    version: 1,
    customFields: {
      admin_secret_note: 'CONFIDENTIAL_ADMIN_VALUE_2',
      allergy_info: 'None',
    },
  });

  state.students.set('stu-b1', {
    id: 'stu-b1',
    schoolId: 'school-B',
    userId: 'user-stu-b1',
    classroomId: 'room-b1',
    academicCode: 'B001',
    status: StudentStatus.ACTIVE,
    birthDate: '2012-03-03',
    district: 'District B',
    address: 'Address B',
    guardianPhone: '0509990000',
    studentPhone: '0509991111',
    initialPassword: 'SECRET_INIT_PW_B1',
    parentInviteCode: 'PAR-B1',
    inviteMaxUses: 5,
    inviteUsesCount: 0,
    version: 1,
    customFields: { admin_secret_note: 'SCHOOL_B_SECRET' },
  });
}

const customFieldDefinitions = [
  {
    id: 'cf-admin-note',
    schoolId: 'school-A',
    entityType: CustomFieldEntity.STUDENT,
    key: 'admin_secret_note',
    labelAr: 'ملاحظة إدارية',
    labelEn: 'Admin Note',
    fieldType: CustomFieldType.TEXT,
    visibility: CustomFieldVisibility.ADMIN_ONLY,
    isRequired: false,
    isActive: true,
    showInExport: true,
    sortOrder: 1,
    options: null,
  },
  {
    id: 'cf-allergy',
    schoolId: 'school-A',
    entityType: CustomFieldEntity.STUDENT,
    key: 'allergy_info',
    labelAr: 'الحساسية',
    labelEn: 'Allergy',
    fieldType: CustomFieldType.TEXT,
    visibility: CustomFieldVisibility.STAFF,
    isRequired: false,
    isActive: true,
    showInExport: true,
    sortOrder: 2,
    options: null,
  },
];

function hydrateMembership(m: MockMembership) {
  const user = state.users.get(m.userId)!;
  return {
    ...m,
    school: { isActive: true },
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      isActive: user.isActive,
    },
    roles: m.roles.map((role) => ({ membershipId: m.id, role })),
    customRoles: m.customRoleIds
      .map((id) => state.customRoles.get(id))
      .filter((r): r is MockCustomRole => Boolean(r))
      .map((cr) => ({
        membershipId: m.id,
        customRoleId: cr.id,
        customRole: cr,
      })),
  };
}

function hydrateStudent(s: MockStudent) {
  const u = state.users.get(s.userId)!;
  const classroom =
    s.classroomId === 'room-a1'
      ? { id: 'room-a1', name: '1A', grade: { id: 'grade-1', name: 'Grade 1' } }
      : s.classroomId === 'room-a2'
        ? { id: 'room-a2', name: '1B', grade: { id: 'grade-1', name: 'Grade 1' } }
        : s.classroomId === 'room-b1'
          ? { id: 'room-b1', name: '1A', grade: { id: 'grade-b1', name: 'Grade 1' } }
          : null;
  return {
    ...s,
    user: {
      id: u.id,
      username: u.username,
      fullName: u.fullName,
      isActive: u.isActive,
    },
    classroom,
    enrollments: [],
    parentLinks: [],
  };
}

function filterStudentsByWhere(where: any): MockStudent[] {
  return Array.from(state.students.values()).filter((s) => {
    if (where.schoolId && s.schoolId !== where.schoolId) return false;
    if (where.id === '__forbidden_none__') return false;
    if (where.id?.in && !where.id.in.includes(s.id)) return false;
    if (where.status && s.status !== where.status) return false;
    if (typeof where.classroomId === 'string' && s.classroomId !== where.classroomId) {
      return false;
    }
    if (where.classroomId?.in && (!s.classroomId || !where.classroomId.in.includes(s.classroomId))) {
      return false;
    }
    return true;
  });
}

const mockPrisma: any = {
  $transaction: async (fn: (tx: any) => Promise<any>) => fn(mockPrisma),
  $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = strings.join('?');
    if (sql.includes('FROM "StudentProfile"')) {
      const [id, schoolId] = values as [string, string];
      const stu = state.students.get(id);
      if (!stu || stu.schoolId !== schoolId) return [];
      return [
        {
          id: stu.id,
          userId: stu.userId,
          version: stu.version,
          customFields: stu.customFields,
          birthDate: stu.birthDate,
          district: stu.district,
          address: stu.address,
          studentPhone: stu.studentPhone,
          guardianPhone: stu.guardianPhone,
        },
      ];
    }
    if (sql.includes('FROM "SchoolMembership"')) {
      const [id, schoolId] = values as [string, string];
      const m = state.memberships.get(id);
      if (!m || m.schoolId !== schoolId) return [];
      return [{ id: m.id }];
    }
    if (sql.includes('FROM "School"')) {
      return [{ id: values[0] }];
    }
    return [];
  },
  user: {
    findUnique: async ({ where }: any) => {
      if (where.id) return state.users.get(where.id) ?? null;
      if (where.username) {
        return (
          Array.from(state.users.values()).find((u) => u.username === where.username) ??
          null
        );
      }
      return null;
    },
    create: async ({ data }: any) => {
      const u: MockUser = {
        id: nextId('user'),
        username: data.username,
        fullName: data.fullName,
        isSuperAdmin: false,
        isMinistryAdmin: false,
        ministryPermissions: [],
        isActive: true,
        mustChangePassword: data.mustChangePassword ?? true,
        tokenVersion: 1,
        passwordHash: data.passwordHash,
        initialPassword: data.initialPassword ?? null,
      };
      state.users.set(u.id, u);
      return u;
    },
    update: async ({ where, data }: any) => {
      const u = state.users.get(where.id);
      if (!u) throw new Error('User not found');
      if (data.fullName !== undefined) u.fullName = data.fullName;
      if (data.isActive !== undefined) u.isActive = data.isActive;
      if (data.passwordHash !== undefined) u.passwordHash = data.passwordHash;
      if (data.initialPassword !== undefined) u.initialPassword = data.initialPassword;
      if (data.tokenVersion?.increment) u.tokenVersion += data.tokenVersion.increment;
      return u;
    },
    updateMany: async ({ where, data }: any) => {
      const ids: string[] = where?.id?.in ?? [];
      let count = 0;
      for (const id of ids) {
        const u = state.users.get(id);
        if (u) {
          if (data.tokenVersion?.increment) u.tokenVersion += data.tokenVersion.increment;
          count += 1;
        }
      }
      return { count };
    },
  },
  school: {
    findUnique: async ({ where }: any) => {
      return {
        id: where.id,
        isActive: true,
        studentPolicyConfig: state.schoolPolicy[where.id] ?? {},
      };
    },
    update: async ({ where, data }: any) => {
      if (data.studentPolicyConfig !== undefined) {
        state.schoolPolicy[where.id] = data.studentPolicyConfig;
      }
      return { id: where.id, studentPolicyConfig: state.schoolPolicy[where.id] };
    },
  },
  schoolMembership: {
    findUnique: async ({ where }: any) => {
      if (where.userId_schoolId) {
        const m = Array.from(state.memberships.values()).find(
          (x) =>
            x.userId === where.userId_schoolId.userId &&
            x.schoolId === where.userId_schoolId.schoolId,
        );
        return m ? hydrateMembership(m) : null;
      }
      if (where.id) {
        const m = state.memberships.get(where.id);
        return m ? hydrateMembership(m) : null;
      }
      return null;
    },
    findFirst: async ({ where }: any) => {
      const m = Array.from(state.memberships.values()).find(
        (x) => x.id === where.id && x.schoolId === where.schoolId,
      );
      return m ? hydrateMembership(m) : null;
    },
    create: async ({ data }: any) => {
      const m: MockMembership = {
        id: nextId('mem'),
        userId: data.userId,
        schoolId: data.schoolId,
        isActive: true,
        roles: [],
        customRoleIds: [],
        supervisorScopes: [],
      };
      state.memberships.set(m.id, m);
      return m;
    },
    update: async ({ where, data }: any) => {
      const m = state.memberships.get(where.id);
      if (!m) throw new Error('Membership not found');
      if (data.isActive !== undefined) m.isActive = data.isActive;
      return m;
    },
  },
  schoolMembershipRole: {
    createMany: async ({ data }: any) => {
      for (const row of data) {
        const m = state.memberships.get(row.membershipId);
        if (m && !m.roles.includes(row.role)) m.roles.push(row.role);
      }
      return { count: data.length };
    },
    deleteMany: async ({ where }: any) => {
      const m = state.memberships.get(where.membershipId);
      if (m) m.roles = [];
      return { count: 1 };
    },
  },
  schoolMembershipCustomRole: {
    createMany: async ({ data }: any) => {
      for (const row of data) {
        const m = state.memberships.get(row.membershipId);
        if (m && !m.customRoleIds.includes(row.customRoleId)) {
          m.customRoleIds.push(row.customRoleId);
        }
      }
      return { count: data.length };
    },
    deleteMany: async ({ where }: any) => {
      const m = state.memberships.get(where.membershipId);
      if (m) m.customRoleIds = [];
      return { count: 1 };
    },
  },
  supervisorScope: {
    create: async ({ data }: any) => data,
    createMany: async ({ data }: any) => ({ count: data.length }),
  },
  customRole: {
    findMany: async ({ where }: any) => {
      const ids: string[] | undefined = where.id?.in;
      return Array.from(state.customRoles.values()).filter(
        (r) =>
          (!where.schoolId || r.schoolId === where.schoolId) &&
          (where.isActive === undefined || r.isActive === where.isActive) &&
          (!ids || ids.includes(r.id)),
      );
    },
  },
  grade: {
    findMany: async ({ where }: any) => {
      const ids: string[] | undefined = where.id?.in;
      const all = [
        { id: 'grade-1', schoolId: 'school-A' },
        { id: 'grade-2', schoolId: 'school-A' },
      ];
      return all.filter(
        (g) => (!where.schoolId || g.schoolId === where.schoolId) && (!ids || ids.includes(g.id)),
      );
    },
  },
  classroom: {
    findMany: async ({ where }: any) => {
      if (where.id?.in) {
        const all = [
          { id: 'room-a1', schoolId: 'school-A', gradeId: 'grade-1' },
          { id: 'room-a2', schoolId: 'school-A', gradeId: 'grade-2' },
        ];
        return all.filter(
          (r) =>
            (!where.schoolId || r.schoolId === where.schoolId) &&
            where.id.in.includes(r.id),
        );
      }
      if (where.gradeId?.in) {
        const all = [
          { id: 'room-a1', schoolId: 'school-A', gradeId: 'grade-1' },
          { id: 'room-a2', schoolId: 'school-A', gradeId: 'grade-2' },
        ];
        return all.filter(
          (r) =>
            (!where.schoolId || r.schoolId === where.schoolId) &&
            where.gradeId.in.includes(r.gradeId),
        );
      }
      if (
        where.schoolId === 'school-A' &&
        (where.homeroomTeacherId === 'user-teacher-a' ||
          where.homeroomTeacherId === 'user-scoped-editor-a' ||
          where.homeroomTeacherId === 'user-staff-mgr-a' ||
          where.homeroomTeacherId === 'user-exporter-a')
      ) {
        return [{ id: 'room-a1' }];
      }
      return [];
    },
    findFirst: async ({ where }: any) => {
      if (where.schoolId === 'school-A' && (where.id === 'room-a1' || where.id === 'room-a2')) {
        return { id: where.id, schoolId: 'school-A' };
      }
      return null;
    },
  },
  academicYear: {
    findFirst: async () => null,
  },
  studentEnrollment: {
    upsert: async () => ({}),
  },
  timetableSlot: {
    findMany: async () => [],
  },
  teacherSubjectAssignment: {
    findMany: async () => [],
  },
  studentProfile: {
    findMany: async ({ where }: any) => {
      return filterStudentsByWhere(where).map(hydrateStudent);
    },
    count: async ({ where }: any) => filterStudentsByWhere(where).length,
    findFirst: async ({ where }: any) => {
      const s = Array.from(state.students.values()).find(
        (x) =>
          (!where.id || x.id === where.id) &&
          (!where.schoolId || x.schoolId === where.schoolId),
      );
      return s ? hydrateStudent(s) : null;
    },
    findUnique: async ({ where }: any) => {
      if (where.schoolId_academicCode) {
        const s = Array.from(state.students.values()).find(
          (x) =>
            x.schoolId === where.schoolId_academicCode.schoolId &&
            x.academicCode === where.schoolId_academicCode.academicCode,
        );
        return s ? hydrateStudent(s) : null;
      }
      return null;
    },
    update: async ({ where, data }: any) => {
      const s = state.students.get(where.id);
      if (!s) throw new Error('Student not found');
      if (data.status !== undefined) s.status = data.status;
      if (data.parentInviteCode !== undefined) s.parentInviteCode = data.parentInviteCode;
      if (data.inviteUsesCount !== undefined) s.inviteUsesCount = data.inviteUsesCount;
      if (data.initialPassword !== undefined) s.initialPassword = data.initialPassword;
      if (data.birthDate !== undefined) s.birthDate = data.birthDate;
      if (data.guardianPhone !== undefined) s.guardianPhone = data.guardianPhone;
      if (data.customFields !== undefined) s.customFields = data.customFields;
      if (data.version?.increment) s.version += data.version.increment;
      return hydrateStudent(s);
    },
  },
  customFieldDefinition: {
    findMany: async ({ where }: any) => {
      return customFieldDefinitions.filter(
        (d) =>
          (!where.schoolId || d.schoolId === where.schoolId) &&
          (!where.entityType || d.entityType === where.entityType),
      );
    },
  },
  schoolFieldOverride: {
    findMany: async () => [],
  },
  auditLog: {
    create: async ({ data }: any) => {
      state.auditLogs.push(data);
      return data;
    },
  },
};

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: '1h' },
    }),
  ],
  controllers: [SchoolAdminController],
  providers: [
    { provide: PrismaService, useValue: mockPrisma },
    {
      provide: AuditLogService,
      useValue: {
        log: async (entry: Record<string, unknown>) => {
          state.auditLogs.push(entry);
        },
      },
    },
    AccessScopeService,
    CustomFieldsService,
    SchoolAdminService,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    RateLimitGuard,
    Reflector,
  ],
})
class TestAppModule {}

let app: INestApplication;
let baseUrl = '';
let jwtService: JwtService;

function signToken(userId: string): string {
  const user = state.users.get(userId)!;
  return jwtService.sign({
    sub: user.id,
    username: user.username,
    isSuperAdmin: user.isSuperAdmin,
    isMinistryAdmin: user.isMinistryAdmin,
    tv: user.tokenVersion,
  });
}

async function reqJson(
  method: string,
  path: string,
  token: string,
  schoolId = 'school-A',
  body?: unknown,
) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'x-school-id': schoolId,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: any = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed, text };
}

before(async () => {
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'test-only-jwt-secret-key-at-least-32-chars';
  resetState();
  app = await NestFactory.create(TestAppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  await app.listen(0, '127.0.0.1');
  const addr = app.getHttpServer().address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  jwtService = app.get(JwtService);
});

after(async () => {
  if (app) await app.close();
});

test('AC-005D1-01: createStaff/updateStaff prevent privilege escalation with zero partial writes', async () => {
  resetState();
  const adminToken = signToken('user-admin-a');
  const vpToken = signToken('user-vp-a');
  const staffMgrToken = signToken('user-staff-mgr-a');
  const teacherToken = signToken('user-teacher-a');

  const initialUserCount = state.users.size;
  const initialMemCount = state.memberships.size;

  // Negative: VICE_PRINCIPAL cannot assign SCHOOL_ADMIN or VICE_PRINCIPAL on createStaff
  const vpEscalateAdmin = await reqJson('POST', '/api/school-admin/staff', vpToken, 'school-A', {
    username: 'escalate-admin',
    password: 'Password123!',
    fullName: 'Escalate Admin',
    roles: [SchoolRole.SCHOOL_ADMIN],
  });
  assert.equal(vpEscalateAdmin.status, 403);
  assert.equal(state.users.size, initialUserCount);
  assert.equal(state.memberships.size, initialMemCount);

  const vpEscalateVp = await reqJson('POST', '/api/school-admin/staff', vpToken, 'school-A', {
    username: 'escalate-vp',
    password: 'Password123!',
    fullName: 'Escalate VP',
    roles: [SchoolRole.VICE_PRINCIPAL],
  });
  assert.equal(vpEscalateVp.status, 403);
  assert.equal(state.users.size, initialUserCount);
  assert.equal(state.memberships.size, initialMemCount);

  // Negative: CustomRole(staff.manage) cannot assign SCHOOL_ADMIN or CustomRole with unheld permissions
  const mgrEscalateRole = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'mgr-escalate-role',
    password: 'Password123!',
    fullName: 'Mgr Escalate',
    roles: [SchoolRole.TEACHER],
    customRoleIds: ['role-finance-escalated'],
  });
  assert.equal(mgrEscalateRole.status, 403);
  assert.equal(state.users.size, initialUserCount);
  assert.equal(state.memberships.size, initialMemCount);

  // Negative: TEACHER without staff.manage cannot createStaff
  const teacherCreate = await reqJson('POST', '/api/school-admin/staff', teacherToken, 'school-A', {
    username: 'teacher-create',
    password: 'Password123!',
    fullName: 'Teacher Create',
    roles: [SchoolRole.TEACHER],
  });
  assert.equal(teacherCreate.status, 403);

  // Positive: Delegated CustomRole(staff.manage, students.view) can create staff with subset customRole
  const mgrValid = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'valid-subset-staff',
    password: 'Password123!',
    fullName: 'Valid Subset Staff',
    roles: [],
    customRoleIds: ['role-subset-viewer'],
  });
  assert.equal(mgrValid.status, 201);
  const createdMemId = mgrValid.body.membershipId;

  // Negative: VICE_PRINCIPAL and staffMgr cannot escalate existing staff via updateStaff
  const vpUpdateEscalate = await reqJson(
    'PATCH',
    `/api/school-admin/staff/${createdMemId}`,
    vpToken,
    'school-A',
    { roles: [SchoolRole.SCHOOL_ADMIN] },
  );
  assert.equal(vpUpdateEscalate.status, 403);
  assert.deepEqual(state.memberships.get(createdMemId)!.roles, []);

  const mgrUpdateEscalate = await reqJson(
    'PATCH',
    `/api/school-admin/staff/${createdMemId}`,
    staffMgrToken,
    'school-A',
    { customRoleIds: ['role-finance-escalated'] },
  );
  assert.equal(mgrUpdateEscalate.status, 403);
  assert.deepEqual(state.memberships.get(createdMemId)!.customRoleIds, ['role-subset-viewer']);

  // Negative: VICE_PRINCIPAL cannot deactivate or alter SCHOOL_ADMIN account
  const vpModifyAdmin = await reqJson(
    'PATCH',
    '/api/school-admin/staff/mem-admin-a',
    vpToken,
    'school-A',
    { isActive: false },
  );
  assert.equal(vpModifyAdmin.status, 403);
  assert.equal(state.memberships.get('mem-admin-a')!.isActive, true);

  // Positive: SCHOOL_ADMIN can create VICE_PRINCIPAL and update staff roles
  const adminCreateVp = await reqJson('POST', '/api/school-admin/staff', adminToken, 'school-A', {
    username: 'new-vp',
    password: 'Password123!',
    fullName: 'New VP',
    roles: [SchoolRole.VICE_PRINCIPAL],
  });
  assert.equal(adminCreateVp.status, 201);

  const adminPromote = await reqJson(
    'PATCH',
    `/api/school-admin/staff/${createdMemId}`,
    adminToken,
    'school-A',
    { roles: [SchoolRole.VICE_PRINCIPAL] },
  );
  assert.equal(adminPromote.status, 200);
  assert.deepEqual(state.memberships.get(createdMemId)!.roles, [SchoolRole.VICE_PRINCIPAL]);
});

test('AC-005D1-02: all eight student and student-policy routes enforce permissions and scope', async () => {
  resetState();
  const adminToken = signToken('user-admin-a');
  const teacherToken = signToken('user-teacher-a');
  const exporterToken = signToken('user-exporter-a');
  const importerToken = signToken('user-importer-a');
  const scopedEditorToken = signToken('user-scoped-editor-a');
  const financeOnlyToken = signToken('user-finance-only-a');

  // 1. GET students/export
  assert.equal((await reqJson('GET', '/api/school-admin/students/export', teacherToken)).status, 403);
  assert.equal((await reqJson('GET', '/api/school-admin/students/export', financeOnlyToken)).status, 403);
  assert.equal((await reqJson('GET', '/api/school-admin/students/export', exporterToken)).status, 200);
  assert.equal((await reqJson('GET', '/api/school-admin/students/export', adminToken)).status, 200);

  // 2. GET students/completeness
  assert.equal((await reqJson('GET', '/api/school-admin/students/completeness', financeOnlyToken)).status, 403);
  assert.equal((await reqJson('GET', '/api/school-admin/students/completeness', teacherToken)).status, 200);
  assert.equal(
    (await reqJson('GET', '/api/school-admin/students/completeness?classroomId=room-a2', teacherToken)).status,
    403,
  );

  // 3. GET students/import-template
  assert.equal((await reqJson('GET', '/api/school-admin/students/import-template', teacherToken)).status, 403);
  assert.equal((await reqJson('GET', '/api/school-admin/students/import-template', importerToken)).status, 200);

  // 4. POST students/bulk-preview
  const previewPayload = { students: [{ fullName: 'Preview Student', academicCode: 'P001' }] };
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/bulk-preview', teacherToken, 'school-A', previewPayload)).status,
    403,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/bulk-preview', importerToken, 'school-A', previewPayload)).status,
    201,
  );

  // 5. POST students/:id/regenerate-code (permission + same-school scope + cross-school IDOR)
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a1/regenerate-code', teacherToken)).status,
    403,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a1/regenerate-code', scopedEditorToken)).status,
    201,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a2/regenerate-code', scopedEditorToken)).status,
    403,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-b1/regenerate-code', adminToken)).status,
    404,
  );

  // 6. POST students/:id/reset-password (permission + same-school scope + cross-school IDOR)
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a1/reset-password', teacherToken, 'school-A', {})).status,
    403,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a1/reset-password', scopedEditorToken, 'school-A', {})).status,
    201,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-a2/reset-password', scopedEditorToken, 'school-A', {})).status,
    403,
  );
  assert.equal(
    (await reqJson('POST', '/api/school-admin/students/stu-b1/reset-password', adminToken, 'school-A', {})).status,
    404,
  );

  // 7. GET student-policy
  assert.equal((await reqJson('GET', '/api/school-admin/student-policy', financeOnlyToken)).status, 403);
  assert.equal((await reqJson('GET', '/api/school-admin/student-policy', teacherToken)).status, 200);

  // 8. PUT student-policy
  assert.equal(
    (await reqJson('PUT', '/api/school-admin/student-policy', teacherToken, 'school-A', { allowTeacherSelfEdit: true })).status,
    403,
  );
  assert.equal(
    (await reqJson('PUT', '/api/school-admin/student-policy', adminToken, 'school-A', { allowTeacherSelfEdit: true })).status,
    200,
  );
});

test('AC-005D1-03: sensitive student fields and ADMIN_ONLY customFields are stripped for non-admin callers', async () => {
  resetState();
  const adminToken = signToken('user-admin-a');
  const teacherToken = signToken('user-teacher-a');
  const exporterToken = signToken('user-exporter-a');
  const scopedEditorToken = signToken('user-scoped-editor-a');

  // listStudents: TEACHER only sees scoped room-a1, and sensitive fields are stripped
  const teacherList = await reqJson('GET', '/api/school-admin/students', teacherToken);
  assert.equal(teacherList.status, 200);
  assert.equal(teacherList.body.length, 1);
  const tStudent = teacherList.body[0];
  assert.equal(tStudent.id, 'stu-a1');
  assert.equal(tStudent.initialPassword, undefined);
  assert.equal(tStudent.birthDate, undefined);
  assert.equal(tStudent.district, undefined);
  assert.equal(tStudent.address, undefined);
  assert.equal(tStudent.guardianPhone, undefined);
  assert.equal(tStudent.studentPhone, undefined);
  assert.equal(tStudent.customFields?.admin_secret_note, undefined);
  assert.equal(tStudent.customFields?.allergy_info, 'Peanuts');

  // listStudents: SCHOOL_ADMIN sees sensitive fields & ADMIN_ONLY customFields, still no initialPassword
  const adminList = await reqJson('GET', '/api/school-admin/students', adminToken);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.length, 2);
  const aStudent = adminList.body.find((s: any) => s.id === 'stu-a1');
  assert.equal(aStudent.initialPassword, undefined);
  assert.equal(aStudent.guardianPhone, '0501112222');
  assert.equal(aStudent.studentPhone, '0503334444');
  assert.equal(aStudent.customFields?.admin_secret_note, 'CONFIDENTIAL_ADMIN_VALUE');

  // exportStudentsCsv: non-Admin exporter does not receive sensitive columns or ADMIN_ONLY customFields
  const exporterCsv = await reqJson('GET', '/api/school-admin/students/export', exporterToken);
  assert.equal(exporterCsv.status, 200);
  assert.equal(exporterCsv.text.includes('0501112222'), false);
  assert.equal(exporterCsv.text.includes('0503334444'), false);
  assert.equal(exporterCsv.text.includes('CONFIDENTIAL_ADMIN_VALUE'), false);
  assert.equal(exporterCsv.text.includes('SECRET_INIT_PW_A1'), false);
  assert.equal(exporterCsv.text.includes('Peanuts'), true);

  // exportStudentsCsv: SCHOOL_ADMIN receives sensitive columns and ADMIN_ONLY customFields, never initialPassword
  const adminCsv = await reqJson('GET', '/api/school-admin/students/export', adminToken);
  assert.equal(adminCsv.status, 200);
  assert.equal(adminCsv.text.includes('0501112222'), true);
  assert.equal(adminCsv.text.includes('CONFIDENTIAL_ADMIN_VALUE'), true);
  assert.equal(adminCsv.text.includes('SECRET_INIT_PW_A1'), false);

  // completeness: TEACHER does not see ADMIN_ONLY field stats
  const teacherCompleteness = await reqJson('GET', '/api/school-admin/students/completeness', teacherToken);
  assert.equal(teacherCompleteness.status, 200);
  const keys = (teacherCompleteness.body.fields ?? []).map((f: any) => f.key);
  assert.equal(keys.includes('admin_secret_note'), false);
  assert.equal(keys.includes('allergy_info'), true);

  // updateStudent: non-Admin editor response strips sensitive fields and ADMIN_ONLY customFields
  const editorUpdate = await reqJson(
    'PATCH',
    '/api/school-admin/students/stu-a1',
    scopedEditorToken,
    'school-A',
    { fullName: 'Student A1 Updated' },
  );
  assert.equal(editorUpdate.status, 200, JSON.stringify(editorUpdate.body));
  assert.equal(editorUpdate.body.initialPassword, undefined);
  assert.equal(editorUpdate.body.guardianPhone, undefined);
  assert.equal(editorUpdate.body.studentPhone, undefined);
  assert.equal(editorUpdate.body.birthDate, undefined);
  assert.equal(editorUpdate.body.customFields?.admin_secret_note, undefined);
  assert.equal(editorUpdate.body.customFields?.allergy_info, 'Peanuts');

  // updateStudent: non-Admin editor cannot overwrite sensitive student fields (403)
  const editorSensitiveWrite = await reqJson(
    'PATCH',
    '/api/school-admin/students/stu-a1',
    scopedEditorToken,
    'school-A',
    { guardianPhone: '0500000000' },
  );
  assert.equal(editorSensitiveWrite.status, 403);
  assert.equal(state.students.get('stu-a1')!.guardianPhone, '0501112222');

  // updateStudentLifecycle: non-Admin editor response strips PII and ADMIN_ONLY customFields
  const lifecycleRes = await reqJson(
    'PATCH',
    '/api/school-admin/students/stu-a1/lifecycle',
    scopedEditorToken,
    'school-A',
    { status: StudentStatus.ACTIVE },
  );
  assert.equal(lifecycleRes.status, 200, JSON.stringify(lifecycleRes.body));
  assert.equal(lifecycleRes.body.initialPassword, undefined);
  assert.equal(lifecycleRes.body.birthDate, undefined);
  assert.equal(lifecycleRes.body.district, undefined);
  assert.equal(lifecycleRes.body.address, undefined);
  assert.equal(lifecycleRes.body.guardianPhone, undefined);
  assert.equal(lifecycleRes.body.studentPhone, undefined);
  assert.equal(lifecycleRes.body.customFields?.admin_secret_note, undefined);
  assert.equal(lifecycleRes.body.customFields?.allergy_info, 'Peanuts');

  // updateStudentLifecycle: out-of-scope classroom or cross-school student rejected
  assert.equal(
    (
      await reqJson(
        'PATCH',
        '/api/school-admin/students/stu-a2/lifecycle',
        scopedEditorToken,
        'school-A',
        { status: StudentStatus.ACTIVE },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await reqJson(
        'PATCH',
        '/api/school-admin/students/stu-b1/lifecycle',
        adminToken,
        'school-A',
        { status: StudentStatus.ACTIVE },
      )
    ).status,
    404,
  );
});

test('AC-005D1-04: legacy fallback, customRole removal, cross-school IDs, supervisor scope, and concurrency are blocked', async () => {
  resetState();
  const adminToken = signToken('user-admin-a');
  const staffMgrToken = signToken('user-staff-mgr-a');
  const initialUserCount = state.users.size;

  // C. Restricted staff cannot assign legacy TEACHER or SUPERVISOR without CustomRoles (would activate default permissions)
  const legacyTeacherRes = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'legacy-teacher-esc',
    password: 'Password123!',
    fullName: 'Legacy Teacher',
    roles: [SchoolRole.TEACHER],
  });
  assert.equal(legacyTeacherRes.status, 403);
  assert.equal(state.users.size, initialUserCount);

  const legacySupervisorRes = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'legacy-sup-esc',
    password: 'Password123!',
    fullName: 'Legacy Supervisor',
    roles: [SchoolRole.SUPERVISOR],
    allClassrooms: true,
  });
  assert.equal(legacySupervisorRes.status, 403);
  assert.equal(state.users.size, initialUserCount);

  // D. Removing CustomRoles from a staff member with legacy TEACHER role cannot reactivate legacy fallback permissions
  const teacherWithViewer = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'teacher-with-viewer',
    password: 'Password123!',
    fullName: 'Teacher With Viewer',
    roles: [SchoolRole.TEACHER],
    customRoleIds: ['role-subset-viewer'],
  });
  assert.equal(teacherWithViewer.status, 201);
  const targetMemId = teacherWithViewer.body.membershipId;

  const stripCustomRolesRes = await reqJson(
    'PATCH',
    `/api/school-admin/staff/${targetMemId}`,
    staffMgrToken,
    'school-A',
    { customRoleIds: [] },
  );
  assert.equal(stripCustomRolesRes.status, 403);
  assert.deepEqual(state.memberships.get(targetMemId)!.customRoleIds, ['role-subset-viewer']);

  // F. Cross-school customRoleIds are rejected (even for SCHOOL_ADMIN) with zero partial writes
  const crossSchoolRoleRes = await reqJson('POST', '/api/school-admin/staff', adminToken, 'school-A', {
    username: 'cross-school-role-user',
    password: 'Password123!',
    fullName: 'Cross School Role User',
    roles: [],
    customRoleIds: ['role-cross-school-b'],
  });
  assert.equal(crossSchoolRoleRes.status, 400);
  assert.equal(state.users.size, initialUserCount + 1);

  // G. Restricted staff cannot assign out-of-scope supervisor classroom/grade/allClassrooms
  state.customRoles.set('role-sup-mgr', {
    id: 'role-sup-mgr',
    schoolId: 'school-A',
    key: 'SUP_MGR',
    nameAr: 'مدير مشرفين',
    nameEn: 'Sup Manager',
    color: '#888',
    isActive: true,
    permissions: [
      'staff.manage',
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
      'overview.view',
    ],
  });
  state.memberships.get('mem-staff-mgr-a')!.customRoleIds = ['role-sup-mgr'];

  const supAllClassrooms = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'sup-all-rooms',
    password: 'Password123!',
    fullName: 'Sup All Rooms',
    roles: [SchoolRole.SUPERVISOR],
    allClassrooms: true,
  });
  assert.equal(supAllClassrooms.status, 403);

  const supOutOfScopeRoom = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'sup-room-a2',
    password: 'Password123!',
    fullName: 'Sup Room A2',
    roles: [SchoolRole.SUPERVISOR],
    classroomIds: ['room-a2'],
  });
  assert.equal(supOutOfScopeRoom.status, 403);

  // In-scope supervisor classroom succeeds
  const supInScopeRoom = await reqJson('POST', '/api/school-admin/staff', staffMgrToken, 'school-A', {
    username: 'sup-room-a1',
    password: 'Password123!',
    fullName: 'Sup Room A1',
    roles: [SchoolRole.SUPERVISOR],
    classroomIds: ['room-a1'],
  });
  assert.equal(supInScopeRoom.status, 201);

  // I. Concurrent role modification cannot bypass delegation
  state.memberships.get('mem-staff-mgr-a')!.customRoleIds = ['role-staff-mgr'];
  const [c1, c2] = await Promise.all([
    reqJson('PATCH', `/api/school-admin/staff/${targetMemId}`, staffMgrToken, 'school-A', {
      customRoleIds: [],
    }),
    reqJson('PATCH', `/api/school-admin/staff/${targetMemId}`, staffMgrToken, 'school-A', {
      roles: [SchoolRole.TEACHER],
      customRoleIds: [],
    }),
  ]);
  assert.equal(c1.status, 403);
  assert.equal(c2.status, 403);
  assert.deepEqual(state.memberships.get(targetMemId)!.customRoleIds, ['role-subset-viewer']);
});
