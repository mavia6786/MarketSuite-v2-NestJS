import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsAmount, IsEmailOrEmpty, IsPhoneLike, trimValue } from '../../common/validation';


export class UpdateShopDto {
  @IsOptional() @Transform(trimValue) @IsString() @IsNotEmpty({ message: 'Shop name is required.' }) @MaxLength(200) name?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(100) ownerName?: string;
  @IsOptional() @Transform(trimValue) @IsPhoneLike() phone?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(500) address?: string;
  @IsOptional() @Transform(trimValue) @IsString() @MaxLength(100) city?: string;
  @IsOptional() @Transform(trimValue) @IsEmailOrEmpty() email?: string;
}

export class StorefrontDto {
  @IsBoolean({ message: 'storefrontEnabled must be true or false.' }) storefrontEnabled: boolean;
}

/** Home-delivery settings. The service re-checks ranges and min <= max. */
export class ShopDeliveryDto {
  @IsOptional() @IsBoolean({ message: 'enabled must be true or false.' }) enabled?: boolean;
  @IsOptional() @IsAmount(0, 100000, { message: 'Delivery fee must be a number between 0 and 100000.' }) fee?: number;
  @IsOptional() @IsAmount(0, 10000000, { message: 'Free delivery above must be a number between 0 and 10000000.' }) freeAbove?: number;
  @IsOptional() @IsAmount(0, 60, { message: 'Minimum delivery days must be a number between 0 and 60.' }) etaMinDays?: number;
  @IsOptional() @IsAmount(0, 60, { message: 'Maximum delivery days must be a number between 0 and 60.' }) etaMaxDays?: number;
  /** Array of city names, or one comma-separated string. */
  @IsOptional() cities?: string[] | string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
