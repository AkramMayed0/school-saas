import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../core/decorators/current-user.decorator';
import { RequireModule } from '../../core/decorators/require-module.decorator';
import { RequirePermission, Roles } from '../../core/decorators/roles.decorator';
import { JwtAuthGuard } from '../../core/guards/jwt-auth.guard';
import { ModuleAccessGuard } from '../../core/guards/module-access.guard';
import { RateLimit, RateLimitGuard } from '../../core/guards/rate-limit.guard';
import { RolesGuard } from '../../core/guards/roles.guard';
import { CommunicationService } from './communication.service';
import {
  RegisterDeviceTokenDto,
  SendMessageDto,
  StartConversationDto,
  UpdateMessageDto,
  UpdateTeacherChatSettingsDto,
} from './dto/communication.dto';

@UseGuards(JwtAuthGuard, RolesGuard, ModuleAccessGuard, RateLimitGuard)
@RequireModule(ModuleKey.COMMUNICATION)
@Controller('communication')
export class CommunicationController {
  constructor(private readonly communicationService: CommunicationService) {}

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Get('contacts')
  listContacts(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.communicationService.listContacts(
      req.schoolId,
      user.userId,
      req.schoolRoles,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Get('conversations')
  listConversations(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.communicationService.listConversations(req.schoolId, user.userId);
  }

  @RateLimit(30, 60, 'MESSAGING_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Post('conversations')
  startConversation(
    @Req() req: { schoolId: string; schoolRoles: SchoolRole[] },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: StartConversationDto,
  ) {
    return this.communicationService.startOrGetConversation(
      req.schoolId,
      user.userId,
      req.schoolRoles,
      dto.targetUserId,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Get('conversations/:conversationId/messages')
  getMessages(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('conversationId') conversationId: string,
  ) {
    return this.communicationService.getMessages(
      req.schoolId,
      conversationId,
      user.userId,
    );
  }

  @RateLimit(30, 60, 'MESSAGING_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Post('conversations/:conversationId/messages')
  sendMessage(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.communicationService.sendMessage(
      req.schoolId,
      conversationId,
      user.userId,
      dto,
    );
  }

  @RateLimit(30, 60, 'MESSAGING_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Patch('messages/:messageId')
  updateMessage(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('messageId') messageId: string,
    @Body() dto: UpdateMessageDto,
  ) {
    return this.communicationService.updateMessage(
      req.schoolId,
      messageId,
      user.userId,
      dto.content,
    );
  }

  @RateLimit(20, 60, 'MESSAGING_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Delete('messages/:messageId')
  deleteMessage(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('messageId') messageId: string,
  ) {
    return this.communicationService.deleteMessage(
      req.schoolId,
      messageId,
      user.userId,
    );
  }

  @RateLimit(20, 60, 'MESSAGING_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Delete('conversations/:conversationId')
  deleteConversation(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Param('conversationId') conversationId: string,
  ) {
    return this.communicationService.deleteConversation(
      req.schoolId,
      conversationId,
      user.userId,
    );
  }

  @Roles(SchoolRole.TEACHER)
  @Get('teacher-settings')
  getMySettings(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
  ) {
    return this.communicationService.getMyChatSettings(req.schoolId, user.userId);
  }

  @Roles(SchoolRole.TEACHER)
  @Put('teacher-settings')
  updateMySettings(
    @Req() req: { schoolId: string },
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: UpdateTeacherChatSettingsDto,
  ) {
    return this.communicationService.updateMyChatSettings(
      req.schoolId,
      user.userId,
      dto,
    );
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Get('notifications')
  listNotifications(@CurrentUser() user: AuthUserPayload) {
    return this.communicationService.listNotifications(user.userId);
  }

  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Patch('notifications/:id/read')
  markRead(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    return this.communicationService.markNotificationRead(user.userId, id);
  }

  @RateLimit(20, 60, 'SENSITIVE_WRITE')
  @Roles(SchoolRole.PARENT, SchoolRole.STUDENT)
  @RequirePermission('communication.use')
  @Post('device-tokens')
  registerDeviceToken(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: RegisterDeviceTokenDto,
  ) {
    return this.communicationService.registerDeviceToken(user.userId, dto);
  }
}
