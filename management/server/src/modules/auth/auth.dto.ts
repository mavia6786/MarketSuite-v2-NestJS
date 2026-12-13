import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { IsEmailOrEmpty, IsPhoneLike } from '../../common/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class LoginDto {
  @Transform(trim) @IsString({ message: 'Email and password are required.' }) @IsNotEmpty({ message: 'Email and password are required.' }) @MaxLength(200)
  email: string;

  @IsString({ message: 'Email and password are required.' }) @IsNotEmpty({ message: 'Email and password are required.' })
  password: string;
}

export class RegisterDto {
  @Transform(trim) @IsString({ message: 'Full name, email and password are required.' }) @IsNotEmpty({ message: 'Full name, email and password are required.' }) @MaxLength(100)
  fullName: string;

  @Transform(trim) @IsString({ message: 'Full name, email and password are required.' }) @IsNotEmpty({ message: 'Full name, email and password are required.' }) @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(200)
  email: string;

  @IsString({ message: 'Full name, email and password are required.' }) @IsNotEmpty({ message: 'Full name, email and password are required.' })
  password: string;

  @IsOptional() @Transform(trim) @IsPhoneLike()
  phone?: string;
}

export class RegisterShopDto {
  @Transform(trim) @IsString({ message: 'Shop name and type are required.' }) @IsNotEmpty({ message: 'Shop name and type are required.' }) @MaxLength(200)
  name: string;

  @IsIn(['Shoes', 'Clothes'], { message: "Shop type must be 'Shoes' or 'Clothes'." })
  type: 'Shoes' | 'Clothes';

  @Transform(trim) @IsString({ message: 'Owner name is required.' }) @IsNotEmpty({ message: 'Owner name is required.' }) @MaxLength(100) ownerName: string;
  @Transform(trim) @IsString({ message: 'Shop phone number is required.' }) @IsNotEmpty({ message: 'Shop phone number is required.' }) @IsPhoneLike() phone: string;
  @Transform(trim) @IsString({ message: 'Shop address is required.' }) @IsNotEmpty({ message: 'Shop address is required.' }) @MaxLength(500) address: string;
  @Transform(trim) @IsString({ message: 'City is required.' }) @IsNotEmpty({ message: 'City is required.' }) @MaxLength(100) city: string;
  @IsOptional() @Transform(trim) @IsEmailOrEmpty({ message: 'Enter a valid shop email address.' }) email?: string;
}

export class ChangePasswordDto {
  @IsString({ message: 'Current and new password are required.' }) currentPassword: string;
  @IsString({ message: 'Current and new password are required.' }) newPassword: string;
}
