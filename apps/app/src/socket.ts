import { io, Socket } from 'socket.io-client';
import { API_URL } from './api';

type SocketRevokedHandler = (message?: string) => void;
let socketRevokedHandler: SocketRevokedHandler | null = null;

export function setSocketRevokedHandler(handler: SocketRevokedHandler | null) {
  socketRevokedHandler = handler;
}

export function createCommunicationSocket(token: string): Socket {
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  const socket = io(`${baseOrigin}/ws/communication`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('session_revoked', (payload?: { message?: string }) => {
    socket.disconnect();
    socketRevokedHandler?.(payload?.message);
  });

  return socket;
}
