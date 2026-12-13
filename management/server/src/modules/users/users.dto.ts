import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { IsPhoneLike, trimValue } from '../../common/validation';

const REQ = 'Full name, email, role and a temporary password are required.';

export class CreateUserDto {
  @Transform(trimValue) @IsString({ message: REQ }) @IsNotEmpty({ message: REQ }) @MaxLength(100) fullName: string;
  @Transform(trimValue) @IsString({ message: REQ }) @IsNotEmpty({ message: REQ }) @IsEmail({}, { message: 'Enter a valid email address.' }) @MaxLength(200) email: string;
  @IsString({ message: REQ }) @IsNotEmpty({ message: REQ }) role: string;
  @IsString({ message: REQ }) @IsNotEmpty({ message: REQ }) password: string;
  @IsOptional() @Transform(trimValue) @IsPhoneLike() phone?: string;
}

export class UpdateUserDto {
  @IsOptional() @Transform(trimValue) @IsString() @IsNotEmpty({ message: 'Full name cannot be empty.' }) @MaxLength(100) fullName?: string;
  @IsOptional() @Transform(trimValue) @IsPhoneLike() phone?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsBoolean({ message: 'isActive must be true or false.' }) isActive?: boolean;
}

export class ResetPasswordDto {
  @IsString({ message: 'A new temporary password is required.' }) @IsNotEmpty({ message: 'A new temporary password is required.' }) newPassword: string;
}
