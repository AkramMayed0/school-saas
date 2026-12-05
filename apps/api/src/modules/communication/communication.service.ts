import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ModuleKey, Prisma, SchoolRole } from '@prisma/client';
import { AccessScopeService } from '../../core/access-scope/access-scope.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CommunicationGateway } from './communication.gateway';
import {
  RegisterDeviceTokenDto,
  SendMessageDto,
  UpdateTeacherChatSettingsDto,
} from './dto/communication.dto';

@Injectable()
export class CommunicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: CommunicationGateway,
    private readonly accessScope: AccessScopeService,
  ) {}

  async listContacts(
    schoolId: string,
    currentUserId: string,
    schoolRoles: SchoolRole[],
  ) {
    const callerIsStaff = this.accessScope.isStaff(schoolRoles);
    const memberships = await this.prisma.schoolMembership.findMany({
      where: {
        schoolId,
        isActive: true,
        userId: { not: currentUserId },
      },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
        roles: true,
      },
    });

    return memberships
      .filter((m) =>
        callerIsStaff
          ? true
          : this.accessScope.isStaff(m.roles.map((r) => r.role)),
      )
      .map((m) => ({
        userId: m.user.id,
        fullName: m.user.fullName,
        username: m.user.username,
        roles: m.roles.map((r) => r.role),
      }));
  }

  async listConversations(schoolId: string, userId: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        schoolId,
        participants: { some: { userId, archivedAt: null } },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, username: true } },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return conversations.map((c) => {
      const me = c.participants.find((p) => p.userId === userId);
      const other = c.participants.find((p) => p.userId !== userId)?.user ?? null;
      const latest = c.messages[0] ?? null;
      const lastMessage =
        latest && (!me?.clearedAt || latest.createdAt > me.clearedAt)
          ? latest
          : null;
      return {
        id: c.id,
        schoolId: c.schoolId,
        otherUser: other,
        lastMessage,
        updatedAt: c.updatedAt,
      };
    });
  }

  async startOrGetConversation(
    schoolId: string,
    userId: string,
    schoolRoles: SchoolRole[],
    targetUserId: string,
  ) {
    if (userId === targetUserId) {
      throw new BadRequestException('Cannot start a conversation with yourself');
    }

    const targetMembership = await this.prisma.schoolMembership.findUnique({
      where: { userId_schoolId: { userId: targetUserId, schoolId } },
      include: { roles: true },
    });
    if (!targetMembership || !targetMembership.isActive) {
      throw new NotFoundException('Target user is not an active member of this school');
    }

    const callerIsStaff = this.accessScope.isStaff(schoolRoles);
    const targetIsStaff = this.accessScope.isStaff(
      targetMembership.roles.map((r) => r.role),
    );
    if (!callerIsStaff && !targetIsStaff) {
      throw new ForbiddenException(
        'Students and parents can only start direct conversations with school staff',
      );
    }

    const existing = await this.prisma.conversation.findFirst({
      where: {
        schoolId,
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: targetUserId } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, username: true } },
          },
        },
      },
    });

    if (existing) {
      const myParticipant = existing.participants.find((p) => p.userId === userId);
      if (myParticipant?.archivedAt) {
        await this.prisma.conversationParticipant.update({
          where: { id: myParticipant.id },
          data: { archivedAt: null },
        });
      }
      return existing;
    }

    return this.prisma.conversation.create({
      data: {
        schoolId,
        participants: {
          create: [{ userId }, { userId: targetUserId }],
        },
      },
      include: {
        participants: {
          include: {
            user: { select: { id: true, fullName: true, username: true } },
          },
        },
      },
    });
  }

  async getMessages(schoolId: string, conversationId: string, userId: string) {
    const participant = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: { conversation: true },
    });

    if (!participant || participant.conversation.schoolId !== schoolId) {
      throw new ForbiddenException('Access denied to this conversation');
    }

    await this.prisma.conversationParticipant.update({
      where: { id: participant.id },
      data: { lastReadAt: new Date() },
    });

    return this.prisma.directMessage.findMany({
      where: {
        conversationId,
        ...(participant.clearedAt
          ? { createdAt: { gt: participant.clearedAt } }
          : {}),
      },
      include: {
        sender: { select: { id: true, fullName: true, username: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateMessage(
    schoolId: string,
    messageId: string,
    userId: string,
    content: string,
  ) {
    const msg = await this.prisma.directMessage.findFirst({
      where: { id: messageId },
      include: { conversation: true },
    });
    if (!msg || msg.conversation.schoolId !== schoolId) {
      throw new NotFoundException('Message not found');
    }
    if (msg.senderId !== userId) {
      throw new ForbiddenException('You can only edit your own messages');
    }
    if (msg.deletedAt) {
      throw new BadRequestException('Cannot edit a deleted message');
    }
    return this.prisma.directMessage.update({
      where: { id: messageId },
      data: { content: content.trim() },
    });
  }

  async deleteMessage(schoolId: string, messageId: string, userId: string) {
    const msg = await this.prisma.directMessage.findFirst({
      where: { id: messageId },
      include: {
        conversation: { include: { participants: true } },
      },
    });
    if (
      !msg ||
      msg.conversation.schoolId !== schoolId ||
      !msg.conversation.participants.some((p) => p.userId === userId)
    ) {
      throw new NotFoundException('Message not found');
    }
    if (msg.senderId !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    if (!msg.deletedAt) {
      await this.prisma.directMessage.update({
        where: { id: messageId },
        data: {
          deletedAt: new Date(),
          content: 'تم حذف هذه الرسالة',
          attachments: Prisma.DbNull,
        },
      });
    }
    return { success: true };
  }

  async deleteConversation(
    schoolId: string,
    conversationId: string,
    userId: string,
  ) {
    const participant = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: { conversation: { select: { schoolId: true } } },
    });
    if (!participant || participant.conversation.schoolId !== schoolId) {
      throw new NotFoundException('Conversation not found');
    }
    const now = new Date();
    await this.prisma.conversationParticipant.update({
      where: { id: participant.id },
      data: {
        archivedAt: now,
        clearedAt: now,
        lastReadAt: now,
      },
    });
    return { success: true };
  }

  async sendMessage(
    schoolId: string,
    conversationId: string,
    userId: string,
    dto: SendMessageDto,
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        schoolId,
        participants: { some: { userId } },
      },
      include: {
        participants: true,
      },
    });

    if (!conversation) {
      throw new ForbiddenException('Access denied to this conversation');
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.directMessage.create({
        data: {
          conversationId,
          senderId: userId,
          content: dto.content.trim(),
        },
        include: {
          sender: { select: { id: true, fullName: true, username: true } },
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      });

      await tx.conversationParticipant.updateMany({
        where: { conversationId, archivedAt: { not: null } },
        data: { archivedAt: null },
      });

      return msg;
    });

    const recipientIds = conversation.participants
      .map((p) => p.userId)
      .filter((id) => id !== userId);

    this.gateway.emitNewMessage(conversationId, recipientIds, message);

    let autoReply: string | null = null;
    for (const recipientId of recipientIds) {
      const notif = await this.prisma.notification.create({
        data: {
          schoolId,
          userId: recipientId,
          title: `رسالة جديدة من ${message.sender.fullName}`,
          body: message.content.slice(0, 140),
          type: 'DIRECT_MESSAGE',
          data: { conversationId },
        },
      });
      this.gateway.emitNotification(recipientId, notif);

      const settings = await this.prisma.teacherChatSettings.findUnique({
        where: {
          schoolId_teacherUserId: { schoolId, teacherUserId: recipientId },
        },
      });
      if (settings && this.isOutsideWorkHours(settings)) {
        autoReply =
          settings.autoReplyMessage ||
          `المعلم خارج أوقات الدوام حالياً (${settings.startTime} - ${settings.endTime}). سيتم الرد في أقرب وقت.`;
      }
    }

    return {
      message,
      outsideWorkHoursReply: autoReply,
    };
  }

  async getMyChatSettings(schoolId: string, userId: string) {
    const settings = await this.prisma.teacherChatSettings.findUnique({
      where: { schoolId_teacherUserId: { schoolId, teacherUserId: userId } },
    });
    return (
      settings ?? {
        schoolId,
        teacherUserId: userId,
        workDays: [0, 1, 2, 3, 4],
        startTime: '07:30',
        endTime: '14:30',
        autoReplyMessage: null,
      }
    );
  }

  async updateMyChatSettings(
    schoolId: string,
    userId: string,
    dto: UpdateTeacherChatSettingsDto,
  ) {
    return this.prisma.teacherChatSettings.upsert({
      where: { schoolId_teacherUserId: { schoolId, teacherUserId: userId } },
      update: {
        ...(dto.workDays !== undefined ? { workDays: dto.workDays } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.autoReplyMessage !== undefined
          ? { autoReplyMessage: dto.autoReplyMessage }
          : {}),
      },
      create: {
        schoolId,
        teacherUserId: userId,
        workDays: dto.workDays ?? [0, 1, 2, 3, 4],
        startTime: dto.startTime ?? '07:30',
        endTime: dto.endTime ?? '14:30',
        autoReplyMessage: dto.autoReplyMessage ?? null,
      },
    });
  }

  async listNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markNotificationRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
    return { success: true };
  }

  async registerDeviceToken(userId: string, dto: RegisterDeviceTokenDto) {
    return this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      update: { userId, platform: dto.platform },
      create: { userId, token: dto.token, platform: dto.platform },
    });
  }

  /**
   * Event-driven integration: listens to `student.absent` from Attendance module
   * and notifies parents only if the school has COMMUNICATION active.
   */
  @OnEvent('student.absent')
  async handleStudentAbsent(payload: {
    schoolId: string;
    studentProfileId: string;
    studentName: string;
    date: string;
  }) {
    const mod = await this.prisma.schoolModule.findUnique({
      where: {
        schoolId_moduleKey: {
          schoolId: payload.schoolId,
          moduleKey: ModuleKey.COMMUNICATION,
        },
      },
    });
    if (!mod || !mod.isActive) return;

    const links = await this.prisma.parentStudentLink.findMany({
      where: { schoolId: payload.schoolId, studentProfileId: payload.studentProfileId },
      select: { parentUserId: true },
    });

    for (const link of links) {
      const notif = await this.prisma.notification.create({
        data: {
          schoolId: payload.schoolId,
          userId: link.parentUserId,
          title: 'تنبيه غياب طالب',
          body: `تم تسجيل غياب الطالب ${payload.studentName} بتاريخ ${payload.date}.`,
          type: 'STUDENT_ABSENT',
          data: { studentProfileId: payload.studentProfileId, date: payload.date },
        },
      });
      this.gateway.emitNotification(link.parentUserId, notif);
    }
  }

  private isOutsideWorkHours(settings: {
    workDays: unknown;
    startTime: string;
    endTime: string;
  }): boolean {
    const now = new Date();
    const day = now.getDay();
    const days = Array.isArray(settings.workDays) ? settings.workDays : [0, 1, 2, 3, 4];
    if (!days.includes(day)) return true;

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentTime = `${hh}:${mm}`;
    return currentTime < settings.startTime || currentTime > settings.endTime;
  }
}
