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

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let unauthorizedHandler: ((failedToken?: string) => void) | null = null;
let activeSessionToken: string | null = null;

export function setActiveSessionToken(token: string | null): void {
  activeSessionToken = token;
}

export function setUnauthorizedHandler(
  handler: ((failedToken?: string) => void) | null,
): void {
  unauthorizedHandler = handler;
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
    const isPublicAuthPath = path === '/auth/login' || path === '/auth/logout';
    const isSameActiveSession =
      Boolean(options.token) &&
      activeSessionToken !== null &&
      options.token === activeSessionToken;
    if (res.status === 401 && !isPublicAuthPath && isSameActiveSession) {
      unauthorizedHandler?.(options.token);
    }
    throw new ApiError(res.status, msg);
  }

  return res.json() as Promise<T>;
}
