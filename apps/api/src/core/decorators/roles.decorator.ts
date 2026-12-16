import { SetMetadata } from '@nestjs/common';
import { SchoolRole } from '@prisma/client';

export const ROLES_KEY = 'school_roles';
export const Roles = (...roles: SchoolRole[]) => SetMetadata(ROLES_KEY, roles);

export const PERMISSIONS_KEY = 'school_permissions';
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const SUPER_ADMIN_KEY = 'super_admin_only';
export const SuperAdminOnly = () => SetMetadata(SUPER_ADMIN_KEY, true);

export const MINISTRY_KEY = 'ministry_only';
export const MinistryOnly = () => SetMetadata(MINISTRY_KEY, true);

/**
 * Explicit access policy for routes protected by RolesGuard that legitimately
 * require an authenticated user without a school-scoped role or platform admin role
 * (e.g., GET /api/tenants/modules).
 */
export const AUTHENTICATED_ONLY_KEY = 'authenticated_only';
export const AuthenticatedOnly = () => SetMetadata(AUTHENTICATED_ONLY_KEY, true);
