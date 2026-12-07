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
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (session?.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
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
    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}
