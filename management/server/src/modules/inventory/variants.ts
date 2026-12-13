// Colour variants: each colour of a product has its own picture and its own stock.
import { badRequest } from '../../common/http-error';

export interface ColorVariant {
  color: string;
  imageUrl: string;
  stockQuantity: number;
}

export const MAX_VARIANTS = 20;
const MAX_IMAGE_CHARS = 1_400_000; // ~1 MB image after base64 (the portal resizes uploads to ~600px JPEG first)

/** http(s) links and uploaded data:image URIs are allowed; anything else (javascript:, file:, ...) is dropped. */
export function safeImage(u: unknown): string {
  if (typeof u !== 'string') return '';
  const s = u.trim();
  if (/^https?:\/\//i.test(s)) return s.slice(0, 2000);
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(s) && s.length <= MAX_IMAGE_CHARS) return s;
  return '';
}

/** Validates the variants sent by the portal. Returns null when the field was not sent (keep existing). */
export function normalizeVariants(raw: unknown): ColorVariant[] | null {
  if (raw === undefined) return null;
  if (raw === null) return [];
  if (!Array.isArray(raw)) throw badRequest('variants must be a list of colours.');
  if (raw.length > MAX_VARIANTS) throw badRequest(`At most ${MAX_VARIANTS} colours per product.`);
  const seen = new Set<string>();
  return raw.map((v: any, i: number) => {
    const color = typeof v?.color === 'string' ? v.color.trim().slice(0, 50) : '';
    if (!color) throw badRequest(`Colour ${i + 1}: name is required.`);
    if (color.includes(',')) throw badRequest(`Colour "${color}" must not contain a comma.`);
    const key = color.toLowerCase();
    if (seen.has(key)) throw badRequest(`Colour "${color}" is listed twice.`);
    seen.add(key);
    const qty = Number(v?.stockQuantity ?? 0);
    if (!Number.isInteger(qty) || qty < 0 || qty > 100000) throw badRequest(`Colour "${color}": stock must be a whole number (0 or more).`);
    const imageUrl = safeImage(v?.imageUrl);
    if (v?.imageUrl && !imageUrl) throw badRequest(`Colour "${color}": image must be an http(s) link or an uploaded image under 1 MB.`);
    return { color, imageUrl, stockQuantity: qty };
  });
}

export const variantTotal = (variants: ColorVariant[]): number => variants.reduce((s, v) => s + (v.stockQuantity || 0), 0);

/** Case-insensitive colour lookup on a product document. */
export function findVariant(product: any, color: string): any | null {
  if (!product?.variants?.length || !color) return null;
  const key = String(color).trim().toLowerCase();
  return product.variants.find((v: any) => String(v.color).toLowerCase() === key) || null;
}
