import { Module } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { M } from '../../database/schemas';
import { CLOTHES_STAFF, SHOE_STAFF, StaffService } from './staff.service';
import { ClothesStaffController, ShoeStaffController } from './staff.controller';

/** Two instances of the same payroll engine, wired to each vertical's collections with factory providers. */
@Module({
  controllers: [ShoeStaffController, ClothesStaffController],
  providers: [
    {
      provide: SHOE_STAFF,
      useFactory: (Salesman, Attendance, SalaryRecord, Advance) => new StaffService({ Salesman, Attendance, SalaryRecord, Advance, fk: 'salesmanId', idPrefix: 'EMP' }),
      inject: [getModelToken(M.ShoeSalesman), getModelToken(M.ShoeSalesmanAttendance), getModelToken(M.ShoeSalaryRecord), getModelToken(M.ShoeAdvance)],
    },
    {
      provide: CLOTHES_STAFF,
      useFactory: (Salesman, Attendance, SalaryRecord, Advance) => new StaffService({ Salesman, Attendance, SalaryRecord, Advance, fk: 'clothingSalesmanId', idPrefix: 'CLT' }),
      inject: [getModelToken(M.ClothingSalesman), getModelToken(M.ClothingSalesmanAttendance), getModelToken(M.ClothingSalaryRecord), getModelToken(M.ClothingAdvance)],
    },
  ],
  exports: [SHOE_STAFF, CLOTHES_STAFF],
})
export class StaffModule {}
