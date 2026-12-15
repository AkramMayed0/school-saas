import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthUserPayload } from '../decorators/current-user.decorator';

const MUST_CHANGE_PASSWORD_ALLOWED_PATHS = new Set([
  '/api/auth/change-password',
  '/api/auth/logout',
  '/api/auth/me',
]);

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = (await super.canActivate(context)) as boolean;
    if (!allowed) {
      return false;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthUserPayload | undefined;
    if (user?.mustChangePassword) {
      const rawPath = String(request.originalUrl || request.url || '').split('?')[0];
      if (!MUST_CHANGE_PASSWORD_ALLOWED_PATHS.has(rawPath)) {
        throw new ForbiddenException(
          'Password change required before accessing this resource',
        );
      }
    }

    return true;
  }
}
