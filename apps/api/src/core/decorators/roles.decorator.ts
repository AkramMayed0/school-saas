import { SetMetadata } from '@nestjs/common';
import { SchoolRole } from '@prisma/client';

export const ROLES_KEY = 'school_roles';
export const Roles = (...roles: SchoolRole[]) => SetMetadata(ROLES_KEY, roles);

export const SUPER_ADMIN_KEY = 'super_admin_only';
export const SuperAdminOnly = () => SetMetadata(SUPER_ADMIN_KEY, true);

export const MINISTRY_KEY = 'ministry_only';
export const MinistryOnly = () => SetMetadata(MINISTRY_KEY, true);
