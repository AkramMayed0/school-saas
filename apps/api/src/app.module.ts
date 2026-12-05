import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AccessScopeModule } from './core/access-scope/access-scope.module';
import { AuthModule } from './core/auth/auth.module';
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
    AccessScopeModule,
    AuthModule,
    TenantsModule,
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
