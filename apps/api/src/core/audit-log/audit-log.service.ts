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
  ipAddress?: string | null;
  userAgent?: string | null;
}

const SENSITIVE_META_KEYS = new Set([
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
  'national_id',
  'medical_notes',
  'emergency_phone',
  'guardianphone',
  'studentphone',
]);

const SENSITIVE_KEY_PATTERN =
  /pass|secret|token|credential|auth|phone|mobile|email|address|birth|ssn|national|iqama|medical|health|blood|allergy|diagnosis|salary|fee|bank|iban|card/i;

const RAW_VALUE_CONTAINERS = new Set([
  'customfields',
  'values',
  'rawvalues',
  'before',
  'after',
  'payload',
]);

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async log(input: AuditLogInput): Promise<void> {
    const safeMeta = input.metadata
      ? this.sanitizeMetadata(input.metadata)
      : undefined;

    await this.prisma.auditLog.create({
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

  private sanitizeValue(val: unknown): unknown {
    if (Array.isArray(val)) {
      return val.map((item) => this.sanitizeValue(item));
    }
    if (val && typeof val === 'object') {
      return this.sanitizeMetadata(val as Record<string, unknown>);
    }
    return val;
  }

  private sanitizeMetadata(
    obj: Record<string, unknown>,
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      const lower = key.toLowerCase();
      if (SENSITIVE_META_KEYS.has(lower) || SENSITIVE_KEY_PATTERN.test(key)) {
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
      out[key] = this.sanitizeValue(val);
    }
    return out;
  }
}
