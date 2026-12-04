import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/ws/communication',
})
export class CommunicationGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  constructor(private readonly jwtService: JwtService) {}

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
      client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(_client: Socket) {
    // Cleanup handled automatically by Socket.io
  }

  @SubscribeMessage('join_conversation')
  handleJoinConversation(client: Socket, conversationId: string) {
    if (conversationId) {
      client.join(`conv:${conversationId}`);
    }
  }

  @SubscribeMessage('join_group')
  handleJoinGroup(client: Socket, groupId: string) {
    if (groupId) {
      client.join(`group:${groupId}`);
    }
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
