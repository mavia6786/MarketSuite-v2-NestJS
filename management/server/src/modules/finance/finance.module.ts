import { Module } from '@nestjs/common';
import { StaffModule } from '../staff/staff.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({ imports: [StaffModule], controllers: [FinanceController], providers: [FinanceService] })
export class FinanceModule {}
