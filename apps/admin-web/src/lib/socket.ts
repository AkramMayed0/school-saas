import { io, Socket } from 'socket.io-client';
import { API_URL, getSession } from './api';

export function createCommunicationSocket(): Socket | null {
  const token = getSession()?.accessToken;
  if (!token) return null;
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  return io(`${baseOrigin}/ws/communication`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
