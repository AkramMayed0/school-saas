import type { MinistryPermissions } from '@school-saas/shared';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

export interface UserCustomRole {
  id: string;
  key?: string | null;
  nameAr: string;
  nameEn: string;
  color: string;
}

export interface UserMembership {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  roles: string[];
  customRoles?: UserCustomRole[];
  permissions?: string[];
  activeModules: string[];
}

export interface AuthSession {
  accessToken: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    isSuperAdmin: boolean;
    isMinistryAdmin?: boolean;
    ministryTitle?: string | null;
    ministryPermissions?: MinistryPermissions;
    mustChangePassword: boolean;
  };
  memberships: UserMembership[];
}

const SESSION_KEY = 'school_saas_admin_session';
const AUTH_NOTICE_KEY = 'school_saas_auth_notice';
const DEFAULT_SESSION_EXPIRED_NOTICE =
  'تم إنهاء جلستك (بسبب تحديث الصلاحيات أو تسجيل الخروج). يرجى تسجيل الدخول مجدداً.';

export function consumeAuthNotice(): string | null {
  if (typeof window === 'undefined') return null;
  const msg = sessionStorage.getItem(AUTH_NOTICE_KEY);
  if (msg) {
    sessionStorage.removeItem(AUTH_NOTICE_KEY);
  }
  return msg;
}

export function handleSessionInvalidated(customMessage?: string) {
  clearSession();
  if (typeof window !== 'undefined') {
    sessionStorage.setItem(
      AUTH_NOTICE_KEY,
      customMessage?.trim() || DEFAULT_SESSION_EXPIRED_NOTICE,
    );
    if (window.location.pathname !== '/login') {
      window.location.replace('/login?reason=session_expired');
    }
  }
}

export async function logoutSession(): Promise<void> {
  const session = getSession();
  if (session?.accessToken) {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
    } catch {
      // Best-effort server-side revocation: if the client is offline, local session
      // state is cleared immediately, while server-side revocation only happens
      // when POST /auth/logout reaches the API.
    }
  }
  clearSession();
}

export function getSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_KEY);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { schoolId?: string } = {},
): Promise<T> {
  const session = getSession();
  const requestToken = session?.accessToken;
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (requestToken) {
    headers.set('Authorization', `Bearer ${requestToken}`);
  }
  if (options.schoolId) {
    headers.set('x-school-id', options.schoolId);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg =
      Array.isArray(errBody?.message)
        ? errBody.message.join(', ')
        : errBody?.message || `HTTP ${res.status}`;

    const isPublicAuthEndpoint =
      path.startsWith('/auth/login') || path.startsWith('/auth/activate-parent');
    const currentToken = getSession()?.accessToken;
    if (
      res.status === 401 &&
      requestToken &&
      currentToken === requestToken &&
      !isPublicAuthEndpoint
    ) {
      handleSessionInvalidated();
    }

    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}
