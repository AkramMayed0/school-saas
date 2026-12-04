import { io, Socket } from 'socket.io-client';
import { API_URL } from './api';

export function createCommunicationSocket(token: string): Socket {
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  return io(`${baseOrigin}/ws/communication`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
