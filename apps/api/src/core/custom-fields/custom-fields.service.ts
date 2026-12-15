import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CustomFieldDefinition,
  CustomFieldEntity,
  CustomFieldType,
  CustomFieldVisibility,
  Prisma,
  SchoolRole,
  StudentStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import {
  CustomFieldFilterInput,
  CustomFieldOption,
  CustomFieldValidationRules,
  normalizeCustomFieldOptions,
} from '@school-saas/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  ApplyPresetDto,
  CreateCustomFieldDto,
  CustomFieldOptionInput,
  ReorderCustomFieldsDto,
  UpdateCustomFieldDto,
  UpsertFieldOverridesDto,
} from './dto/custom-fields.dto';

export interface AuditActorContext {
  actorUserId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

interface PresetFieldTemplate {
  key: string;
  labelAr: string;
  labelEn: string;
  fieldType: CustomFieldType;
  options?: CustomFieldOption[];
  isRequired?: boolean;
  showInTable?: boolean;
  showInExport?: boolean;
  visibility: CustomFieldVisibility;
  section: string;
}

const SUPPORTED_PHASE1_ENTITIES: ReadonlySet<CustomFieldEntity> = new Set([
  CustomFieldEntity.STUDENT,
]);

const CORE_OVERRIDABLE_FIELDS: Record<CustomFieldEntity, ReadonlySet<string>> = {
  STUDENT: new Set([
    'birthDate',
    'district',
    'address',
    'guardianPhone',
    'studentPhone',
  ]),
  STAFF: new Set(),
  PARENT: new Set(),
  CLASSROOM: new Set(),
  BUS: new Set(),
  INVOICE: new Set(),
};

const CORE_FIELD_LABELS_AR: Record<string, string> = {
  birthDate: 'تاريخ الميلاد',
  district: 'المنطقة / الحي',
  address: 'عنوان السكن',
  guardianPhone: 'جوال ولي الأمر / الطوارئ',
  studentPhone: 'جوال الطالب',
};

const RESERVED_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'id',
  'schoolId',
  'userId',
  'academicCode',
  'classroomId',
  'parentInviteCode',
  'passwordHash',
  'initialPassword',
  'status',
  'version',
]);

const MAX_CUSTOM_FIELDS_PER_ENTITY = 40;
const MAX_OPTIONS_COUNT = 50;
const MAX_PAYLOAD_KEYS = 40;
const MAX_TEXT_LENGTH = 255;
const MAX_TEXTAREA_LENGTH = 2000;
const MAX_JSON_BYTES = 32_768;

const STUDENT_PRESETS: Record<
  string,
  { titleAr: string; descriptionAr: string; fields: PresetFieldTemplate[] }
> = {
  identity_admission: {
    titleAr: 'بيانات الهوية والقبول',
    descriptionAr: 'رقم الهوية/الإقامة، الجنسية، الجنس، والمدرسة السابقة',
    fields: [
      {
        key: 'national_id',
        labelAr: 'رقم الهوية / الإقامة',
        labelEn: 'National / Iqama ID',
        fieldType: CustomFieldType.TEXT,
        isRequired: false,
        showInTable: false,
        showInExport: false,
        visibility: CustomFieldVisibility.ADMIN_ONLY,
        section: 'بيانات الهوية والقبول',
      },
      {
        key: 'nationality',
        labelAr: 'الجنسية',
        labelEn: 'Nationality',
        fieldType: CustomFieldType.TEXT,
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'بيانات الهوية والقبول',
      },
      {
        key: 'gender',
        labelAr: 'الجنس',
        labelEn: 'Gender',
        fieldType: CustomFieldType.SELECT,
        options: [
          { id: 'opt_gender_male', labelAr: 'ذكر', labelEn: 'Male', sortOrder: 0, isActive: true },
          { id: 'opt_gender_female', labelAr: 'أنثى', labelEn: 'Female', sortOrder: 1, isActive: true },
        ],
        showInTable: true,
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'بيانات الهوية والقبول',
      },
      {
        key: 'previous_school',
        labelAr: 'المدرسة السابقة',
        labelEn: 'Previous School',
        fieldType: CustomFieldType.TEXT,
        showInExport: false,
        visibility: CustomFieldVisibility.ADMIN_ONLY,
        section: 'بيانات الهوية والقبول',
      },
    ],
  },
  medical_emergency: {
    titleAr: 'الملف الصحي والطوارئ',
    descriptionAr: 'فصيلة الدم، الحساسية والأمراض المزمنة، ورقم طوارئ إضافي',
    fields: [
      {
        key: 'blood_type',
        labelAr: 'فصيلة الدم',
        labelEn: 'Blood Type',
        fieldType: CustomFieldType.SELECT,
        options: [
          { id: 'opt_blood_a_pos', labelAr: 'A+', labelEn: 'A+', sortOrder: 0, isActive: true },
          { id: 'opt_blood_a_neg', labelAr: 'A-', labelEn: 'A-', sortOrder: 1, isActive: true },
          { id: 'opt_blood_b_pos', labelAr: 'B+', labelEn: 'B+', sortOrder: 2, isActive: true },
          { id: 'opt_blood_b_neg', labelAr: 'B-', labelEn: 'B-', sortOrder: 3, isActive: true },
          { id: 'opt_blood_ab_pos', labelAr: 'AB+', labelEn: 'AB+', sortOrder: 4, isActive: true },
          { id: 'opt_blood_ab_neg', labelAr: 'AB-', labelEn: 'AB-', sortOrder: 5, isActive: true },
          { id: 'opt_blood_o_pos', labelAr: 'O+', labelEn: 'O+', sortOrder: 6, isActive: true },
          { id: 'opt_blood_o_neg', labelAr: 'O-', labelEn: 'O-', sortOrder: 7, isActive: true },
        ],
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'الملف الصحي والطوارئ',
      },
      {
        key: 'medical_notes',
        labelAr: 'الحساسية / الأمراض المزمنة',
        labelEn: 'Allergies / Chronic Conditions',
        fieldType: CustomFieldType.TEXTAREA,
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'الملف الصحي والطوارئ',
      },
      {
        key: 'emergency_phone',
        labelAr: 'رقم طوارئ بديل',
        labelEn: 'Emergency Phone',
        fieldType: CustomFieldType.PHONE,
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'الملف الصحي والطوارئ',
      },
      {
        key: 'authorized_pickup',
        labelAr: 'الشخص المخول بالاستلام',
        labelEn: 'Authorized Pickup Person',
        fieldType: CustomFieldType.TEXT,
        showInExport: false,
        visibility: CustomFieldVisibility.STAFF,
        section: 'الملف الصحي والطوارئ',
      },
    ],
  },
  services_uniform: {
    titleAr: 'الخدمات والزي المدرسي',
    descriptionAr: 'مقاس الزي المدرسي واشتراك المقصف أو الأنشطة',
    fields: [
      {
        key: 'uniform_size',
        labelAr: 'مقاس الزي المدرسي',
        labelEn: 'Uniform Size',
        fieldType: CustomFieldType.SELECT,
        options: [
          { id: 'opt_size_s', labelAr: 'S', labelEn: 'S', sortOrder: 0, isActive: true },
          { id: 'opt_size_m', labelAr: 'M', labelEn: 'M', sortOrder: 1, isActive: true },
          { id: 'opt_size_l', labelAr: 'L', labelEn: 'L', sortOrder: 2, isActive: true },
          { id: 'opt_size_xl', labelAr: 'XL', labelEn: 'XL', sortOrder: 3, isActive: true },
          { id: 'opt_size_xxl', labelAr: 'XXL', labelEn: 'XXL', sortOrder: 4, isActive: true },
        ],
        showInExport: false,
        visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
        section: 'الخدمات والزي المدرسي',
      },
      {
        key: 'canteen_subscribed',
        labelAr: 'اشتراك المقصف',
        labelEn: 'Canteen Subscription',
        fieldType: CustomFieldType.BOOLEAN,
        showInExport: false,
        visibility: CustomFieldVisibility.PARENT_AND_STUDENT,
        section: 'الخدمات والزي المدرسي',
      },
    ],
  },
};

@Injectable()
export class CustomFieldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private requireActor(actor?: AuditActorContext): AuditActorContext {
    if (!actor?.actorUserId) {
      throw new BadRequestException('Audit actor context is required');
    }
    return actor;
  }

  private snapshotField(def: CustomFieldDefinition) {
    return {
      id: def.id,
      entityType: def.entityType,
      key: def.key,
      labelAr: def.labelAr,
      labelEn: def.labelEn,
      placeholder: def.placeholder,
      helpText: def.helpText,
      fieldType: def.fieldType,
      optionsJson: def.optionsJson,
      validationRules: def.validationRules,
      isRequired: def.isRequired,
      showInTable: def.showInTable,
      showInExport: def.showInExport,
      visibility: def.visibility,
      section: def.section,
      sortOrder: def.sortOrder,
      isActive: def.isActive,
    };
  }

  private assertSupportedEntity(entityType: CustomFieldEntity): void {
    if (!SUPPORTED_PHASE1_ENTITIES.has(entityType)) {
      throw new BadRequestException(
        `Dynamic fields are currently enabled for STUDENT only (requested: ${entityType})`,
      );
    }
  }

  listAvailablePresets(entityType: CustomFieldEntity) {
    if (!SUPPORTED_PHASE1_ENTITIES.has(entityType)) {
      return [];
    }
    return Object.entries(STUDENT_PRESETS).map(([presetKey, value]) => ({
      presetKey,
      titleAr: value.titleAr,
      descriptionAr: value.descriptionAr,
      fieldCount: value.fields.length,
      fields: value.fields.map(({ key, labelAr, labelEn, fieldType, isRequired, visibility, showInExport }) => ({
        key, labelAr, labelEn, fieldType, isRequired: Boolean(isRequired), visibility, showInExport: Boolean(showInExport),
      })),
    }));
  }

  async getSchemaForSchool(
    schoolId: string,
    entityType: CustomFieldEntity,
    schoolRoles: SchoolRole[],
    includeInactive = false,
    schoolPermissions: string[] = [],
  ) {
    this.assertSupportedEntity(entityType);

    const isAdminOrVp =
      schoolRoles.includes(SchoolRole.SCHOOL_ADMIN) ||
      schoolRoles.includes(SchoolRole.VICE_PRINCIPAL);
    const canManageFields =
      isAdminOrVp || schoolPermissions.includes('custom_fields.manage');

    const [definitions, overrides] = await Promise.all([
      this.prisma.customFieldDefinition.findMany({
        where: {
          schoolId,
          entityType,
          ...(includeInactive && canManageFields ? {} : { isActive: true }),
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.schoolFieldOverride.findMany({
        where: { schoolId, entityType },
      }),
    ]);

    const visibleDefinitions = definitions.filter(
      (def) =>
        canManageFields || this.canRolesViewField(def.visibility, schoolRoles),
    );

    return {
      entityType,
      definitions: visibleDefinitions,
      overrides,
      presets: canManageFields ? this.listAvailablePresets(entityType) : [],
    };
  }

  async createDefinition(
    schoolId: string,
    dto: CreateCustomFieldDto,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);
    this.assertSupportedEntity(dto.entityType);

    const cleanOptions = this.validateOptionsForType(dto.fieldType, dto.options);
    const cleanRules = this.validateValidationRules(
      dto.fieldType,
      dto.validationRules,
    );

    if (dto.key !== undefined) {
      const requestedKey = dto.key.trim();
      if (
        RESERVED_KEYS.has(requestedKey) ||
        !/^[a-z0-9_]{2,50}$/.test(requestedKey)
      ) {
        throw new BadRequestException(
          'Custom field key must be 2-50 lowercase alphanumeric/underscore characters and not reserved',
        );
      }
    }

    const baseKey = this.buildSafeKey(dto.key || dto.labelEn || dto.labelAr);

    const createData = (resolvedKey: string, defaultSortOrder: number) => ({
      schoolId,
      entityType: dto.entityType,
      key: resolvedKey,
      labelAr: dto.labelAr.trim(),
      labelEn: dto.labelEn?.trim() || null,
      placeholder: dto.placeholder?.trim() || null,
      helpText: dto.helpText?.trim() || null,
      fieldType: dto.fieldType,
      optionsJson: cleanOptions?.length
        ? (cleanOptions as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      validationRules: cleanRules
        ? (cleanRules as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      isRequired: dto.isRequired ?? false,
      showInTable: dto.showInTable ?? false,
      showInExport: dto.showInExport ?? false,
      visibility: dto.visibility ?? CustomFieldVisibility.ADMIN_ONLY,
      section: dto.section?.trim() || 'بيانات إضافية',
      sortOrder: dto.sortOrder ?? defaultSortOrder,
    });

    const create = (forcedKey?: string) => {
      return this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
          const activeCount = await tx.customFieldDefinition.count({
            where: { schoolId, entityType: dto.entityType, isActive: true },
          });
          if (activeCount >= MAX_CUSTOM_FIELDS_PER_ENTITY) {
            throw new BadRequestException(
              `Maximum ${MAX_CUSTOM_FIELDS_PER_ENTITY} active custom fields allowed per entity`,
            );
          }
          let resolvedKey = forcedKey ?? baseKey;
          if (!forcedKey) {
            const existing = await tx.customFieldDefinition.findUnique({
              where: {
                schoolId_entityType_key: {
                  schoolId,
                  entityType: dto.entityType,
                  key: resolvedKey,
                },
              },
              select: { id: true },
            });
            if (existing) {
              resolvedKey = `${baseKey.slice(0, 40)}_${randomBytes(2).toString('hex')}`;
            }
          }

          const maxOrder = await tx.customFieldDefinition.aggregate({
            where: { schoolId, entityType: dto.entityType },
            _max: { sortOrder: true },
          });
          const data = createData(resolvedKey, (maxOrder._max.sortOrder ?? -1) + 1);

          let row: CustomFieldDefinition;
          if (!dto.insertBeforeId) {
            row = await tx.customFieldDefinition.create({ data });
          } else {
            const anchor = await tx.customFieldDefinition.findFirst({
              where: {
                id: dto.insertBeforeId,
                schoolId,
                entityType: dto.entityType,
                section: data.section,
                isActive: true,
              },
              select: { sortOrder: true },
            });
            if (!anchor) {
              throw new BadRequestException('The target field is no longer in this section');
            }

            await tx.customFieldDefinition.updateMany({
              where: { schoolId, entityType: dto.entityType, sortOrder: { gte: anchor.sortOrder } },
              data: { sortOrder: { increment: 1 } },
            });
            row = await tx.customFieldDefinition.create({
              data: { ...data, sortOrder: anchor.sortOrder },
            });
          }

          await this.auditLog.log(
            {
              schoolId,
              actorUserId: verifiedActor.actorUserId,
              action: 'CUSTOM_FIELD_CREATED',
              entityType: 'CustomFieldDefinition',
              entityId: row.id,
              metadata: {
                targetEntity: row.entityType,
                key: row.key,
                before: null,
                after: this.snapshotField(row),
              },
              ipAddress: verifiedActor.ipAddress,
              userAgent: verifiedActor.userAgent,
            },
            tx,
          );

          return row;
        },
        dto.insertBeforeId
          ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
          : undefined,
      );
    };

    let created: CustomFieldDefinition;
    try {
      created = await create();
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const retryKey = `${baseKey.slice(0, 40)}_${randomBytes(2).toString('hex')}`;
        created = await create(retryKey);
      } else {
        throw err;
      }
    }

    return created;
  }

  async updateDefinition(
    schoolId: string,
    id: string,
    dto: UpdateCustomFieldDto,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('Custom field definition not found');
    }
    this.assertSupportedEntity(existing.entityType);

    if (dto.fieldType !== undefined && dto.fieldType !== existing.fieldType) {
      const existingValues = await this.countNonNullFieldValues(
        schoolId,
        existing.key,
      );
      if (existingValues > 0) {
        throw new BadRequestException(
          `Cannot change fieldType from ${existing.fieldType} to ${dto.fieldType} while ${existingValues} student record(s) have values for "${existing.key}"`,
        );
      }
    }

    const effectiveType = dto.fieldType ?? existing.fieldType;
    let optionsUpdate:
      | Prisma.InputJsonValue
      | Prisma.NullableJsonNullValueInput
      | undefined;
    if (dto.options !== undefined) {
      if (dto.options === null) {
        if (
          effectiveType === CustomFieldType.SELECT ||
          effectiveType === CustomFieldType.MULTI_SELECT
        ) {
          throw new BadRequestException(
            'SELECT / MULTI_SELECT fields must keep at least one option',
          );
        }
        optionsUpdate = Prisma.JsonNull;
      } else {
        const cleaned = this.validateOptionsForType(
          effectiveType,
          dto.options,
          normalizeCustomFieldOptions(existing.optionsJson),
        );
        optionsUpdate = cleaned?.length
          ? (cleaned as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull;
      }
    }

    let rulesUpdate:
      | Prisma.InputJsonValue
      | Prisma.NullableJsonNullValueInput
      | undefined;
    if (dto.validationRules !== undefined) {
      if (dto.validationRules === null) {
        rulesUpdate = Prisma.JsonNull;
      } else {
        const cleanedRules = this.validateValidationRules(
          effectiveType,
          dto.validationRules,
        );
        rulesUpdate = cleanedRules
          ? (cleanedRules as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull;
      }
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.isActive === true) {
        await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
        const current = await tx.customFieldDefinition.findFirst({
          where: { id, schoolId },
          select: { isActive: true, entityType: true },
        });
        if (!current) {
          throw new NotFoundException('Custom field definition not found');
        }
        if (!current.isActive) {
          const activeCount = await tx.customFieldDefinition.count({
            where: { schoolId, entityType: current.entityType, isActive: true },
          });
          if (activeCount >= MAX_CUSTOM_FIELDS_PER_ENTITY) {
            throw new BadRequestException(
              `Maximum ${MAX_CUSTOM_FIELDS_PER_ENTITY} active custom fields allowed per entity`,
            );
          }
        }
      }

      const updated = await tx.customFieldDefinition.update({
        where: { id, schoolId },
        data: {
          ...(dto.labelAr !== undefined ? { labelAr: dto.labelAr.trim() } : {}),
          ...(dto.labelEn !== undefined
            ? { labelEn: dto.labelEn?.trim() || null }
            : {}),
          ...(dto.placeholder !== undefined
            ? { placeholder: dto.placeholder?.trim() || null }
            : {}),
          ...(dto.helpText !== undefined
            ? { helpText: dto.helpText?.trim() || null }
            : {}),
          ...(dto.fieldType !== undefined ? { fieldType: dto.fieldType } : {}),
          ...(optionsUpdate !== undefined ? { optionsJson: optionsUpdate } : {}),
          ...(rulesUpdate !== undefined ? { validationRules: rulesUpdate } : {}),
          ...(dto.isRequired !== undefined ? { isRequired: dto.isRequired } : {}),
          ...(dto.showInTable !== undefined ? { showInTable: dto.showInTable } : {}),
          ...(dto.showInExport !== undefined
            ? { showInExport: dto.showInExport }
            : {}),
          ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
          ...(dto.section !== undefined
            ? { section: dto.section.trim() || 'بيانات إضافية' }
            : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      const action =
        dto.isActive !== undefined && dto.isActive !== existing.isActive
          ? dto.isActive
            ? 'CUSTOM_FIELD_RESTORED'
            : 'CUSTOM_FIELD_ARCHIVED'
          : dto.visibility !== undefined && dto.visibility !== existing.visibility
            ? 'CUSTOM_FIELD_VISIBILITY_CHANGED'
            : 'CUSTOM_FIELD_UPDATED';

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action,
          entityType: 'CustomFieldDefinition',
          entityId: updated.id,
          metadata: {
            key: updated.key,
            before: this.snapshotField(existing),
            after: this.snapshotField(updated),
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );

      return updated;
    });
  }

  async archiveOrDeleteDefinition(
    schoolId: string,
    id: string,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id, schoolId },
    });
    if (!existing) {
      throw new NotFoundException('Custom field definition not found');
    }
    this.assertSupportedEntity(existing.entityType);

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.customFieldDefinition.update({
        where: { id, schoolId },
        data: { isActive: false },
      });

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_FIELD_ARCHIVED',
          entityType: 'CustomFieldDefinition',
          entityId: row.id,
          metadata: {
            key: row.key,
            targetEntity: row.entityType,
            before: this.snapshotField(existing),
            after: this.snapshotField(row),
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );

      return row;
    });

    return { archived: true, definition: updated };
  }

  async reorderDefinitions(
    schoolId: string,
    dto: ReorderCustomFieldsDto,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);
    this.assertSupportedEntity(dto.entityType);
    const sections = dto.sections;
    if (sections && (
      sections.length !== dto.orderedIds.length ||
      new Set(dto.orderedIds).size !== dto.orderedIds.length ||
      sections.some((section) => !section.trim())
    )) {
      throw new BadRequestException('Invalid custom field layout');
    }

    const defs = await this.prisma.customFieldDefinition.findMany({
      where: { schoolId, entityType: dto.entityType, ...(sections && { isActive: true }) },
      select: { id: true, sortOrder: true, section: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const allowedIds = new Set(defs.map((d) => d.id));
    const filtered = dto.orderedIds.filter((id) => allowedIds.has(id));
    if (filtered.length !== dto.orderedIds.length || (sections && filtered.length !== defs.length)) {
      throw new BadRequestException(
        'orderedIds contains IDs that do not belong to this school or entity',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (let idx = 0; idx < filtered.length; idx++) {
        const id = filtered[idx];
        await tx.customFieldDefinition.update({
          where: { id, schoolId, entityType: dto.entityType, ...(sections && { isActive: true }) },
          data: { sortOrder: idx, ...(sections && { section: sections[idx].trim() }) },
        });
      }

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_FIELDS_REORDERED',
          entityType: 'CustomFieldDefinition',
          metadata: {
            targetEntity: dto.entityType,
            count: filtered.length,
            before: defs,
            after: filtered.map((id, idx) => ({
              id,
              sortOrder: idx,
              ...(sections ? { section: sections[idx].trim() } : {}),
            })),
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );
    });

    return { updatedCount: filtered.length };
  }

  async upsertOverrides(
    schoolId: string,
    dto: UpsertFieldOverridesDto,
    actor?: AuditActorContext,
  ) {
    this.assertSupportedEntity(dto.entityType);
    const allowedCoreKeys = CORE_OVERRIDABLE_FIELDS[dto.entityType];

    for (const item of dto.overrides) {
      const key = item.fieldKey.trim();
      if (!allowedCoreKeys.has(key)) {
        throw new BadRequestException(
          `Core field "${key}" cannot be overridden for ${dto.entityType}`,
        );
      }
      if (!item.isVisible && item.isRequired) {
        throw new BadRequestException(
          `Core field "${key}" cannot be both hidden and required`,
        );
      }
    }

    const previousOverrides = await this.prisma.schoolFieldOverride.findMany({
      where: { schoolId, entityType: dto.entityType },
      select: { fieldKey: true, isVisible: true, isRequired: true, labelAr: true },
    });

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.overrides) {
        const key = item.fieldKey.trim();
        await tx.schoolFieldOverride.upsert({
          where: {
            schoolId_entityType_fieldKey: {
              schoolId,
              entityType: dto.entityType,
              fieldKey: key,
            },
          },
          update: {
            isVisible: item.isVisible,
            isRequired: item.isRequired,
            labelAr: item.labelAr?.trim() || null,
          },
          create: {
            schoolId,
            entityType: dto.entityType,
            fieldKey: key,
            isVisible: item.isVisible,
            isRequired: item.isRequired,
            labelAr: item.labelAr?.trim() || null,
          },
        });
      }

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: this.requireActor(actor).actorUserId,
          action: 'CORE_FIELD_OVERRIDES_UPDATED',
          entityType: 'SchoolFieldOverride',
          metadata: {
            targetEntity: dto.entityType,
            before: previousOverrides,
            after: dto.overrides.map((o) => ({
              fieldKey: o.fieldKey.trim(),
              isVisible: o.isVisible,
              isRequired: o.isRequired,
              labelAr: o.labelAr?.trim() || null,
            })),
          },
          ipAddress: actor?.ipAddress ?? null,
          userAgent: actor?.userAgent ?? null,
        },
        tx,
      );
    });

    return this.prisma.schoolFieldOverride.findMany({
      where: { schoolId, entityType: dto.entityType },
    });
  }

  /**
   * Applies a built-in field preset atomically under a School row lock.
   * Rejects the entire operation with BadRequestException if creating the
   * missing preset fields would exceed MAX_CUSTOM_FIELDS_PER_ENTITY active fields.
   * Re-applying an already-present preset (0 new fields) succeeds with no audit log.
   */
  async applyPreset(
    schoolId: string,
    dto: ApplyPresetDto,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);
    this.assertSupportedEntity(dto.entityType);

    const preset = STUDENT_PRESETS[dto.presetKey];
    if (!preset) {
      throw new NotFoundException('Preset not found');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${schoolId} FOR UPDATE`;
      const existing = await tx.customFieldDefinition.findMany({
        where: { schoolId, entityType: dto.entityType },
        select: { key: true, sortOrder: true, isActive: true },
      });
      const existingKeys = new Set(existing.map((e) => e.key));
      const existingActiveCount = existing.filter((e) => e.isActive).length;
      const fieldsToCreate = preset.fields.filter((tpl) => !existingKeys.has(tpl.key));
      if (
        fieldsToCreate.length > 0 &&
        existingActiveCount + fieldsToCreate.length > MAX_CUSTOM_FIELDS_PER_ENTITY
      ) {
        const remaining = Math.max(0, MAX_CUSTOM_FIELDS_PER_ENTITY - existingActiveCount);
        throw new BadRequestException(
          `Applying preset requires ${fieldsToCreate.length} active custom field slot(s), but only ${remaining} of ${MAX_CUSTOM_FIELDS_PER_ENTITY} remain`,
        );
      }
      let nextOrder =
        existing.reduce((max, e) => Math.max(max, e.sortOrder), -1) + 1;

      const inserted: CustomFieldDefinition[] = [];
      for (const tpl of fieldsToCreate) {
        await tx.$executeRawUnsafe('SAVEPOINT preset_field');
        try {
          const row = await tx.customFieldDefinition.create({
            data: {
              schoolId,
              entityType: dto.entityType,
              key: tpl.key,
              labelAr: tpl.labelAr,
              labelEn: tpl.labelEn,
              fieldType: tpl.fieldType,
              optionsJson: tpl.options?.length
                ? (tpl.options as unknown as Prisma.InputJsonValue)
                : Prisma.JsonNull,
              isRequired: tpl.isRequired ?? false,
              showInTable: tpl.showInTable ?? false,
              showInExport: tpl.showInExport ?? false,
              visibility: tpl.visibility,
              section: tpl.section,
              sortOrder: nextOrder++,
            },
          });
          await tx.$executeRawUnsafe('RELEASE SAVEPOINT preset_field');
          inserted.push(row);
        } catch (err) {
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT preset_field');
          if (
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002'
          ) {
            continue;
          }
          throw err;
        }
      }
      if (inserted.length > 0) {
        await this.auditLog.log(
          {
            schoolId,
            actorUserId: verifiedActor.actorUserId,
            action: 'CUSTOM_FIELD_PRESET_APPLIED',
            entityType: 'CustomFieldDefinition',
            metadata: {
              targetEntity: dto.entityType,
              presetKey: dto.presetKey,
              createdCount: inserted.length,
              before: null,
              after: inserted.map((r) => this.snapshotField(r)),
            },
            ipAddress: verifiedActor.ipAddress,
            userAgent: verifiedActor.userAgent,
          },
          tx,
        );
      }
      return inserted;
    });

    return {
      presetKey: dto.presetKey,
      createdCount: created.length,
      created,
    };
  }

  /**
   * Enforces backend required-field policies configured in SchoolFieldOverride.
   */
  async validateRequiredCoreOverrides(
    schoolId: string,
    entityType: CustomFieldEntity,
    values: Record<string, string | null | undefined>,
  ): Promise<void> {
    const overrides = await this.prisma.schoolFieldOverride.findMany({
      where: { schoolId, entityType, isVisible: true, isRequired: true },
    });

    for (const ov of overrides) {
      const val = values[ov.fieldKey];
      if (val === undefined || val === null || String(val).trim() === '') {
        const label = ov.labelAr || CORE_FIELD_LABELS_AR[ov.fieldKey] || ov.fieldKey;
        throw new BadRequestException(`الحقل الإلزامي "${label}" مطلوب`);
      }
    }
  }

  /**
   * Validates incoming `customFields` payload against active definitions for the school.
   * Guards against prototype pollution, oversized payloads, unauthorized field writes,
   * and enforces type/required constraints.
   */
  async validateAndNormalizeValues(
    schoolId: string,
    entityType: CustomFieldEntity,
    incoming: Record<string, unknown> | null | undefined,
    options: {
      isCreate: boolean;
      existing?: Record<string, unknown> | null;
      actorRoles?: SchoolRole[];
      spreadsheet?: boolean;
    },
  ): Promise<Record<string, unknown> | null> {
    if (incoming !== undefined && incoming !== null) {
      if (typeof incoming !== 'object' || Array.isArray(incoming)) {
        throw new BadRequestException('customFields must be a JSON object');
      }
      const rawKeys = Object.keys(incoming);
      if (rawKeys.length > MAX_PAYLOAD_KEYS) {
        throw new BadRequestException(
          `customFields exceeds maximum ${MAX_PAYLOAD_KEYS} keys`,
        );
      }
      for (const k of rawKeys) {
        if (
          RESERVED_KEYS.has(k) ||
          Object.prototype.hasOwnProperty.call(Object.prototype, k)
        ) {
          throw new BadRequestException(`Forbidden custom field key: "${k}"`);
        }
      }
    }

    const definitions = await this.prisma.customFieldDefinition.findMany({
      where: { schoolId, entityType, isActive: true },
    });

    if (definitions.length === 0 && !Object.keys(incoming ?? {}).length) {
      return options.existing ?? null;
    }

    const merged = Object.create(null) as Record<string, unknown>;
    if (options.existing && typeof options.existing === 'object') {
      for (const [k, v] of Object.entries(options.existing)) {
        if (!RESERVED_KEYS.has(k)) {
          merged[k] = v;
        }
      }
    }

    if (incoming && typeof incoming === 'object') {
      const defMap = new Map(definitions.map((d) => [d.key, d]));
      const actorRoles = options.actorRoles ?? [SchoolRole.SCHOOL_ADMIN];

      for (const [key, rawValue] of Object.entries(incoming)) {
        const def = defMap.get(key);
        if (!def) {
          throw new BadRequestException(`Unknown custom field key: "${key}"`);
        }
        if (!this.canRolesViewField(def.visibility, actorRoles)) {
          throw new ForbiddenException(
            `You do not have permission to modify field "${def.labelAr}"`,
          );
        }
        const value = options.spreadsheet && def.fieldType === CustomFieldType.MULTI_SELECT
          && typeof rawValue === 'string' ? rawValue.split('|') : rawValue;
        const normalized = this.normalizeFieldValue(def, value, merged[key]);
        if (normalized === null) {
          delete merged[key];
        } else {
          merged[key] = normalized;
        }
      }
    }

    for (const def of definitions) {
      const val = merged[def.key];
      const isEmpty =
        val === undefined ||
        val === null ||
        val === '' ||
        (Array.isArray(val) && val.length === 0);

      if (def.isRequired && isEmpty && (options.isCreate || incoming !== undefined)) {
        throw new BadRequestException(`الحقل الإلزامي "${def.labelAr}" مطلوب`);
      }
    }

    const plainOut: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(merged)) {
      if (v !== undefined && v !== null && v !== '') {
        plainOut[k] = v;
      }
    }

    if (Object.keys(plainOut).length > 0) {
      const byteLen = Buffer.byteLength(JSON.stringify(plainOut), 'utf8');
      if (byteLen > MAX_JSON_BYTES) {
        throw new BadRequestException(
          `customFields payload exceeds maximum ${MAX_JSON_BYTES} bytes`,
        );
      }
      return plainOut;
    }

    return null;
  }

  /**
   * Filters `customFields` JSON values based on the caller's SchoolRole list.
   */
  sanitizeCustomFieldsForRoles(
    definitions: Pick<CustomFieldDefinition, 'key' | 'visibility'>[],
    customFields: unknown,
    schoolRoles: SchoolRole[],
  ): Record<string, unknown> | null {
    if (
      !customFields ||
      typeof customFields !== 'object' ||
      Array.isArray(customFields)
    ) {
      return null;
    }
    const allowedKeys = new Set(
      definitions
        .filter((d) => this.canRolesViewField(d.visibility, schoolRoles))
        .map((d) => d.key),
    );
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(customFields as Record<string, unknown>)) {
      if (allowedKeys.has(k) && !RESERVED_KEYS.has(k)) {
        out[k] = v;
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  canRolesViewField(
    visibility: CustomFieldVisibility,
    schoolRoles: SchoolRole[],
  ): boolean {
    const isAdminOrVp =
      schoolRoles.includes(SchoolRole.SCHOOL_ADMIN) ||
      schoolRoles.includes(SchoolRole.VICE_PRINCIPAL);
    if (isAdminOrVp) return true;

    const isStaff =
      schoolRoles.includes(SchoolRole.SUPERVISOR) ||
      schoolRoles.includes(SchoolRole.TEACHER);
    if (isStaff) {
      return visibility !== CustomFieldVisibility.ADMIN_ONLY;
    }

    return visibility === CustomFieldVisibility.PARENT_AND_STUDENT;
  }

  private validateOptionsForType(
    fieldType: CustomFieldType,
    options?: CustomFieldOptionInput[],
    existingOptions: CustomFieldOption[] = [],
  ): CustomFieldOption[] | undefined {
    const isChoice =
      fieldType === CustomFieldType.SELECT ||
      fieldType === CustomFieldType.MULTI_SELECT;
    if (!isChoice) return undefined;

    const existingById = new Map(existingOptions.map((o) => [o.id, o]));
    const seenIds = new Set<string>();
    const out: CustomFieldOption[] = [];

    (options ?? []).forEach((item, idx) => {
      if (typeof item === 'string') {
        const labelAr = item.trim();
        if (!labelAr) return;
        const matchedExisting = existingOptions.find(
          (o) => o.labelAr === labelAr || o.id === labelAr,
        );
        const id =
          matchedExisting?.id || `opt_${randomBytes(4).toString('hex')}`;
        if (seenIds.has(id)) return;
        seenIds.add(id);
        out.push({
          id,
          labelAr,
          labelEn: matchedExisting?.labelEn ?? null,
          sortOrder: idx,
          isActive: matchedExisting ? matchedExisting.isActive : true,
        });
        return;
      }

      if (item && typeof item === 'object') {
        const labelAr = String(item.labelAr ?? '').trim();
        if (!labelAr) return;
        const rawId = typeof item.id === 'string' ? item.id.trim() : '';
        if (rawId && !/^[a-zA-Z0-9_-]{2,64}$/.test(rawId)) {
          throw new BadRequestException(`Invalid option id "${rawId}"`);
        }
        const id = rawId || `opt_${randomBytes(4).toString('hex')}`;
        if (seenIds.has(id)) {
          throw new BadRequestException(`Duplicate option id "${id}"`);
        }
        seenIds.add(id);
        const prev = existingById.get(id);
        out.push({
          id,
          labelAr,
          labelEn:
            item.labelEn !== undefined
              ? item.labelEn?.trim() || null
              : (prev?.labelEn ?? null),
          sortOrder:
            typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
              ? item.sortOrder
              : idx,
          isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
        });
      }
    });

    if (out.length === 0) {
      throw new BadRequestException(
        'Options array is required for SELECT and MULTI_SELECT fields',
      );
    }
    if (out.length > MAX_OPTIONS_COUNT) {
      throw new BadRequestException(
        `Maximum ${MAX_OPTIONS_COUNT} options allowed per choice field`,
      );
    }
    if (
      out.some(
        (o) => o.labelAr.length > 100 || (o.labelEn && o.labelEn.length > 100),
      )
    ) {
      throw new BadRequestException('Each option label must be 100 characters or less');
    }
    return out.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  validateValidationRules(
    fieldType: CustomFieldType,
    rawRules?: CustomFieldValidationRules | null,
  ): CustomFieldValidationRules | null {
    if (!rawRules || typeof rawRules !== 'object' || Array.isArray(rawRules)) {
      return null;
    }

    const allowedByType: Record<CustomFieldType, Set<string>> = {
      TEXT: new Set(['minLength', 'maxLength']),
      TEXTAREA: new Set(['minLength', 'maxLength']),
      NUMBER: new Set(['min', 'max', 'integerOnly']),
      DATE: new Set(['minDate', 'maxDate']),
      MULTI_SELECT: new Set(['minSelect', 'maxSelect']),
      SELECT: new Set(),
      BOOLEAN: new Set(),
      PHONE: new Set(),
      EMAIL: new Set(),
    };

    const allowedKeys = allowedByType[fieldType] ?? new Set();
    const cleaned: CustomFieldValidationRules = {};

    for (const [k, v] of Object.entries(rawRules)) {
      if (v === undefined || v === null || v === '') continue;
      if (!allowedKeys.has(k)) {
        throw new BadRequestException(
          `Validation rule "${k}" is not supported for field type ${fieldType}`,
        );
      }

      if (k === 'integerOnly') {
        if (typeof v !== 'boolean') {
          throw new BadRequestException('integerOnly must be a boolean');
        }
        cleaned.integerOnly = v;
      } else if (k === 'minDate' || k === 'maxDate') {
        const s = String(v).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) {
          throw new BadRequestException(`Invalid date rule "${k}"`);
        }
        cleaned[k] = s;
      } else {
        const num = Number(v);
        if (!Number.isFinite(num)) {
          throw new BadRequestException(`Rule "${k}" must be a finite number`);
        }
        if (
          (k === 'minLength' ||
            k === 'maxLength' ||
            k === 'minSelect' ||
            k === 'maxSelect') &&
          (!Number.isInteger(num) || num < 0)
        ) {
          throw new BadRequestException(
            `Rule "${k}" must be a non-negative integer`,
          );
        }
        (cleaned as Record<string, unknown>)[k] = num;
      }
    }

    if (
      cleaned.minLength !== undefined &&
      cleaned.maxLength !== undefined &&
      cleaned.minLength > cleaned.maxLength
    ) {
      throw new BadRequestException('minLength cannot exceed maxLength');
    }
    const maxCap =
      fieldType === CustomFieldType.TEXTAREA
        ? MAX_TEXTAREA_LENGTH
        : MAX_TEXT_LENGTH;
    if (cleaned.maxLength !== undefined && cleaned.maxLength > maxCap) {
      throw new BadRequestException(
        `maxLength cannot exceed ${maxCap} for ${fieldType}`,
      );
    }
    if (
      cleaned.min !== undefined &&
      cleaned.max !== undefined &&
      cleaned.min > cleaned.max
    ) {
      throw new BadRequestException('min cannot exceed max');
    }
    if (
      cleaned.minDate !== undefined &&
      cleaned.maxDate !== undefined &&
      cleaned.minDate > cleaned.maxDate
    ) {
      throw new BadRequestException('minDate cannot be after maxDate');
    }
    if (
      cleaned.minSelect !== undefined &&
      cleaned.maxSelect !== undefined &&
      cleaned.minSelect > cleaned.maxSelect
    ) {
      throw new BadRequestException('minSelect cannot exceed maxSelect');
    }

    return Object.keys(cleaned).length > 0 ? cleaned : null;
  }

  private normalizeFieldValue(
    def: CustomFieldDefinition,
    raw: unknown,
    existingValue?: unknown,
  ): unknown {
    if (raw === undefined || raw === null || raw === '') {
      return null;
    }
    const rules = (def.validationRules ?? {}) as CustomFieldValidationRules;

    switch (def.fieldType) {
      case CustomFieldType.NUMBER: {
        const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
        if (!Number.isFinite(num)) {
          throw new BadRequestException(
            `القيمة في "${def.labelAr}" يجب أن تكون رقماً صالحاً`,
          );
        }
        if (rules.integerOnly && !Number.isInteger(num)) {
          throw new BadRequestException(
            `القيمة في "${def.labelAr}" يجب أن تكون عدداً صحيحاً`,
          );
        }
        if (rules.min !== undefined && num < rules.min) {
          throw new BadRequestException(
            `القيمة في "${def.labelAr}" يجب ألا تقل عن ${rules.min}`,
          );
        }
        if (rules.max !== undefined && num > rules.max) {
          throw new BadRequestException(
            `القيمة في "${def.labelAr}" يجب ألا تتجاوز ${rules.max}`,
          );
        }
        return num;
      }
      case CustomFieldType.BOOLEAN: {
        if (typeof raw === 'boolean') return raw;
        if (raw === 'true' || raw === '1' || raw === 1) return true;
        if (raw === 'false' || raw === '0' || raw === 0) return false;
        throw new BadRequestException(
          `القيمة في "${def.labelAr}" يجب أن تكون نعم/لا`,
        );
      }
      case CustomFieldType.DATE: {
        const s = String(raw).trim();
        if (!/^\d{4}-\d{2}-\d{2}/.test(s) || Number.isNaN(Date.parse(s))) {
          throw new BadRequestException(`التاريخ في "${def.labelAr}" غير صالح`);
        }
        const dateOnly = s.slice(0, 10);
        if (rules.minDate && dateOnly < rules.minDate) {
          throw new BadRequestException(
            `التاريخ في "${def.labelAr}" يجب ألا يسبق ${rules.minDate}`,
          );
        }
        if (rules.maxDate && dateOnly > rules.maxDate) {
          throw new BadRequestException(
            `التاريخ في "${def.labelAr}" يجب ألا يتجاوز ${rules.maxDate}`,
          );
        }
        return dateOnly;
      }
      case CustomFieldType.PHONE: {
        const s = String(raw).trim();
        if (!/^[+\d\s()-]{6,20}$/.test(s)) {
          throw new BadRequestException(
            `رقم الهاتف في "${def.labelAr}" غير صالح`,
          );
        }
        return s;
      }
      case CustomFieldType.EMAIL: {
        const s = String(raw).trim();
        if (s.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
          throw new BadRequestException(
            `البريد الإلكتروني في "${def.labelAr}" غير صالح`,
          );
        }
        return s;
      }
      case CustomFieldType.SELECT: {
        const s = String(raw).trim();
        const options = normalizeCustomFieldOptions(def.optionsJson);
        const byId = options.find((o) => o.id === s);
        if (byId) {
          if (!byId.isActive && existingValue !== byId.id) {
            throw new BadRequestException(
              `الاختيار في "${def.labelAr}" مؤرشف ولا يمكن اختياره مجدداً`,
            );
          }
          return byId.id;
        }
        const byLabel = options.filter(
          (o) => o.isActive && (o.labelAr === s || o.labelEn === s),
        );
        if (byLabel.length === 1) {
          return byLabel[0].id;
        }
        throw new BadRequestException(`الاختيار في "${def.labelAr}" غير معتمد`);
      }
      case CustomFieldType.MULTI_SELECT: {
        if (!Array.isArray(raw)) {
          throw new BadRequestException(
            `الحقل "${def.labelAr}" يتطلب قائمة اختيارات`,
          );
        }
        const options = normalizeCustomFieldOptions(def.optionsJson);
        const prevSet = new Set(
          Array.isArray(existingValue) ? existingValue.map(String) : [],
        );
        const resolved: string[] = [];
        for (const item of raw) {
          const s = String(item).trim();
          if (!s) continue;
          const byId = options.find((o) => o.id === s);
          if (byId) {
            if (!byId.isActive && !prevSet.has(byId.id)) {
              throw new BadRequestException(
                `أحد الاختيارات في "${def.labelAr}" مؤرشف ولا يمكن اختياره مجدداً`,
              );
            }
            resolved.push(byId.id);
            continue;
          }
          const byLabel = options.filter(
            (o) => o.isActive && (o.labelAr === s || o.labelEn === s),
          );
          if (byLabel.length === 1) {
            resolved.push(byLabel[0].id);
            continue;
          }
          throw new BadRequestException(
            `أحد الاختيارات في "${def.labelAr}" غير معتمد`,
          );
        }
        const cleaned = Array.from(new Set(resolved));
        if (rules.minSelect !== undefined && cleaned.length < rules.minSelect) {
          throw new BadRequestException(
            `يجب اختيار ${rules.minSelect} خيار(ات) على الأقل في "${def.labelAr}"`,
          );
        }
        if (rules.maxSelect !== undefined && cleaned.length > rules.maxSelect) {
          throw new BadRequestException(
            `الحد الأقصى للاختيارات في "${def.labelAr}" هو ${rules.maxSelect}`,
          );
        }
        return cleaned;
      }
      case CustomFieldType.TEXTAREA: {
        const s = String(raw).trim();
        if (rules.minLength !== undefined && s.length < rules.minLength) {
          throw new BadRequestException(
            `النص في "${def.labelAr}" يجب ألا يقل عن ${rules.minLength} حرفاً`,
          );
        }
        const maxLen = Math.min(
          rules.maxLength ?? MAX_TEXTAREA_LENGTH,
          MAX_TEXTAREA_LENGTH,
        );
        if (s.length > maxLen) {
          throw new BadRequestException(
            `النص في "${def.labelAr}" يتجاوز الحد الأقصى (${maxLen} حرفاً)`,
          );
        }
        return s;
      }
      default: {
        const s = String(raw).trim();
        if (rules.minLength !== undefined && s.length < rules.minLength) {
          throw new BadRequestException(
            `النص في "${def.labelAr}" يجب ألا يقل عن ${rules.minLength} حرفاً`,
          );
        }
        const maxLen = Math.min(
          rules.maxLength ?? MAX_TEXT_LENGTH,
          MAX_TEXT_LENGTH,
        );
        if (s.length > maxLen) {
          throw new BadRequestException(
            `النص في "${def.labelAr}" يتجاوز الحد الأقصى (${maxLen} حرفاً)`,
          );
        }
        return s;
      }
    }
  }

  private async countNonNullFieldValues(
    schoolId: string,
    key: string,
  ): Promise<number> {
    if (!/^[a-z0-9_]{2,50}$/.test(key)) return 0;
    const rows = await this.prisma.$queryRaw<Array<{ cnt: bigint }>>`
      SELECT COUNT(*) AS cnt
      FROM "StudentProfile"
      WHERE "schoolId" = ${schoolId}
        AND "customFields" IS NOT NULL
        AND ("customFields" -> ${key}) IS NOT NULL
        AND jsonb_typeof("customFields" -> ${key}) != 'null'
    `;
    return Number(rows[0]?.cnt ?? 0);
  }

  async migrateLegacyOptionsForSchool(
    schoolId: string,
    actor?: AuditActorContext,
  ) {
    const verifiedActor = this.requireActor(actor);

    return this.prisma.$transaction(async (tx) => {
      const defs = await tx.customFieldDefinition.findMany({
        where: {
          schoolId,
          entityType: CustomFieldEntity.STUDENT,
          fieldType: { in: [CustomFieldType.SELECT, CustomFieldType.MULTI_SELECT] },
        },
      });

    let migratedDefinitions = 0;
    let migratedStudents = 0;
    let concurrentDefinitions = 0;
    let concurrentStudents = 0;
    const ambiguousValues: Array<{ studentId: string; fieldKey: string; value: unknown }> = [];
    const orphanedValues: Array<{ studentId: string; fieldKey: string; value: unknown }> = [];
    const invalidValues: Array<{ studentId: string; fieldKey: string; value: unknown }> = [];

    const labelMapByField = new Map<string, Map<string, string[]>>();
    const stableIdsByField = new Map<string, Set<string>>();
    const legacyIdsByField = new Map<string, Map<string, string>>();

    for (const def of defs) {
      const raw = def.optionsJson;
      const isLegacyStrings =
        Array.isArray(raw) && raw.some((item) => typeof item === 'string');

      let structured: CustomFieldOption[];
      const legacyIds = new Map<string, string>();
      if (isLegacyStrings) {
        const existing = normalizeCustomFieldOptions(
          raw.filter((item) => typeof item !== 'string'),
        );
        const legacy = raw.flatMap((item, idx) => {
          if (typeof item !== 'string' || !item.trim()) return [];
          const label = item.trim();
          const id = `opt_${randomBytes(4).toString('hex')}`;
          legacyIds.set(`legacy_${idx}_${label}`, id);
          return [{
            id,
            labelAr: label,
            labelEn: null,
            sortOrder: idx,
            isActive: true,
          }];
        });
        structured = [...existing, ...legacy];
        const result = await tx.customFieldDefinition.updateMany({
          where: { id: def.id, schoolId, updatedAt: def.updatedAt },
          data: { optionsJson: structured as unknown as Prisma.InputJsonValue },
        });
        if (result.count === 0) {
          concurrentDefinitions += 1;
          continue;
        }
        migratedDefinitions += 1;
      } else {
        structured = normalizeCustomFieldOptions(raw);
      }

      const lmap = new Map<string, string[]>();
      for (const opt of structured) {
        for (const lbl of [opt.labelAr, opt.labelEn].filter(
          (x): x is string => Boolean(x),
        )) {
          const arr = lmap.get(lbl) ?? [];
          if (!arr.includes(opt.id)) arr.push(opt.id);
          lmap.set(lbl, arr);
        }
      }
      labelMapByField.set(def.key, lmap);
      stableIdsByField.set(def.key, new Set(structured.map((option) => option.id)));
      legacyIdsByField.set(def.key, legacyIds);
    }

    if (defs.length > 0) {
      const defByKey = new Map(defs.map((d) => [d.key, d]));
      const students = await tx.studentProfile.findMany({
        where: { schoolId },
        select: { id: true, customFields: true, version: true },
      });

      for (const stu of students) {
        if (
          !stu.customFields ||
          typeof stu.customFields !== 'object' ||
          Array.isArray(stu.customFields)
        ) {
          continue;
        }
        const cf = { ...(stu.customFields as Record<string, unknown>) };
        let changed = false;

        for (const [key, def] of defByKey.entries()) {
          if (!labelMapByField.has(key)) continue;
          const val = cf[key];
          if (val === undefined || val === null || val === '') continue;
          const idSet = stableIdsByField.get(key);
          const legacyIds = legacyIdsByField.get(key);
          const lmap = labelMapByField.get(key) ?? new Map();
          const findLegacyMatches = (value: string): string[] => {
            const legacyId = legacyIds?.get(value);
            if (legacyId) return [legacyId];
            const label = value.trim();
            return lmap.get(label) ?? lmap.get(label.replace(/^legacy_\d+_/, '')) ?? [];
          };

          if (def.fieldType === CustomFieldType.SELECT) {
            if (typeof val !== 'string') {
              invalidValues.push({ studentId: stu.id, fieldKey: key, value: val });
              continue;
            }
            if (idSet?.has(val)) continue;
            const matches = findLegacyMatches(val);
            if (matches.length === 1) {
              cf[key] = matches[0];
              changed = true;
            } else if (matches.length > 1) {
              ambiguousValues.push({ studentId: stu.id, fieldKey: key, value: val });
            } else {
              orphanedValues.push({ studentId: stu.id, fieldKey: key, value: val });
            }
          } else if (def.fieldType === CustomFieldType.MULTI_SELECT) {
            if (!Array.isArray(val)) {
              invalidValues.push({ studentId: stu.id, fieldKey: key, value: val });
              continue;
            }
            const nextArr: unknown[] = [];
            let arrChanged = false;
            for (const item of val) {
              if (typeof item !== 'string') {
                invalidValues.push({ studentId: stu.id, fieldKey: key, value: item });
                nextArr.push(item);
                continue;
              }
              const s = item.trim();
              if (idSet?.has(s)) {
                nextArr.push(item);
                continue;
              }
              const matches = findLegacyMatches(s);
              if (matches.length === 1) {
                nextArr.push(matches[0]);
                arrChanged = true;
              } else if (matches.length > 1) {
                ambiguousValues.push({ studentId: stu.id, fieldKey: key, value: item });
                nextArr.push(item);
              } else {
                orphanedValues.push({ studentId: stu.id, fieldKey: key, value: item });
                nextArr.push(item);
              }
            }
            if (arrChanged) {
              cf[key] = nextArr;
              changed = true;
            }
          }
        }

        if (changed) {
          const result = await tx.studentProfile.updateMany({
            where: { id: stu.id, schoolId, version: stu.version },
            data: { customFields: cf as Prisma.InputJsonValue, version: { increment: 1 } },
          });
          migratedStudents += result.count;
          concurrentStudents += 1 - result.count;
        }
      }
    }

      await this.auditLog.log(
        {
          schoolId,
          actorUserId: verifiedActor.actorUserId,
          action: 'CUSTOM_FIELD_OPTIONS_MIGRATED',
          entityType: 'CustomFieldDefinition',
          metadata: {
            before: { definitionCount: defs.length },
            after: {
              migratedDefinitions,
              migratedStudents,
              concurrentDefinitions,
              concurrentStudents,
              ambiguousCount: ambiguousValues.length,
              orphanedCount: orphanedValues.length,
              invalidCount: invalidValues.length,
            },
          },
          ipAddress: verifiedActor.ipAddress,
          userAgent: verifiedActor.userAgent,
        },
        tx,
      );

      return {
        migratedDefinitions,
        migratedStudents,
        concurrentDefinitions,
        concurrentStudents,
        ambiguousValues,
        orphanedValues,
        invalidValues,
      };
    });
  }

  /**
   * Validates custom-field filters against tenant ownership, active status,
   * caller visibility, and supported operators; returns matching student IDs.
   * Uses uniform error messages to prevent probing restricted field names.
   */
  async filterStudentIdsByCustomFields(
    schoolId: string,
    schoolRoles: SchoolRole[],
    filters: CustomFieldFilterInput[],
    classroomIds: string[] | null,
    status?: StudentStatus,
  ): Promise<string[] | null> {
    if (!filters || filters.length === 0) return null;
    if (filters.length > 5) {
      throw new BadRequestException('Maximum 5 custom field filters allowed');
    }

    const definitions = await this.prisma.customFieldDefinition.findMany({
      where: {
        schoolId,
        entityType: CustomFieldEntity.STUDENT,
        isActive: true,
      },
    });
    const defMap = new Map(definitions.map((d) => [d.key, d]));

    const conditions: Prisma.Sql[] = [
      Prisma.sql`"schoolId" = ${schoolId}`,
    ];
    if (classroomIds?.length) {
      conditions.push(Prisma.sql`"classroomId" IN (${Prisma.join(classroomIds)})`);
    } else if (classroomIds !== null) {
      conditions.push(Prisma.sql`1 = 0`);
    }
    if (status) conditions.push(Prisma.sql`status::text = ${status}`);

    for (const f of filters) {
      const key = typeof f?.fieldKey === 'string' ? f.fieldKey.trim() : '';
      const def = defMap.get(key);
      if (
        !def ||
        !this.canRolesViewField(def.visibility, schoolRoles) ||
        !/^[a-z0-9_]{2,50}$/.test(def.key)
      ) {
        // Uniform message prevents existence probing of ADMIN_ONLY / restricted fields
        throw new BadRequestException('Invalid or unavailable filter field');
      }

      const fieldKey = def.key;
      const op = f.operator;
      const jsonValue = Prisma.sql`("customFields" -> ${fieldKey})`;
      const jsonText = Prisma.sql`("customFields" ->> ${fieldKey})`;

      if (op === 'isEmpty' || op === 'isNotEmpty') {
        const missing = Prisma.sql`(${jsonValue} IS NULL
          OR jsonb_typeof(${jsonValue}) = 'null'
          OR ${jsonText} = ''
          ${def.isRequired ? Prisma.sql`OR (CASE WHEN jsonb_typeof(${jsonValue}) = 'array' THEN jsonb_array_length(${jsonValue}) = 0 ELSE FALSE END)` : Prisma.empty})`;
        conditions.push(op === 'isEmpty' ? missing : Prisma.sql`NOT ${missing}`);
        continue;
      }

      if (def.fieldType === CustomFieldType.NUMBER) {
        if (!['eq', 'gt', 'gte', 'lt', 'lte'].includes(op)) {
          throw new BadRequestException(`Unsupported operator "${op}" for NUMBER`);
        }
        const input = f.value;
        const num = typeof input === 'number' || (typeof input === 'string' && input.trim())
          ? Number(input)
          : NaN;
        if (!Number.isFinite(num)) {
          throw new BadRequestException('Numeric filter value required');
        }
        conditions.push(Prisma.sql`jsonb_typeof(${jsonValue}) = 'number'`);
        const expr = Prisma.sql`(CASE WHEN jsonb_typeof(${jsonValue}) = 'number' THEN CAST(${jsonText} AS NUMERIC) END)`;
        if (op === 'eq') conditions.push(Prisma.sql`${expr} = ${num}`);
        if (op === 'gt') conditions.push(Prisma.sql`${expr} > ${num}`);
        if (op === 'gte') conditions.push(Prisma.sql`${expr} >= ${num}`);
        if (op === 'lt') conditions.push(Prisma.sql`${expr} < ${num}`);
        if (op === 'lte') conditions.push(Prisma.sql`${expr} <= ${num}`);
        continue;
      }

      if (def.fieldType === CustomFieldType.BOOLEAN) {
        if (op !== 'eq') {
          throw new BadRequestException(`Unsupported operator "${op}" for BOOLEAN`);
        }
        const trueValues = [true, 'true', '1', 1];
        const falseValues = [false, 'false', '0', 0];
        const boolVal = trueValues.some((value) => value === f.value);
        if (!boolVal && !falseValues.some((value) => value === f.value)) {
          throw new BadRequestException('Boolean filter value required');
        }
        conditions.push(
          Prisma.sql`jsonb_typeof(${jsonValue}) = 'boolean'
            AND ${jsonText} = ${String(boolVal)}`,
        );
        continue;
      }

      if (def.fieldType === CustomFieldType.DATE) {
        if (!['eq', 'gt', 'gte', 'lt', 'lte'].includes(op)) {
          throw new BadRequestException(`Unsupported operator "${op}" for DATE`);
        }
        const s = typeof f.value === 'string' ? f.value.trim() : '';
        const date = new Date(s);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(date.valueOf())
          || date.toISOString().slice(0, 10) !== s) {
          throw new BadRequestException('Date filter value must be YYYY-MM-DD');
        }
        if (op === 'eq') conditions.push(Prisma.sql`${jsonText} = ${s}`);
        if (op === 'gt') conditions.push(Prisma.sql`${jsonText} > ${s}`);
        if (op === 'gte') conditions.push(Prisma.sql`${jsonText} >= ${s}`);
        if (op === 'lt') conditions.push(Prisma.sql`${jsonText} < ${s}`);
        if (op === 'lte') conditions.push(Prisma.sql`${jsonText} <= ${s}`);
        continue;
      }

      const optionIds = def.fieldType === CustomFieldType.SELECT || def.fieldType === CustomFieldType.MULTI_SELECT
        ? new Set(normalizeCustomFieldOptions(def.optionsJson).map((option) => option.id))
        : null;
      if (def.fieldType === CustomFieldType.MULTI_SELECT) {
        if (op !== 'in') {
          throw new BadRequestException(
            `Unsupported operator "${op}" for MULTI_SELECT`,
          );
        }
        const vals = Array.isArray(f.value) ? f.value : [f.value];
        if (vals.length === 0 || vals.length > 20
          || !vals.every((value) => typeof value === 'string' && optionIds?.has(value))) {
          throw new BadRequestException('Invalid filter option list');
        }
        const orClauses = vals.map(
          (v) =>
            Prisma.sql`(${jsonValue} @> ${JSON.stringify([v])}::jsonb)`,
        );
        conditions.push(
          Prisma.sql`(jsonb_typeof(${jsonValue}) = 'array' AND (${Prisma.join(orClauses, ' OR ')}))`,
        );
        continue;
      }

      if (def.fieldType === CustomFieldType.SELECT) {
        if (op === 'in') {
          const vals = Array.isArray(f.value) ? f.value : [];
          if (vals.length === 0 || vals.length > 20
            || !vals.every((value) => typeof value === 'string' && optionIds?.has(value))) {
            throw new BadRequestException('Invalid filter option list');
          }
          conditions.push(
            Prisma.sql`${jsonText} IN (${Prisma.join(vals)})`,
          );
          continue;
        }
        if (op !== 'eq') {
          throw new BadRequestException(`Unsupported operator "${op}" for SELECT`);
        }
        const s = f.value;
        if (typeof s !== 'string' || !optionIds?.has(s)) {
          throw new BadRequestException('Invalid filter option');
        }
        conditions.push(
          Prisma.sql`${jsonText} = ${s}`,
        );
        continue;
      }

      // TEXT, TEXTAREA, PHONE, EMAIL
      const s = typeof f.value === 'string' ? f.value.trim() : '';
      if (!s || s.length > MAX_TEXTAREA_LENGTH) {
        throw new BadRequestException('Invalid text filter value');
      }
      if (op === 'eq') {
        conditions.push(
          Prisma.sql`${jsonText} = ${s}`,
        );
      } else if (op === 'contains') {
        const likePattern = `%${s.replace(/[%_\\]/g, '\\$&')}%`;
        conditions.push(
          Prisma.sql`${jsonText} ILIKE ${likePattern}`,
        );
      } else {
        throw new BadRequestException(
          `Unsupported operator "${op}" for ${def.fieldType}`,
        );
      }
    }

    const maxMatches = 10_000;
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "StudentProfile" WHERE ${Prisma.join(conditions, ' AND ')}
      LIMIT ${maxMatches + 1}
    `;
    if (rows.length > maxMatches) {
      throw new BadRequestException('Too many matching students. Narrow the custom field or classroom filters.');
    }
    return rows.map((r) => r.id);
  }

  async getStudentCompletenessReport(
    schoolId: string,
    schoolRoles: SchoolRole[],
    scopedRoomIds: string[] | null,
    classroomId?: string,
  ) {
    if (
      classroomId &&
      scopedRoomIds !== null &&
      !scopedRoomIds.includes(classroomId)
    ) {
      throw new ForbiddenException('You do not have access to this classroom');
    }

    const [students, definitions] = await Promise.all([
      this.prisma.studentProfile.findMany({
        where: {
          schoolId,
          ...(scopedRoomIds !== null ? { status: StudentStatus.ACTIVE } : {}),
          ...(classroomId
            ? { classroomId }
            : scopedRoomIds !== null
              ? { classroomId: { in: scopedRoomIds } }
              : {}),
        },
        select: { id: true, customFields: true },
      }),
      this.prisma.customFieldDefinition.findMany({
        where: {
          schoolId,
          entityType: CustomFieldEntity.STUDENT,
          isActive: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    // Only include fields the caller is authorized to view (prevents restricted field/stat leakage)
    const authorizedDefs = definitions.filter((d) =>
      this.canRolesViewField(d.visibility, schoolRoles),
    );
    const totalStudents = students.length;

    const fieldStats = authorizedDefs.map((def) => {
      let completedCount = 0;
      for (const stu of students) {
        const cf =
          stu.customFields &&
          typeof stu.customFields === 'object' &&
          !Array.isArray(stu.customFields)
            ? (stu.customFields as Record<string, unknown>)
            : {};
        const val = cf[def.key];
        const isMissing =
          val === undefined ||
          val === null ||
          val === '' ||
          (def.isRequired && Array.isArray(val) && val.length === 0);
        // Note: 0 (NUMBER) and false (BOOLEAN) are valid completed values!
        if (!isMissing) completedCount += 1;
      }
      const missingCount = totalStudents - completedCount;
      const completionPercent =
        totalStudents === 0
          ? 100
          : Math.round((completedCount / totalStudents) * 100);
      return {
        key: def.key,
        labelAr: def.labelAr,
        labelEn: def.labelEn,
        isRequired: def.isRequired,
        completedCount,
        missingCount,
        completionPercent,
      };
    });

    const requiredDefs = authorizedDefs.filter((d) => d.isRequired);
    let missingRequiredStudentsCount = 0;
    if (requiredDefs.length > 0) {
      for (const stu of students) {
        const cf =
          stu.customFields &&
          typeof stu.customFields === 'object' &&
          !Array.isArray(stu.customFields)
            ? (stu.customFields as Record<string, unknown>)
            : {};
        const hasMissingReq = requiredDefs.some((def) => {
          const val = cf[def.key];
          return (
            val === undefined ||
            val === null ||
            val === '' ||
            (Array.isArray(val) && val.length === 0)
          );
        });
        if (hasMissingReq) missingRequiredStudentsCount += 1;
      }
    }

    return {
      totalStudents,
      missingRequiredStudentsCount,
      fields: fieldStats,
    };
  }

  private buildSafeKey(input: string): string {
    const ascii = input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    if (ascii.length >= 2 && !RESERVED_KEYS.has(ascii)) {
      return ascii;
    }
    return `field_${randomBytes(3).toString('hex')}`;
  }
}
