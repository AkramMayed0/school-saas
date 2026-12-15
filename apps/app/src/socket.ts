import { io, Socket } from 'socket.io-client';
import { API_URL } from './api';

let sessionRevokedHandler: ((reason?: string) => void) | null = null;

export function setSessionRevokedHandler(
  handler: ((reason?: string) => void) | null,
): void {
  sessionRevokedHandler = handler;
}

export function createCommunicationSocket(token: string, schoolId?: string): Socket {
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  const socket = io(`${baseOrigin}/ws/communication`, {
    auth: schoolId ? { token, schoolId } : { token },
    transports: ['websocket', 'polling'],
  });
  socket.on('session_revoked', (payload?: { message?: string }) => {
    sessionRevokedHandler?.(payload?.message);
  });
  return socket;
}
