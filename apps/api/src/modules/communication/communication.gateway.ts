import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleKey, SchoolRole } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import {
  nextSocketAuthSeq,
  registerSchoolRevocationListener,
  registerSessionRevocationListener,
} from '../../core/auth/session-revocation';
import { buildCorsOptions, getJwtSecret } from '../../core/config/security-config';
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
  cors: buildCorsOptions(),
  namespace: '/ws/communication',
})
export class CommunicationGateway
  implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;
  private readonly logger = new Logger(CommunicationGateway.name);
  private readonly connectionChecks = new WeakMap<Socket, Promise<void>>();
  private readonly schoolSockets = new Map<string, Set<Socket>>();
  private unsubscribeRevocation?: () => void;
  private unsubscribeSchoolRevocation?: () => void;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.unsubscribeRevocation = registerSessionRevocationListener(
      (userIds) => this.disconnectUsers(userIds),
    );
    this.unsubscribeSchoolRevocation = registerSchoolRevocationListener(
      (schoolId, maxAuthSeq) => this.disconnectSchoolSessions(schoolId, maxAuthSeq),
    );
  }

  onModuleDestroy() {
    this.unsubscribeRevocation?.();
    this.unsubscribeRevocation = undefined;
    this.unsubscribeSchoolRevocation?.();
    this.unsubscribeSchoolRevocation = undefined;
  }

  private trackSchoolSocket(schoolId: string, client: Socket): void {
    let set = this.schoolSockets.get(schoolId);
    if (!set) {
      set = new Set<Socket>();
      this.schoolSockets.set(schoolId, set);
    }
    set.add(client);
  }

  async disconnectSchoolSessions(schoolId: string, maxAuthSeq?: number): Promise<void> {
    if (!schoolId) return;
    const tracked = this.schoolSockets.get(schoolId);
    const targets = new Set<any>(tracked ?? []);
    if (this.server) {
      try {
        const fetched = await this.server.in(`school:${schoolId}`).fetchSockets();
        for (const s of fetched) targets.add(s);
      } catch {
        // Ignore adapter fetch errors when server is mocked/closing
      }
    }
    for (const socket of targets) {
      if (
        maxAuthSeq !== undefined &&
        typeof socket.data?.authSeq === 'number' &&
        socket.data.authSeq > maxAuthSeq
      ) {
        continue;
      }
      if (socket.data) {
        socket.data.revoked = true;
      }
      if (typeof socket.leave === 'function') {
        try {
          socket.leave(`school:${schoolId}`);
        } catch {
          // Ignore room leave errors
        }
      }
      tracked?.delete(socket);
      try {
        socket.emit('school_disabled', {
          schoolId,
          code: 'SCHOOL_DISABLED',
          message: 'تم تعطيل المدرسة',
        });
      } catch {
        // Ignore emit errors on closing sockets
      }
      if ('nsp' in socket) {
        setTimeout(() => socket.disconnect(true), 25);
      } else {
        socket.disconnect(true);
      }
    }
    if (tracked && tracked.size === 0) {
      this.schoolSockets.delete(schoolId);
    }
  }

  async disconnectUsers(userIds: readonly string[]): Promise<void> {
    if (!this.server || userIds.length === 0) return;
    const rooms = Array.from(new Set(userIds)).map((id) => `user:${id}`);
    try {
      const sockets = await this.server.in(rooms).fetchSockets();
      for (const socket of sockets) {
        if (socket.data) {
          socket.data.revoked = true;
        }
        try {
          socket.emit('session_revoked', {
            code: 'SESSION_REVOKED',
            message: 'تم إنهاء الجلسة، يرجى إعادة تسجيل الدخول',
          });
        } catch {
          // Ignore emit errors on closing sockets
        }
        if ('nsp' in socket) {
          setTimeout(() => socket.disconnect(true), 25);
        } else {
          socket.disconnect(true);
        }
      }
    } catch {
      this.logger.warn('Unable to disconnect revoked WebSocket sessions');
    }
  }

  async handleConnection(client: Socket) {
    const check = this.authenticateConnection(client);
    this.connectionChecks.set(client, check);
    await check;
  }

  private async authenticateConnection(client: Socket) {
    client.data.authSeq = nextSocketAuthSeq();
    try {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.headers?.authorization?.replace('Bearer ', '') ?? '');
      if (!token) {
        client.disconnect();
        return;
      }
      const payload = this.jwtService.verify<{ sub: string; tv?: number; exp?: number }>(token, {
        secret: getJwtSecret(),
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          isActive: true,
          mustChangePassword: true,
          tokenVersion: true,
        },
      });
      if (
        !user ||
        !user.isActive ||
        user.mustChangePassword ||
        (payload.tv ?? 0) !== user.tokenVersion
      ) {
        client.disconnect();
        return;
      }
      const handshakeSchoolId =
        (typeof client.handshake.auth?.schoolId === 'string' &&
          client.handshake.auth.schoolId.trim()) ||
        (typeof client.handshake.headers?.['x-school-id'] === 'string' &&
          client.handshake.headers['x-school-id'].trim()) ||
        undefined;
      if (handshakeSchoolId) {
        const membership = await this.prisma.schoolMembership.findUnique({
          where: { userId_schoolId: { userId: user.id, schoolId: handshakeSchoolId } },
          select: { isActive: true, school: { select: { isActive: true } } },
        });
        if (!membership?.isActive || !membership.school.isActive) {
          client.disconnect();
          return;
        }
        client.data.schoolId = handshakeSchoolId;
        this.trackSchoolSocket(handshakeSchoolId, client);
      }
      client.data.userId = user.id;
      client.data.tokenVersion = payload.tv ?? 0;
      client.data.tokenExpiresAt = payload.exp;
      client.join(`user:${user.id}`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    for (const [schoolId, set] of this.schoolSockets.entries()) {
      set.delete(client);
      if (set.size === 0) {
        this.schoolSockets.delete(schoolId);
      }
    }
  }

  private async getCurrentUserId(client: {
    data: Socket['data'];
    disconnect(close?: boolean): unknown;
  }): Promise<string | undefined> {
    if (client.data.revoked) return undefined;
    const userId = client.data.userId as string | undefined;
    if (!userId) return undefined;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, mustChangePassword: true, tokenVersion: true },
    });
    const expiresAt = client.data.tokenExpiresAt as number | undefined;
    if (
      !user?.isActive ||
      user.mustChangePassword ||
      user.tokenVersion !== client.data.tokenVersion ||
      (expiresAt !== undefined && expiresAt * 1000 <= Date.now())
    ) {
      client.disconnect(true);
      return undefined;
    }

    const pinnedSchoolId =
      typeof client.data.schoolId === 'string' && client.data.schoolId.trim()
        ? client.data.schoolId.trim()
        : undefined;
    if (pinnedSchoolId) {
      const membership = await this.prisma.schoolMembership.findUnique({
        where: { userId_schoolId: { userId, schoolId: pinnedSchoolId } },
        select: { isActive: true, school: { select: { isActive: true } } },
      });
      if (!membership?.isActive || !membership.school.isActive) {
        client.disconnect(true);
        return undefined;
      }
    }

    return userId;
  }

  @SubscribeMessage('join_conversation')
  async handleJoinConversation(
    client: Socket,
    payload: JoinRoomPayload,
  ): Promise<JoinAck> {
    await this.connectionChecks.get(client);
    const userId = await this.getCurrentUserId(client);
    if (!userId) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'UNAUTHORIZED',
        'Unauthenticated socket connection',
      );
    }

    const { targetId: conversationId, requestedSchoolId, contextMismatch } =
      this.extractJoinTarget(client, payload, 'conversationId');
    if (contextMismatch) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'FORBIDDEN',
        'School context mismatch',
      );
    }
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

    const pinned = await this.pinSocketSchoolContext(client, conversation.schoolId);
    if (!pinned) {
      return this.denyRoomJoin(
        client,
        'join_conversation',
        'FORBIDDEN',
        'Socket is already bound to a different school context',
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
    await this.connectionChecks.get(client);
    const userId = await this.getCurrentUserId(client);
    if (!userId) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'UNAUTHORIZED',
        'Unauthenticated socket connection',
      );
    }

    const { targetId: groupId, requestedSchoolId, contextMismatch } =
      this.extractJoinTarget(client, payload, 'groupId');
    if (contextMismatch) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'FORBIDDEN',
        'School context mismatch',
      );
    }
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

    const pinned = await this.pinSocketSchoolContext(client, group.schoolId);
    if (!pinned) {
      return this.denyRoomJoin(
        client,
        'join_group',
        'FORBIDDEN',
        'Socket is already bound to a different school context',
      );
    }

    const room = `group:${groupId}`;
    await client.join(room);
    return { ok: true, room };
  }

  private async pinSocketSchoolContext(client: Socket, schoolId: string): Promise<boolean> {
    const current =
      typeof client.data.schoolId === 'string' && client.data.schoolId.trim()
        ? client.data.schoolId.trim()
        : undefined;
    if (current && current !== schoolId) {
      return false;
    }
    if (!current) {
      client.data.schoolId = schoolId;
      await client.join(`school:${schoolId}`);
    }
    this.trackSchoolSocket(schoolId, client);
    return true;
  }

  private extractJoinTarget(
    client: Socket,
    payload: JoinRoomPayload,
    idKey: 'conversationId' | 'groupId',
  ): {
    targetId?: string;
    requestedSchoolId?: string;
    contextMismatch?: boolean;
  } {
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
      if (
        handshakeSchoolId &&
        payloadSchoolId &&
        handshakeSchoolId !== payloadSchoolId
      ) {
        return { targetId, requestedSchoolId: handshakeSchoolId, contextMismatch: true };
      }
      return {
        targetId,
        requestedSchoolId: handshakeSchoolId ?? payloadSchoolId,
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
    return this.emitToGroup(groupId, 'group_post', { groupId, post });
  }

  emitGroupComment(groupId: string, postId: string, comment: unknown) {
    return this.emitToGroup(groupId, 'group_comment', { groupId, postId, comment });
  }

  emitNewMessage(conversationId: string, recipientUserIds: string[], message: unknown) {
    return this.broadcast(
      [`conv:${conversationId}`, ...recipientUserIds.map((id) => `user:${id}`)],
      'new_message',
      message,
      async () => {
        const conversation = await this.prisma.conversation.findUnique({
          where: { id: conversationId },
          select: {
            schoolId: true,
            school: { select: { isActive: true } },
            participants: { select: { userId: true } },
          },
        });
        if (!conversation?.school.isActive) return null;
        const participants = new Set(conversation.participants.map((p) => p.userId));
        return {
          schoolId: conversation.schoolId,
          allows: async (userId: string) => participants.has(userId) &&
            Boolean(await this.verifyMembershipAndModule(conversation.schoolId, userId, ModuleKey.COMMUNICATION)),
        };
      },
    );
  }

  async emitNotification(userId: string, notification: { schoolId: string | null }) {
    const { schoolId } = notification;
    if (!schoolId) return;
    return this.broadcast([`user:${userId}`], 'notification', notification, async () => ({
      schoolId,
      allows: async (connectedUserId) => {
        if (connectedUserId !== userId) return false;
        const membership = await this.prisma.schoolMembership.findUnique({
          where: { userId_schoolId: { userId, schoolId } },
          select: { isActive: true, school: { select: { isActive: true } } },
        });
        return Boolean(membership?.isActive && membership.school.isActive);
      },
    }));
  }

  private async emitToGroup(groupId: string, event: string, payload: unknown) {
    await this.broadcast([`group:${groupId}`], event, payload, async () => {
      const group = await this.prisma.group.findUnique({
        where: { id: groupId },
        select: { schoolId: true, parentsVisible: true, school: { select: { isActive: true } } },
      });
      if (!group?.school.isActive) return null;
      return {
        schoolId: group.schoolId,
        allows: async (userId) => {
          const roles = await this.verifyMembershipAndModule(group.schoolId, userId, ModuleKey.GROUPS);
          return Boolean(roles && await this.hasGroupRoomAccess(
            group.schoolId, groupId, group.parentsVisible, userId, roles,
          ));
        },
      };
    });
  }

  private async broadcast(
    rooms: string[],
    event: string,
    payload: unknown,
    loadScope: () => Promise<{
      schoolId: string;
      allows(userId: string): Promise<boolean>;
    } | null>,
  ) {
    if (!this.server) return;
    try {
      const sockets = await this.server.in(rooms).fetchSockets();
      if (sockets.length === 0) return;
      const scope = await loadScope();
      if (!scope) return;
      const decisions = new Map<string, Promise<boolean>>();
      await Promise.all(
        sockets.map(async (socket) => {
          if (socket.data.revoked) {
            return;
          }
          if (socket.data.schoolId && socket.data.schoolId !== scope.schoolId) {
            for (const room of rooms) {
              if (!room.startsWith('user:')) {
                socket.leave(room);
              }
            }
            return;
          }
          const userId = await this.getCurrentUserId(socket);
          if (!userId) return;
          let allowed = decisions.get(userId);
          if (!allowed) {
            allowed = scope.allows(userId);
            decisions.set(userId, allowed);
          }
          if (await allowed) {
            socket.emit(event, payload);
          } else {
            for (const room of rooms) {
              if (!room.startsWith('user:')) {
                socket.leave(room);
              }
            }
          }
        }),
      );
    } catch {
      this.logger.warn(`Unable to deliver authorized ${event} event`);
    }
  }
}
