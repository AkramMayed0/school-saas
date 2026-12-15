import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthUserPayload, CurrentUser } from '../decorators/current-user.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RateLimit, RateLimitGuard } from '../guards/rate-limit.guard';
import { AuthService } from './auth.service';
import {
  ActivateParentDto,
  ChangePasswordDto,
  LinkChildDto,
  LoginDto,
} from './dto/auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60, 'AUTH_LOGIN')
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @UseGuards(RateLimitGuard)
  @RateLimit(10, 60, 'AUTH_ONBOARDING')
  @Post('activate-parent')
  activateParent(@Body() dto: ActivateParentDto) {
    return this.authService.activateParentWithCode(dto);
  }

  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(10, 60, 'AUTH_ONBOARDING')
  @Post('link-child')
  linkChild(@CurrentUser() user: AuthUserPayload, @Body() dto: LinkChildDto) {
    return this.authService.linkChildWithCode(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(10, 60, 'AUTH_ONBOARDING')
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.userId, dto);
  }

  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit(60, 60, 'SENSITIVE_READ')
  @Get('me')
  me(@CurrentUser() user: AuthUserPayload) {
    return this.authService.getMe(user.userId);
  }
}
