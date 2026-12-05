import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

const INSECURE_DEV_SECRETS = new Set([
  'dev-school-saas-super-secret-key',
  'changeme',
  'secret',
  'test',
  'jwt-secret',
]);

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8081',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:8081',
];

export function isProductionEnv(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() || '';
  if (isProductionEnv() || process.env.STRICT_ENV_VALIDATION === 'true') {
    if (
      !secret ||
      secret.length < 32 ||
      INSECURE_DEV_SECRETS.has(secret.toLowerCase())
    ) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a strong non-default secret (>= 32 characters) in production.',
      );
    }
    return secret;
  }
  return secret || 'dev-school-saas-super-secret-key';
}

export function getAllowedCorsOrigins(): string[] {
  const raw =
    process.env.CORS_ORIGINS?.trim() || process.env.ALLOWED_ORIGINS?.trim() || '';
  if (raw) {
    const origins = raw
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    for (const origin of origins) {
      let url: URL;
      try {
        url = new URL(origin);
      } catch {
        throw new Error('FATAL: CORS_ORIGINS must contain explicit HTTP(S) origins.');
      }
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) {
        throw new Error('FATAL: CORS_ORIGINS must contain explicit HTTP(S) origins.');
      }
    }
    if (origins.length > 0) return [...new Set(origins)];
  }

  if (isProductionEnv() || process.env.STRICT_ENV_VALIDATION === 'true') {
    throw new Error(
      'FATAL: CORS_ORIGINS (or ALLOWED_ORIGINS) must be explicitly configured in production.',
    );
  }

  return DEFAULT_DEV_ORIGINS;
}

export function buildCorsOptions(): CorsOptions {
  const allowed = getAllowedCorsOrigins();
  return {
    origin: (origin, callback) => {
      // Allow non-browser server-to-server / curl / test requests without Origin header
      if (!origin) {
        return callback(null, true);
      }
      if (allowed.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin "${origin}" is not allowed`), false);
    },
    credentials: true,
  };
}

export function validateStartupEnv(): void {
  getJwtSecret();
  getAllowedCorsOrigins();
  if (isProductionEnv() && !process.env.DATABASE_URL?.trim()) {
    throw new Error('FATAL: DATABASE_URL must be configured in production.');
  }
}
