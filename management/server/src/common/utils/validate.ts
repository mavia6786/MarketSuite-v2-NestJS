// Small input validation helpers shared by sale / purchase flows.
// Every helper throws a BadRequest-style error with a user-readable message (mapped to HTTP 400).
import { isValidObjectId } from 'mongoose';
import { round2 } from './money';
import { badRequest } from '../http-error';

export const MAX_LINES = 200;
export const MAX_QTY = 100000;

export const isId = (v: unknown): boolean => isValidObjectId(v) && String(v).length === 24;
export { round2 };

export function positiveInt(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0 || n > MAX_QTY) throw badRequest(`${label} must be a whole number between 1 and ${MAX_QTY}.`);
  return n;
}

export function money(v: unknown, label: string, { min = 0, allowZero = true } = {}): number {
  const n = Number(v);
  if (v === '' || v === null || v === undefined || !Number.isFinite(n)) throw badRequest(`${label} must be a number.`);
  if (n < min || (!allowZero && n === 0)) throw badRequest(`${label} must be ${allowZero ? 'zero or more' : 'greater than zero'}.`);
  return round2(n);
}

export const text = (v: unknown, max = 200): string => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));

export interface SaleLine {
  productId: string;
  productName: string;
  size: string;
  color: string;
  sku: string;
  quantity: number;
  unitPrice: number;
}

/** Validates & normalises cart lines (quantities and prices must be sane). */
export function normalizeSaleLines(raw: unknown): SaleLine[] {
  if (!Array.isArray(raw) || raw.length === 0) throw badRequest('Cart is empty.');
  if (raw.length > MAX_LINES) throw badRequest(`Too many line items (max ${MAX_LINES}).`);
  return raw.map((l: any, i: number) => {
    const n = i + 1;
    if (!l || !isId(l.productId)) throw badRequest(`Line ${n}: invalid product.`);
    return {
      productId: String(l.productId),
      productName: text(l.productName),
      size: text(l.size, 20),
      color: text(l.color, 50),
      sku: text(l.sku, 50),
      quantity: positiveInt(l.quantity, `Line ${n}: quantity`),
      unitPrice: money(l.unitPrice, `Line ${n}: unit price`, { allowZero: false }),
    };
  });
}

export function normalizeDiscount(v: unknown, subTotal: number): number {
  const d = money(v === undefined || v === null || v === '' ? 0 : v, 'Discount');
  if (d > subTotal) throw badRequest('Discount cannot exceed the sub-total.');
  return d;
}

export const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
