import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditLogInput {
  schoolId: string;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  sensitiveKeys?: string[];
  ipAddress?: string | null;
  userAgent?: string | null;
}

const SENSITIVE_META_KEYS = new Set([
  'pass',
  'password',
  'passwordhash',
  'initialpassword',
  'temporarypassword',
  'newpassword',
  'currentpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'apikey',
  'privatekey',
  'accesskey',
  'clientsecret',
  'webhooksecret',
  'national_id',
  'medical_notes',
  'emergency_phone',
  'guardianphone',
  'studentphone',
]);

const SENSITIVE_KEY_PATTERN =
  /pass(?:word|phrase|code|port)|secret|token|credential|auth|api[_-]?key|private[_-]?key|access[_-]?key|encryption[_-]?key|signing[_-]?key|master[_-]?key|pin|otp|jwt|bearer|cookie|session|salt|hash|signature|cert|phone|mobile|email|address|birth|ssn|national|iqama|medical|health|blood|allergy|diagnosis|salary|bank|iban|card/i;

const RAW_VALUE_CONTAINERS = new Set([
  'customfields',
  'values',
  'rawvalues',
  'payload',
]);

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput, tx?: Prisma.TransactionClient): Promise<void> {
    const extraSensitive = new Set(
      (input.sensitiveKeys ?? []).map((k) => k.toLowerCase()),
    );
    const safeMeta = input.metadata
      ? this.sanitizeMetadata(input.metadata, extraSensitive)
      : undefined;

    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        schoolId: input.schoolId,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: safeMeta
          ? (safeMeta as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
      },
    });
  }

  async listForSchool(
    schoolId: string,
    options: { entityType?: string; limit?: number } = {},
  ) {
    const take = Math.min(Math.max(options.limit ?? 50, 1), 200);
    return this.prisma.auditLog.findMany({
      where: {
        schoolId,
        ...(options.entityType ? { entityType: options.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  private sanitizeValue(
    val: unknown,
    extraSensitive: Set<string>,
  ): unknown {
    if (val instanceof Date) {
      return val.toISOString();
    }
    if (Array.isArray(val)) {
      return val.map((item) => this.sanitizeValue(item, extraSensitive));
    }
    if (val && typeof val === 'object') {
      return this.sanitizeMetadata(
        val as Record<string, unknown>,
        extraSensitive,
      );
    }
    return val;
  }

  private sanitizeMetadata(
    obj: Record<string, unknown>,
    extraSensitive: Set<string> = new Set(),
  ): Record<string, unknown> {
    const isMarkedSensitive =
      obj.sensitive === true || obj.isSensitive === true;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      const lower = key.toLowerCase();
      if (
        SENSITIVE_META_KEYS.has(lower) ||
        SENSITIVE_KEY_PATTERN.test(key) ||
        extraSensitive.has(lower) ||
        (isMarkedSensitive &&
          (lower === 'value' ||
            lower === 'values' ||
            lower === 'defaultvalue' ||
            lower === 'rawvalue'))
      ) {
        out[key] = '[REDACTED]';
        continue;
      }
      if (
        RAW_VALUE_CONTAINERS.has(lower) &&
        val &&
        typeof val === 'object' &&
        !Array.isArray(val)
      ) {
        out[key] = {
          redactedKeys: Object.keys(val as Record<string, unknown>),
        };
        continue;
      }
      out[key] = this.sanitizeValue(val, extraSensitive);
    }
    return out;
  }
}
