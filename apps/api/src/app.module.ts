import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AccessScopeModule } from './core/access-scope/access-scope.module';
import { AuditLogModule } from './core/audit-log/audit-log.module';
import { AuthModule } from './core/auth/auth.module';
import { CustomFieldsModule } from './core/custom-fields/custom-fields.module';
import { RateLimitModule } from './core/guards/rate-limit.module';
import { CustomRolesModule } from './core/roles/custom-roles.module';
import { SectorRegistryModule } from './core/extensibility/sector-registry.module';
import { MinistryModule } from './core/ministry/ministry.module';
import { SchoolAdminModule } from './core/school-admin/school-admin.module';
import { TenantsModule } from './core/tenants/tenants.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { FinanceModule } from './modules/finance/finance.module';
import { GroupsModule } from './modules/groups/groups.module';
import { HomeworkModule } from './modules/homework/homework.module';
import { TransportModule } from './modules/transport/transport.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    PrismaModule,
    SectorRegistryModule,
    RateLimitModule,
    AccessScopeModule,
    AuditLogModule,
    CustomFieldsModule,
    CustomRolesModule,
    AuthModule,
    TenantsModule,
    MinistryModule,
    SchoolAdminModule,
    GroupsModule,
    CommunicationModule,
    AttendanceModule,
    HomeworkModule,
    TransportModule,
    FinanceModule,
  ],
})
export class AppModule {}
