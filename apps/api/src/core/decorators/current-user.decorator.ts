import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { MinistryPermissions } from '@school-saas/shared';

export interface AuthUserPayload {
  userId: string;
  username: string;
  fullName: string;
  isSuperAdmin: boolean;
  isMinistryAdmin: boolean;
  ministryPermissions?: MinistryPermissions;
  mustChangePassword?: boolean;
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthUserPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthUserPayload | undefined;
    if (!user) return undefined;
    return data ? user[data] : user;
  },
);
