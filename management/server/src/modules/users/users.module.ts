import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { AuditController } from '../audit/audit.controller';
import { AuthModule } from '../auth/auth.module';

@Module({ imports: [AuthModule], controllers: [UsersController, AuditController] })
export class UsersModule {}
