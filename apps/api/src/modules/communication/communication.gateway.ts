import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.service';

type JoinRoomPayload =
  | string
  | {
      conversationId?: string;
      groupId?: string;
      id?: string;
      schoolId?: string;
    };

type JoinAck =
  | { ok: true; room: string }
  | { ok: false; code: 'UNAUTHORIZED' | 'BAD_REQUEST' | 'FORBIDDEN'; error: string };

const GROUP_ADMIN_ROLES: ReadonlySet<SchoolRole> = new Set([
  SchoolRole.SCHOOL_ADMIN,
  SchoolRole.VICE_PRINCIPAL,
]);

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/ws/communication',
})
export class CommunicationGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.headers?.authorization?.replace('Bearer ', '') ?? '');
      if (!token) {
        client.disconnect();
        return;
      }
      const payload = this.jwtService.verify<{ sub: string }>(token, {
        secret: process.env.JWT_SECRET || 'dev-school-saas-super-secret-key',
      });
      client.data.userId = payload.sub;
      const handshakeSchoolId =
        (typeof client.handshake.auth?.schoolId === 'string' &&
          client.handshake.auth.schoolId.trim()) ||
        (typeof client.handshake.headers?.['x-school-id'] === 'string' &&
          client.handshake.headers['x-school-id'].trim()) ||
        undefined;
      if (handshakeSchoolId) {
        client.data.schoolId = handshakeSchoolId;
      }
      client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(_client: Socket) {
    // Cleanup handled automatically by Socket.io
  }

  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    client: Socket,
    payload: JoinRoomPayload,
  ): Promise<JoinAck> {
    const userId = client.data.userId as string | undefined;
    if (!userId) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'UNAUTHORIZED',
        'Unauthenticated socket connection',
      );
    }

    const { targetId: conversationId, requestedSchoolId } =
      this.extractJoinTarget(client, payload, 'conversationId');
    if (!conversationId) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'BAD_REQUEST',
        'Missing conversationId',
      );
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        schoolId: true,
        school: { select: { isActive: true } },
        participants: {
          where: { userId },
          select: { id: true },
        },
      },
    });

    if (
      !conversation ||
      !conversation.school.isActive ||
      (requestedSchoolId && conversation.schoolId !== requestedSchoolId)
    ) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'FORBIDDEN',
        'Conversation not accessible in this school',
      );
    }

    const roles = await this.verifyMembershipAndModule(
      conversation.schoolId,
      userId,
      ModuleKey.COMMUNICATION,
    );
    if (!roles || conversation.participants.length === 0) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'FORBIDDEN',
        'You are not a participant in this conversation',
      );
    }

    const room = `conv:${conversationId}`;
    await client.join(room);
    return { ok: true, room };
  }

  @SubscribeMessage('join_group')
  async handleJoinGroup(
    client: Socket,
    payload: JoinRoomPayload,
  ): Promise<JoinAck> {
    const userId = client.data.userId as string | undefined;
    if (!userId) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'UNAUTHORIZED',
        'Unauthenticated socket connection',
      );
    }

    const { targetId: groupId, requestedSchoolId } = this.extractJoinTarget(
      client,
      payload,
      'groupId',
    );
    if (!groupId) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'BAD_REQUEST',
        'Missing groupId',
      );
    }

    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        schoolId: true,
        parentsVisible: true,
        school: { select: { isActive: true } },
      },
    });

    if (
      !group ||
      !group.school.isActive ||
      (requestedSchoolId && group.schoolId !== requestedSchoolId)
    ) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'FORBIDDEN',
        'Group not accessible in this school',
      );
    }

    const roles = await this.verifyMembershipAndModule(
      group.schoolId,
      userId,
      ModuleKey.GROUPS,
    );
    if (!roles) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'FORBIDDEN',
        'Groups module or school membership is inactive',
      );
    }

    const hasAccess = await this.hasGroupRoomAccess(
      group.schoolId,
      group.id,
      group.parentsVisible,
      userId,
      roles,
    );
    if (!hasAccess) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'FORBIDDEN',
        'You do not have access to this group',
      );
    }

    const room = `group:${groupId}`;
    await client.join(room);
    return { ok: true, room };
  }

  private extractJoinTarget(
    client: Socket,
    payload: JoinRoomPayload,
    idKey: 'conversationId' | 'groupId',
  ): { targetId?: string; requestedSchoolId?: string } {
    const handshakeSchoolId =
      typeof client.data.schoolId === 'string' && client.data.schoolId.trim()
        ? client.data.schoolId.trim()
        : undefined;

    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      return {
        targetId: trimmed || undefined,
        requestedSchoolId: handshakeSchoolId,
      };
    }

    if (payload && typeof payload === 'object') {
      const rawId = payload[idKey] ?? payload.id;
      const targetId =
        typeof rawId === 'string' && rawId.trim() ? rawId.trim() : undefined;
      const payloadSchoolId =
        typeof payload.schoolId === 'string' && payload.schoolId.trim()
          ? payload.schoolId.trim()
          : undefined;
      return {
        targetId,
        requestedSchoolId: payloadSchoolId ?? handshakeSchoolId,
      };
    }

    return { requestedSchoolId: handshakeSchoolId };
  }

  private async verifyMembershipAndModule(
    schoolId: string,
    userId: string,
    moduleKey: ModuleKey,
  ): Promise<SchoolRole[] | null> {
    const [membership, schoolModule] = await Promise.all([
      this.prisma.schoolMembership.findUnique({
        where: { userId_schoolId: { userId, schoolId } },
        select: {
          isActive: true,
          user: { select: { isActive: true } },
          roles: { select: { role: true } },
        },
      }),
      this.prisma.schoolModule.findUnique({
        where: { schoolId_moduleKey: { schoolId, moduleKey } },
        select: { isActive: true, expiresAt: true },
      }),
    ]);

    if (!membership || !membership.isActive || !membership.user.isActive) {
      return null;
    }
    if (!schoolModule || !schoolModule.isActive) {
      return null;
    }
    if (schoolModule.expiresAt && schoolModule.expiresAt < new Date()) {
      return null;
    }

    return membership.roles.map((r) => r.role);
  }

  private async hasGroupRoomAccess(
    schoolId: string,
    groupId: string,
    parentsVisible: boolean,
    userId: string,
    roles: SchoolRole[],
  ): Promise<boolean> {
    if (roles.some((r) => GROUP_ADMIN_ROLES.has(r))) {
      return true;
    }

    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { id: true },
    });
    if (member) {
      return true;
    }

    if (roles.includes(SchoolRole.PARENT) && parentsVisible) {
      const childLink = await this.prisma.parentStudentLink.findFirst({
        where: {
          schoolId,
          parentUserId: userId,
          studentProfile: {
            user: {
              groupMemberships: { some: { groupId } },
            },
          },
        },
        select: { id: true },
      });
      if (childLink) {
        return true;
      }
    }

    return false;
  }

  private denyRoomJoin(
    client: Socket,
    event: 'join_conversation' | 'join_group',
    code: 'UNAUTHORIZED' | 'BAD_REQUEST' | 'FORBIDDEN',
    error: string,
  ): JoinAck {
    client.emit('exception', { status: 'error', event, code, message: error });
    return { ok: false, code, error };
  }

  emitGroupPost(groupId: string, post: unknown) {
    if (!this.server) return;
    this.server.to(`group:${groupId}`).emit('group_post', { groupId, post });
  }

  emitGroupComment(groupId: string, postId: string, comment: unknown) {
    if (!this.server) return;
    this.server.to(`group:${groupId}`).emit('group_comment', { groupId, postId, comment });
  }

  emitNewMessage(conversationId: string, recipientUserIds: string[], message: unknown) {
    if (!this.server) return;
    this.server.to(`conv:${conversationId}`).emit('new_message', message);
    for (const uid of recipientUserIds) {
      this.server.to(`user:${uid}`).emit('new_message', message);
    }
  }

  emitNotification(userId: string, notification: unknown) {
    if (!this.server) return;
    this.server.to(`user:${userId}`).emit('notification', notification);
  }
}
