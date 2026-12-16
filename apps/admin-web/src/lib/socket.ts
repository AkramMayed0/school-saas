import { io, Socket } from 'socket.io-client';
import { API_URL, getSession, handleSessionInvalidated, saveSession } from './api';

export function createCommunicationSocket(
  schoolId?: string,
  onSchoolDisabled?: (payload?: { schoolId?: string; message?: string }) => void,
): Socket | null {
  const token = getSession()?.accessToken;
  if (!token) return null;
  const baseOrigin = API_URL.replace(/\/api\/?$/, '');
  const socket = io(`${baseOrigin}/ws/communication`, {
    auth: schoolId ? { token, schoolId } : { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('session_revoked', (payload?: { message?: string }) => {
    socket.disconnect();
    if (getSession()?.accessToken === token) {
      handleSessionInvalidated(payload?.message);
    }
  });

  socket.on('school_disabled', (payload?: { schoolId?: string; message?: string }) => {
    if (schoolId && payload?.schoolId && payload.schoolId !== schoolId) {
      return;
    }
    socket.disconnect();
    const currentSession = getSession();
    if (!currentSession || currentSession.accessToken !== token) {
      return;
    }
    if (payload?.schoolId) {
      const remaining = currentSession.memberships.filter(
        (m) => m.schoolId !== payload.schoolId,
      );
      if (remaining.length === 0 && !currentSession.user.isSuperAdmin) {
        handleSessionInvalidated(payload.message || 'تم تعطيل المدرسة الحالية.');
        return;
      }
      saveSession({ ...currentSession, memberships: remaining });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('school_saas:school_disabled', { detail: payload }),
      );
    }
    onSchoolDisabled?.(payload);
  });

  return socket;
}
