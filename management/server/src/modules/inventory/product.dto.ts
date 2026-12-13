import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { IsNumberLike } from '../../common/validation';

/** One colour of a product: name, picture and its own stock (e.g. Yellow / 5 pairs). */
export class ColorVariantDto {
  @IsString({ message: 'Each colour needs a name.' }) @IsNotEmpty({ message: 'Each colour needs a name.' }) @MaxLength(50)
  color: string;

  @IsOptional() @IsString()
  imageUrl?: string;

  @IsNumberLike()
  stockQuantity: number;
}

class VariantsField {
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ColorVariantDto)
  variants?: ColorVariantDto[];
}

export class CreateShoeProductDto extends VariantsField {
  @IsString({ message: 'Product name is required.' }) @IsNotEmpty({ message: 'Product name is required.' }) @MaxLength(200)
  name: string;

  @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @IsOptional() @IsString() @MaxLength(50) category?: string;
  @IsOptional() @IsString() @MaxLength(100) subCategory?: string;
  @IsOptional() @IsNumberLike() costPrice?: number;
  @IsOptional() @IsNumberLike() price?: number;
  @IsOptional() @IsNumberLike() originalPrice?: number | null;
  @IsOptional() @IsNumberLike() stockQuantity?: number;
  @IsOptional() @IsNumberLike() lowStockThreshold?: number;
  @IsOptional() @IsString() @MaxLength(500) sizesJson?: string;
  @IsOptional() @IsString() @MaxLength(500) colorsJson?: string;
  @IsOptional() @IsString() imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isPublished?: boolean;
}
export class UpdateShoeProductDto extends PartialType(CreateShoeProductDto) {}

export class CreateClothingProductDto extends VariantsField {
  @IsString({ message: 'Product name is required.' }) @IsNotEmpty({ message: 'Product name is required.' }) @MaxLength(200)
  name: string;

  @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @IsOptional() @IsString() @MaxLength(50) sku?: string;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsString() @MaxLength(20) gender?: string;
  @IsOptional() @IsString() @MaxLength(20) size?: string;
  @IsOptional() @IsString() @MaxLength(300) color?: string;
  @IsOptional() @IsString() @MaxLength(100) material?: string;
  @IsOptional() @IsString() @MaxLength(20) season?: string;
  @IsOptional() @IsNumberLike() costPrice?: number;
  @IsOptional() @IsNumberLike() sellingPrice?: number;
  @IsOptional() @IsNumberLike() discountedPrice?: number | null;
  @IsOptional() @IsNumberLike() stockQuantity?: number;
  @IsOptional() @IsNumberLike() lowStockThreshold?: number;
  @IsOptional() @IsString() imageUrl?: string | null;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() isPublished?: boolean;
}
export class UpdateClothingProductDto extends PartialType(CreateClothingProductDto) {}

export class PublishDto {
  @IsBoolean({ message: 'isPublished must be true or false.' }) isPublished: boolean;
}

export class StockDto {
  @IsNumberLike() quantity: number;
  /** required for products with colour variants: which colour's count is being corrected */
  @IsOptional() @IsString() @MaxLength(50) color?: string;
}

/** One line of a POS bill. `color` = which colour was sold (required when the product has colour variants). */
export class SaleLineDto {
  @IsString() productId: string;
  @IsOptional() @IsString() productName?: string;
  @IsOptional() @IsString() @MaxLength(20) size?: string;
  @IsOptional() @IsString() @MaxLength(50) color?: string;
  @IsOptional() @IsString() @MaxLength(50) sku?: string;
  @IsNumberLike() quantity: number;
  @IsNumberLike() unitPrice: number;
  @IsOptional() @IsNumberLike() lineTotal?: number;
  @IsOptional() @IsString() brand?: string;
  @IsOptional() @IsString() imageUrl?: string;
}

export class CreateShoeSaleDto {
  @IsOptional() @IsString() @MaxLength(200) customerName?: string;
  @IsOptional() @IsString() @MaxLength(20) customerPhone?: string;
  @IsOptional() @IsString() @MaxLength(50) paymentMethod?: string;
  @IsOptional() @IsNumberLike() discountAmount?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsArray({ message: 'Cart is empty.' }) @ValidateNested({ each: true }) @Type(() => SaleLineDto)
  cartItems: SaleLineDto[];
}

export class CreateClothingSaleDto {
  @IsOptional() @IsString() @MaxLength(200) customerName?: string;
  @IsOptional() @IsString() @MaxLength(20) customerPhone?: string;
  @IsOptional() @IsString() @MaxLength(200) customerEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(50) paymentMethod?: string;
  @IsOptional() @IsNumberLike() amountPaid?: number;
  @IsOptional() @IsString() @MaxLength(100) salesmanName?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsNumberLike() discountAmount?: number;
  @IsOptional() @IsNumberLike() taxAmount?: number;
  @IsOptional() @IsNumberLike() subTotal?: number;
  @IsOptional() @IsNumberLike() totalAmount?: number;
  @IsOptional() @IsNumberLike() totalItemCount?: number;
  @IsArray({ message: 'Cart is empty.' }) @ValidateNested({ each: true }) @Type(() => SaleLineDto)
  items: SaleLineDto[];
}
