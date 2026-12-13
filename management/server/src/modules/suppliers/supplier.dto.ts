import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { IsAmount, IsDateLike, IsEmailOrEmpty, IsPhoneLike, trimValue } from '../../common/validation';

export class CreateSupplierDto {
  @Transform(trimValue) @IsString({ message: 'Company name is required' }) @IsNotEmpty({ message: 'Company name is required' }) @MaxLength(150)
  companyName: string;

  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(100) contactPerson?: string;
  @IsOptional() @Transform(trimValue) @IsPhoneLike() phone?: string;
  @IsOptional() @Transform(trimValue) @IsEmailOrEmpty() email?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(300) address?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(100) city?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(300) productsSupplied?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}

export class PurchaseOrderItemDto {
  @IsOptional() @IsString() productId?: string;
  @IsString({ message: 'Each item needs a product name.' }) @MaxLength(200) productName: string;
  @IsOptional() @IsString() @MaxLength(50) color?: string;
  @IsAmount(0, 1_000_000, { message: 'Item quantity must be a number between 0 and 1,000,000.' }) quantity: number;
  @IsOptional() @IsAmount(0, 100_000_000, { message: 'Unit cost must be 0 or more.' }) unitCost?: number;
}

export class CreatePurchaseOrderDto {
  @IsString({ message: 'Supplier is required' }) @IsNotEmpty({ message: 'Supplier is required' }) supplierId: string;
  @IsOptional() @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => PurchaseOrderItemDto) items?: PurchaseOrderItemDto[];
  @IsOptional() @IsString() @MaxLength(1000) itemsDescription?: string;
  @IsOptional() @IsAmount(0, 100_000_000) totalAmount?: number;
  @IsOptional() @IsAmount(0, 100_000_000, { message: 'Advance payment must be 0 or more.' }) initialPayment?: number;
  @IsOptional() @IsString() @MaxLength(50) paymentMethod?: string;
  @IsOptional() @IsDateLike() orderDate?: string;
  @IsOptional() @IsDateLike() expectedDelivery?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UpdatePurchaseOrderDto {
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsDateLike() expectedDelivery?: string | null;
  @IsOptional() @IsIn(['Confirmed'], { message: "Only 'Confirmed' can be set here (use receive/cancel for the rest)." }) status?: string;
}

export class SupplierPaymentDto {
  @IsAmount(0.01, 100_000_000, { message: 'Payment amount must be greater than 0.' }) amount: number;
  @IsOptional() @IsDateLike() date?: string;
  @IsOptional() @IsString() @MaxLength(50) method?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
