import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { IsAmount, IsDateLike, IsEmailOrEmpty, IsPhoneLike, trimValue } from '../../common/validation';

/** Salesman / staff member (shoes or clothes). */
export class CreateStaffDto {
  @Transform(trimValue) @IsString({ message: 'Name is required' }) @IsNotEmpty({ message: 'Name is required' }) @MaxLength(100)
  name: string;

  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(30) employeeId?: string;
  @IsOptional() @Transform(trimValue) @IsPhoneLike() phone?: string;
  @IsOptional() @Transform(trimValue) @IsEmailOrEmpty() email?: string;
  @IsOptional() @IsAmount(0, 10_000_000, { message: 'Salary must be a number between 0 and 10,000,000.' }) salary?: number;
  @IsOptional() @IsDateLike({ message: 'Joining date is not a valid date.' }) joiningDate?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(300) address?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateStaffDto extends PartialType(CreateStaffDto) {}

export class AttendanceDto {
  @IsDateLike({ message: 'Attendance date is not a valid date.' }) @IsNotEmpty({ message: 'Attendance date is required.' })
  date: string;

  @IsBoolean({ message: 'isPresent must be true or false.' }) isPresent: boolean;
  @IsOptional() @IsString() @MaxLength(10) checkIn?: string;
  @IsOptional() @IsString() @MaxLength(10) checkOut?: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}

export class MonthYearDto {
  @IsAmount(1, 12, { message: 'Month must be between 1 and 12.' }) month: number;
  @IsAmount(2000, 2100, { message: 'Year must be between 2000 and 2100.' }) year: number;
}

export class SalaryPayDto extends MonthYearDto {
  @IsAmount(0, 10_000_000, { message: 'Amount paid must be a number between 0 and 10,000,000.' }) amountPaid: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class BonusDto extends MonthYearDto {
  @IsAmount(0, 10_000_000, { message: 'Bonus must be a number between 0 and 10,000,000.' }) bonus: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AdvanceDto {
  @IsAmount(0.01, 10_000_000, { message: 'Advance amount must be greater than 0.' }) amount: number;
  @IsOptional() @IsDateLike() date?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
