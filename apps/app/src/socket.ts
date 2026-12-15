import { io, Socket } from 'socket.io-client';
import { API_URL } from './api';

let sessionRevokedHandler: ((reason?: string) => void) | null = null;
let schoolDisabledHandler:
  | ((payload?: { schoolId?: string; message?: string }) => void)
  | null = null;
let activeSocketToken: string | null = null;

export function setActiveSocketToken(token: string | null): void {
  activeSocketToken = token;
}

export function setSessionRevokedHandler(
  handler: ((reason?: string) => void) | null,
): void {
  sessionRevokedHandler = handler;
}

export function setSchoolDisabledHandler(
  handler: ((payload?: { schoolId?: string; message?: string }) => void) | null,
): void {
  schoolDisabledHandler = handler;
}

export function createCommunicationSocket(token: string, schoolId?: string): Socket {
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  const socket = io(`${baseOrigin}/ws/communication`, {
    auth: schoolId ? { token, schoolId } : { token },
    transports: ['websocket', 'polling'],
  });
  socket.on('session_revoked', (payload?: { message?: string }) => {
    if (activeSocketToken === null || token !== activeSocketToken) {
      socket.disconnect();
      return;
    }
    socket.disconnect();
    sessionRevokedHandler?.(payload?.message);
  });
  socket.on('school_disabled', (payload?: { schoolId?: string; message?: string }) => {
    if (activeSocketToken === null || token !== activeSocketToken) {
      socket.disconnect();
      return;
    }
    if (schoolId && payload?.schoolId && payload.schoolId !== schoolId) {
      return;
    }
    socket.disconnect();
    schoolDisabledHandler?.(payload);
  });
  return socket;
}
