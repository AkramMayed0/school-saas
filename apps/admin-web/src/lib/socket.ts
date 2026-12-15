import { io, Socket } from 'socket.io-client';
import { API_URL, getSession, handleSessionInvalidated } from './api';

export function createCommunicationSocket(): Socket | null {
  const token = getSession()?.accessToken;
  if (!token) return null;
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  const socket = io(`${baseOrigin}/ws/communication`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('session_revoked', (payload?: { message?: string }) => {
    socket.disconnect();
    handleSessionInvalidated(payload?.message);
  });

  return socket;
}
