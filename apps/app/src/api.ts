import { NativeModules, Platform } from 'react-native';

function resolveApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl) return envUrl;

  if (Platform.OS === 'web') {
    return 'http://localhost:3001/api';
  }

  const sourceCode = NativeModules.SourceCode as
    | { scriptURL?: string; getConstants?: () => { scriptURL?: string } }
    | undefined;
  const scriptURL = sourceCode?.getConstants?.()?.scriptURL ?? sourceCode?.scriptURL;
  const host = scriptURL?.match(/^https?:\/\/([^:/]+)/)?.[1];
  if (
    host &&
    host !== 'localhost' &&
    host !== '127.0.0.1' &&
    !host.endsWith('.exp.direct')
  ) {
    return `http://${host}:3001/api`;
  }

  return Platform.OS === 'android'
    ? 'http://10.0.2.2:3001/api'
    : 'http://localhost:3001/api';
}

export const API_URL = resolveApiUrl();

export interface Membership {
  id: string;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  roles: string[];
  activeModules: string[];
}

export interface LinkedChild {
  linkId: string;
  relation: string;
  studentProfileId: string;
  academicCode: string;
  fullName: string;
  school: { id: string; name: string; code: string };
  classroom?: { id: string; name: string; grade: { name: string } } | null;
}

export interface UserContextResponse {
  accessToken?: string;
  user: {
    id: string;
    username: string;
    fullName: string;
    isSuperAdmin: boolean;
    mustChangePassword: boolean;
  };
  memberships: Membership[];
  studentProfile?: {
    id: string;
    schoolId: string;
    academicCode: string;
    classroom?: { id: string; name: string; grade: { name: string } } | null;
  } | null;
  children: LinkedChild[];
}

type UnauthorizedHandler = (message?: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

export async function logoutAppSession(token: string | null | undefined): Promise<void> {
  if (!token) return;
  try {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Best-effort server-side revocation; caller always clears local session.
  }
}

export async function appFetch<T>(
  path: string,
  options: RequestInit & { token?: string; schoolId?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.schoolId) {
    headers['x-school-id'] = options.schoolId;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = Array.isArray(body?.message)
      ? body.message.join(', ')
      : body?.message || `HTTP ${res.status}`;

    const isPublicAuthEndpoint =
      path.startsWith('/auth/login') || path.startsWith('/auth/activate-parent');
    if (res.status === 401 && options.token && !isPublicAuthEndpoint) {
      unauthorizedHandler?.(msg);
    }

    throw new Error(msg);
  }

  return res.json() as Promise<T>;
}
