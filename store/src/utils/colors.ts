import type { ProductVariant, PublicProduct } from '@/types';

/** Colour name -> CSS swatch for the little colour dots. Unknown names fall back to grey. */
const MAP: Record<string, string> = {
  black: '#111827', white: '#ffffff', red: '#dc2626', blue: '#2563eb', navy: '#1e3a8a', grey: '#9ca3af', gray: '#9ca3af',
  brown: '#92400e', beige: '#e7d8b8', pink: '#ec4899', purple: '#9333ea', green: '#16a34a', olive: '#65a30d', orange: '#f97316',
  yellow: '#facc15', maroon: '#7f1d1d', cream: '#fef3c7', silver: '#cbd5e1', gold: '#d4a017', khaki: '#c3b091', teal: '#0d9488',
  'sky blue': '#38bdf8', 'off white': '#f8fafc', mustard: '#d4a017', peach: '#fdba74',
  multi: 'linear-gradient(135deg,#f43f5e,#facc15,#22c55e,#3b82f6)',
};

export const swatchOf = (name: string): string => MAP[name.trim().toLowerCase()] ?? '#cbd5e1';

export const variantsOf = (p: PublicProduct): ProductVariant[] => (Array.isArray(p.variants) ? p.variants : []);

export function findVariant(p: PublicProduct, color: string): ProductVariant | undefined {
  const c = color.trim().toLowerCase();
  return c ? variantsOf(p).find((v) => v.color.toLowerCase() === c) : undefined;
}

/** Picture for a colour: the colour's own picture, else the product picture. */
export function imageFor(p: PublicProduct, color: string): string {
  return findVariant(p, color)?.imageUrl || p.imageUrl;
}
