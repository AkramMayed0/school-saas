import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SchoolRole } from '@prisma/client';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_TREE,
} from '@school-saas/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  notifyUsersRevoked,
  revokeCustomRoleUsersTx,
} from '../auth/session-revocation';
import type { AuditActorContext } from '../custom-fields/custom-fields.service';
import { CreateCustomRoleDto, UpdateCustomRoleDto } from './dto/custom-roles.dto';

const VALID_PERMISSIONS = new Set(ALL_PERMISSION_KEYS);

export function sanitizePermissions(permissions: string[]): string[] {
  return Array.from(new Set(permissions.filter((p) => VALID_PERMISSIONS.has(p))));
}

/**
 * Resolves effective permission keys from assigned CustomRoles and legacy SchoolRoles.
 */
export function resolveEffectivePermissions(
  legacyRoles: SchoolRole[],
  assignedCustomRoles: Array<{ isActive: boolean; permissions: unknown }>,
): string[] {
  const effective = new Set<string>();

  if (
    legacyRoles.includes(SchoolRole.SCHOOL_ADMIN) ||
    legacyRoles.includes(SchoolRole.VICE_PRINCIPAL)
  ) {
    for (const key of ALL_PERMISSION_KEYS) {
      effective.add(key);
    }
    return Array.from(effective);
  }

  for (const cr of assignedCustomRoles) {
    if (!cr.isActive) continue;
    if (Array.isArray(cr.permissions)) {
      for (const p of cr.permissions) {
        if (typeof p === 'string' && VALID_PERMISSIONS.has(p)) {
          effective.add(p);
        }
      }
    }
  }

  // Legacy fallback for staff who only have SchoolRole and no CustomRole assigned yet
  if (assignedCustomRoles.length === 0) {
    for (const legacyRole of legacyRoles) {
      const tpl = DEFAULT_ROLE_TEMPLATES.find((t) => t.key === legacyRole);
      if (tpl) {
        for (const p of tpl.permissions) {
          effective.add(p);
        }
      }
    }
  }

  return Array.from(effective);
}

export interface RoleActorScope {
  schoolRoles: SchoolRole[];
  schoolPermissions: string[];
}

@Injectable()
export class CustomRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private isFullRoleAdmin(scope?: RoleActorScope): boolean {
    if (!scope) return true;
    return (
      scope.schoolRoles.includes(SchoolRole.SCHOOL_ADMIN) ||
      scope.schoolRoles.includes(SchoolRole.VICE_PRINCIPAL)
    );
  }

  private assertCanDelegatePermissions(
    permissions: string[],
    scope?: RoleActorScope,
  ): void {
    if (!scope || this.isFullRoleAdmin(scope)) return;
    const held = new Set(scope.schoolPermissions);
    const unauthorized = permissions.filter((p) => !held.has(p));
    if (unauthorized.length > 0) {
      throw new ForbiddenException(
        `لا يمكنك تفويض صلاحيات لا تملكها: ${unauthorized.join(', ')}`,
      );
    }
  }

  private assertCanManageTargetRole(
    existingPermissions: unknown,
    scope?: RoleActorScope,
  ): void {
    if (!scope || this.isFullRoleAdmin(scope)) return;
    const held = new Set(scope.schoolPermissions);
    const targetPerms = Array.isArray(existingPermissions)
      ? (existingPermissions as string[])
      : [];
    const outOfScope = targetPerms.filter((p) => !held.has(p));
    if (outOfScope.length > 0) {
      throw new ForbiddenException(
        'لا يمكنك تعديل أو حذف دور يمتلك صلاحيات أعلى من صلاحياتك',
      );
    }
  }

  getCatalog() {
    return {
      tree: PERMISSION_TREE,
      allPermissions: ALL_PERMISSION_KEYS,
      defaultTemplates: DEFAULT_ROLE_TEMPLATES,
    };
  }

  private requireActor(actor?: AuditActorContext): AuditActorContext {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    return actor;
  }

  private snapshotRole(role: {
    id?: string;
    key?: string | null;
    nameAr: string;
    nameEn: string;
    description?: string | null;
    color?: string | null;
    parentRoleId?: string | null;
    permissions: unknown;
    isSystem?: boolean;
    isActive: boolean;
  }) {
    return {
      ...(role.id ? { id: role.id } : {}),
      ...(role.key !== undefined ? { key: role.key } : {}),
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      description: role.description ?? null,
      color: role.color ?? null,
      parentRoleId: role.parentRoleId ?? null,
      permissions: Array.isArray(role.permissions) ? role.permissions : [],
      ...(role.isSystem !== undefined ? { isSystem: role.isSystem } : {}),
      isActive: role.isActive,
    };
  }

  /**
   * Ensures default role templates (including Student Affairs, Secretary, Accountant)
   * exist for the given school, preserving parent-child hierarchy links.
   */
  async ensureDefaultRoles(
    schoolId: string,
    actor?: AuditActorContext,
    txClient?: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ): Promise<boolean> {
    let initialized = false;
    const run = async (
      tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    ) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const existingCount = await tx.customRole.count({
        where: { schoolId },
      });
      if (existingCount > 0) return;

      const verifiedActor = this.requireActor(actor);
      const keyToId = new Map<string, string>();
      const createdRoles: Array<ReturnType<CustomRolesService['snapshotRole']>> = [];
      for (const tpl of DEFAULT_ROLE_TEMPLATES) {
        const created = await tx.customRole.create({
          data: {
            schoolId,
            key: tpl.key,
            nameAr: tpl.nameAr,
            nameEn: tpl.nameEn,
            description: tpl.description,
            color: tpl.color,
            permissions: tpl.permissions,
            isSystem: tpl.key === 'SCHOOL_ADMIN',
            isActive: true,
          },
        });
        keyToId.set(tpl.key, created.id);
        createdRoles.push(this.snapshotRole(created));
      }

      for (const tpl of DEFAULT_ROLE_TEMPLATES) {
        if (!tpl.parentKey) continue;
        const roleId = keyToId.get(tpl.key);
        const parentId = keyToId.get(tpl.parentKey);
        if (roleId && parentId) {
          await tx.customRole.update({
            where: { id: roleId, schoolId },
            data: { parentRoleId: parentId },
          });
          const entry = createdRoles.find((r) => r.id === roleId);
          if (entry) entry.parentRoleId = parentId;
        }
      }

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'DEFAULT_ROLES_INITIALIZED',
          entityType: 'CustomRole',
          metadata: {
            count: createdRoles.length,
            before: null,
            after: createdRoles,
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );
      initialized = true;
    };

    if (txClient) {
      await run(txClient);
    } else {
      await this.prisma.$transaction(run);
    }
    return initialized;
  }

  async initializeDefaultRoles(schoolId: string, actor?: AuditActorContext) {
    const verifiedActor = this.requireActor(actor);
    const initialized = await this.ensureDefaultRoles(schoolId, verifiedActor);
    const roles = await this.listRoles(schoolId);
    return { initialized, count: roles.length, roles };
  }

  async listRoles(schoolId: string) {
    const [roles, legacyMemberships] = await Promise.all([
      this.prisma.customRole.findMany({
        where: { schoolId },
        include: {
          _count: {
            select: { memberships: true },
          },
        },
        orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.schoolMembership.findMany({
        where: {
          schoolId,
          isActive: true,
          customRoles: { none: {} },
        },
        select: {
          roles: { select: { role: true } },
        },
      }),
    ]);

    const legacyCounts = new Map<string, number>();
    for (const m of legacyMemberships) {
      for (const r of m.roles) {
        legacyCounts.set(r.role, (legacyCounts.get(r.role) ?? 0) + 1);
      }
    }

    return roles.map((r) => ({
      ...r,
      permissions: Array.isArray(r.permissions) ? (r.permissions as string[]) : [],
      memberCount:
        r._count.memberships + (r.key ? (legacyCounts.get(r.key) ?? 0) : 0),
    }));
  }

  private async validateParentRole(
    schoolId: string,
    parentRoleId: string | null | undefined,
    selfId?: string,
  ): Promise<string | null> {
    if (!parentRoleId) return null;
    if (selfId && parentRoleId === selfId) {
      throw new BadRequestException('لا يمكن ربط الدور بنفسه كأب في الشجرة');
    }

    const parent = await this.prisma.customRole.findFirst({
      where: { id: parentRoleId, schoolId },
      select: { id: true, parentRoleId: true },
    });
    if (!parent) {
      throw new NotFoundException('الدور الأب المحدد غير موجود في هذه المدرسة');
    }

    if (selfId) {
      // Prevent circular references in the role tree
      let cursor: string | null = parent.parentRoleId;
      const visited = new Set<string>([parent.id]);
      while (cursor) {
        if (cursor === selfId) {
          throw new BadRequestException('لا يمكن إنشاء حلقة دائرية في شجرة الأدوار');
        }
        if (visited.has(cursor)) break;
        visited.add(cursor);
        const node = await this.prisma.customRole.findFirst({
          where: { id: cursor, schoolId },
          select: { parentRoleId: true },
        });
        cursor = node?.parentRoleId ?? null;
      }
    }

    return parent.id;
  }

  async createRole(
    schoolId: string,
    dto: CreateCustomRoleDto,
    actor?: AuditActorContext,
    actorScope?: RoleActorScope,
  ) {
    const verifiedActor = this.requireActor(actor);
    const parentRoleId = await this.validateParentRole(schoolId, dto.parentRoleId);
    this.assertCanDelegatePermissions(dto.permissions, actorScope);
    const permissions = sanitizePermissions(dto.permissions);

    const created = await this.prisma.$transaction(async (tx) => {
      await this.ensureDefaultRoles(schoolId, verifiedActor, tx);
      const row = await tx.customRole.create({
        data: {
          schoolId,
          nameAr: dto.nameAr.trim(),
          nameEn: dto.nameEn.trim(),
          description: dto.description?.trim() || null,
          color: dto.color?.trim() || '#4F46E5',
          parentRoleId,
          permissions,
          isSystem: false,
          isActive: true,
        },
        include: {
          _count: { select: { memberships: true } },
        },
      });

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_ROLE_CREATED',
          entityType: 'CustomRole',
          entityId: row.id,
          metadata: {
            before: null,
            after: this.snapshotRole(row),
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );

      return row;
    });

    return {
      ...created,
      permissions,
      memberCount: created._count.memberships,
    };
  }

  async updateRole(
    schoolId: string,
    roleId: string,
    dto: UpdateCustomRoleDto,
    actor?: AuditActorContext,
    actorScope?: RoleActorScope,
  ) {
    const verifiedActor = this.requireActor(actor);
    const existing = await this.prisma.customRole.findFirst({
      where: { id: roleId, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('الدور غير موجود');
    }

    if (existing.isSystem || existing.key === 'SCHOOL_ADMIN') {
      if (dto.isActive === false) {
        throw new BadRequestException('لا يمكن تعطيل الدور الأساسي للنظام');
      }
      if (dto.permissions !== undefined) {
        const existingPerms = Array.isArray(existing.permissions)
          ? (existing.permissions as string[])
          : [];
        const existingSet = new Set(existingPerms);
        const incomingSet = new Set(dto.permissions);
        const permissionsChanged =
          dto.permissions.length !== existingPerms.length ||
          existingSet.size !== incomingSet.size ||
          dto.permissions.some((p) => !existingSet.has(p));
        if (permissionsChanged) {
          throw new ForbiddenException('لا يمكن تعديل صلاحيات الدور الأساسي للنظام');
        }
      }
      if (dto.parentRoleId !== undefined && dto.parentRoleId !== existing.parentRoleId) {
        throw new BadRequestException('لا يمكن تغيير موقع الدور الأساسي في الشجرة');
      }
      if (
        (dto.nameAr !== undefined && dto.nameAr.trim() !== existing.nameAr) ||
        (dto.nameEn !== undefined && dto.nameEn.trim() !== existing.nameEn)
      ) {
        throw new BadRequestException('لا يمكن تغيير اسم الدور الأساسي للنظام');
      }
    }

    this.assertCanManageTargetRole(existing.permissions, actorScope);

    const parentRoleId =
      dto.parentRoleId !== undefined
        ? await this.validateParentRole(schoolId, dto.parentRoleId, roleId)
        : existing.parentRoleId;

    if (dto.permissions !== undefined) {
      this.assertCanDelegatePermissions(dto.permissions, actorScope);
    }
    const permissions =
      dto.permissions !== undefined
        ? sanitizePermissions(dto.permissions)
        : (existing.permissions as string[]);

    const shouldRevokeAffectedUsers =
      dto.permissions !== undefined || dto.isActive !== undefined;
    let revokedUserIds: string[] = [];

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.customRole.update({
        where: { id: roleId, schoolId },
        data: {
          nameAr: dto.nameAr !== undefined ? dto.nameAr.trim() : existing.nameAr,
          nameEn: dto.nameEn !== undefined ? dto.nameEn.trim() : existing.nameEn,
          description:
            dto.description !== undefined
              ? dto.description.trim() || null
              : existing.description,
          color: dto.color !== undefined ? dto.color.trim() : existing.color,
          parentRoleId,
          permissions,
          isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
        },
        include: {
          _count: { select: { memberships: true } },
        },
      });

      if (shouldRevokeAffectedUsers) {
        revokedUserIds = await revokeCustomRoleUsersTx(tx, schoolId, roleId);
      }

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_ROLE_UPDATED',
          entityType: 'CustomRole',
          entityId: row.id,
          metadata: {
            before: this.snapshotRole(existing),
            after: this.snapshotRole(row),
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );

      return row;
    });

    if (revokedUserIds.length > 0) {
      notifyUsersRevoked(revokedUserIds);
    }

    return {
      ...updated,
      permissions,
      memberCount: updated._count.memberships,
    };
  }

  async deleteRole(
    schoolId: string,
    roleId: string,
    actor?: AuditActorContext,
    actorScope?: RoleActorScope,
  ) {
    const verifiedActor = this.requireActor(actor);
    const existing = await this.prisma.customRole.findFirst({
      where: { id: roleId, schoolId },
      include: { _count: { select: { memberships: true } } },
    });
    if (!existing) {
      throw new NotFoundException('الدور غير موجود');
    }
    if (existing.isSystem || existing.key === 'SCHOOL_ADMIN') {
      throw new BadRequestException('لا يمكن حذف الدور الأساسي للنظام');
    }
    this.assertCanManageTargetRole(existing.permissions, actorScope);
    if (existing._count.memberships > 0) {
      throw new BadRequestException(
        'لا يمكن حذف الدور لأنه مرتبط بموظفين حالياً، انقل الموظفين أولاً',
      );
    }

    let revokedUserIds: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      revokedUserIds = await revokeCustomRoleUsersTx(tx, schoolId, roleId);
      await tx.customRole.delete({ where: { id: roleId, schoolId } });

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_ROLE_DELETED',
          entityType: 'CustomRole',
          entityId: roleId,
          metadata: {
            before: this.snapshotRole(existing),
            after: null,
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );
    });

    if (revokedUserIds.length > 0) {
      notifyUsersRevoked(revokedUserIds);
    }
    return { deleted: true, id: roleId };
  }
}
