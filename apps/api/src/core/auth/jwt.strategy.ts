import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { normalizeMinistryPermissions } from '@school-saas/shared';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { getJwtSecret } from '../config/security-config';
import { AuthUserPayload } from '../decorators/current-user.decorator';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: {
    sub: string;
    username: string;
    fullName: string;
    isSuperAdmin: boolean;
    tv?: number;
  }): Promise<AuthUserPayload> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        fullName: true,
        isSuperAdmin: true,
        isMinistryAdmin: true,
        ministryPermissions: true,
        isActive: true,
        mustChangePassword: true,
        tokenVersion: true,
      },
    });

    if (
      !user ||
      !user.isActive ||
      (payload.tv ?? 0) !== user.tokenVersion
    ) {
      throw new UnauthorizedException(
        'تم إنهاء الجلسة أو تعطيل الحساب، يرجى تسجيل الدخول مجدداً',
      );
    }

    return {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      isSuperAdmin: user.isSuperAdmin,
      isMinistryAdmin: user.isMinistryAdmin,
      ministryPermissions: user.isMinistryAdmin
        ? normalizeMinistryPermissions(user.ministryPermissions)
        : undefined,
      mustChangePassword: user.mustChangePassword,
    };
  }
}
