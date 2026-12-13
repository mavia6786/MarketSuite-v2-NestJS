import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { IsAmount, IsDateLike, trimValue } from '../../common/validation';

export class CreateExpenseDto {
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(50) category?: string;
  @IsAmount(0.01, 100_000_000, { message: 'Amount must be greater than 0' }) amount: number;
  @IsOptional() @IsDateLike() date?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(300) note?: string;
}
