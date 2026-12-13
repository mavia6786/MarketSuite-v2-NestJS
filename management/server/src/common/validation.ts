import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';
import { registerDecorator, ValidationOptions } from 'class-validator';

function flatten(errors: ValidationError[], parent = ''): string[] {
  const out: string[] = [];
  for (const e of errors) {
    const path = parent ? `${parent}.${e.property}` : e.property;
    if (e.constraints) out.push(...Object.values(e.constraints));
    if (e.children?.length) out.push(...flatten(e.children, path));
  }
  return out;
}

/**
 * Global ValidationPipe: DTO classes (class-validator) validate every body.
 *  - whitelist: unknown fields are stripped (mass-assignment protection)
 *  - errors -> 400 { message: '<first problem>', code: 'VALIDATION', errors: [...] }
 */
export const globalValidationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) => {
      const list = flatten(errors);
      return new BadRequestException({ message: list[0] || 'Invalid input.', code: 'VALIDATION', errors: list });
    },
  });

/** Accepts a number or a numeric string ("1200"), or empty/null (optional fields). */
export function IsNumberLike(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isNumberLike',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be a number.`, ...options },
      validator: {
        validate: (v: unknown) =>
          v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))),
      },
    });
}

const numOf = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/** Money / quantity: a number (or numeric string) between min and max. Empty values are left to @IsOptional. */
export function IsAmount(min = 0, max = 100_000_000, options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isAmount',
      target: object.constructor,
      propertyName,
      constraints: [min, max],
      options: { message: `${propertyName} must be a number between ${min} and ${max}.`, ...options },
      validator: {
        validate: (v: unknown) => {
          const n = numOf(v);
          return Number.isFinite(n) && n >= min && n <= max;
        },
      },
    });
}

/** Pakistani / international phone: digits, spaces, dashes, brackets and an optional leading +, 7 to 20 characters. Empty is allowed. */
export const PHONE_RE = /^\+?[\d\s\-()]{7,20}$/;
export function IsPhoneLike(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isPhoneLike',
      target: object.constructor,
      propertyName,
      options: { message: 'Enter a valid phone number (e.g. 0300 1234567).', ...options },
      validator: { validate: (v: unknown) => v === '' || v === null || (typeof v === 'string' && PHONE_RE.test(v.trim())) },
    });
}

/** Optional email: empty or a valid address. */
export function IsEmailOrEmpty(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isEmailOrEmpty',
      target: object.constructor,
      propertyName,
      options: { message: 'Enter a valid email address.', ...options },
      validator: { validate: (v: unknown) => v === '' || v === null || (typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) && v.length <= 200) },
    });
}

/** A date string/number that JavaScript can parse. Empty is allowed. */
export function IsDateLike(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isDateLike',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be a valid date.`, ...options },
      validator: {
        validate: (v: unknown) =>
          v === '' || v === null || ((typeof v === 'string' || typeof v === 'number') && !Number.isNaN(new Date(v).getTime())),
      },
    });
}

export const trimValue = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
