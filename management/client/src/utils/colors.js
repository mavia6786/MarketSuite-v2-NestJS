// Colour names -> CSS swatch (for the little dot next to a colour). Unknown names fall back to grey.
const MAP = {
  black: '#111827', white: '#ffffff', red: '#dc2626', blue: '#2563eb', navy: '#1e3a8a', grey: '#9ca3af', gray: '#9ca3af',
  brown: '#92400e', beige: '#e7d8b8', pink: '#ec4899', purple: '#9333ea', green: '#16a34a', olive: '#65a30d', orange: '#f97316',
  yellow: '#facc15', maroon: '#7f1d1d', cream: '#fef3c7', silver: '#cbd5e1', gold: '#d4a017', khaki: '#c3b091', teal: '#0d9488',
  'sky blue': '#38bdf8', 'off white': '#f8fafc', mustard: '#d4a017', peach: '#fdba74', multi: 'linear-gradient(135deg,#f43f5e,#facc15,#22c55e,#3b82f6)',
};
export const swatchOf = (name) => MAP[String(name || '').trim().toLowerCase()] || '#cbd5e1';
export const PRESET_COLORS = ['Black', 'White', 'Red', 'Blue', 'Navy', 'Grey', 'Brown', 'Beige', 'Pink', 'Purple', 'Green', 'Orange', 'Yellow', 'Maroon'];

/** Stock of one colour of a product (falls back to the product total for products without colours). */
export const stockOfColor = (product, color) => {
  const v = (product?.variants || []).find((x) => x.color.toLowerCase() === String(color || '').toLowerCase());
  return v ? v.stockQuantity : product?.stockQuantity ?? 0;
};
/** Picture to show for a colour: the colour's own picture, else the product picture. */
export const imageOfColor = (product, color) => {
  const v = (product?.variants || []).find((x) => x.color.toLowerCase() === String(color || '').toLowerCase());
  return (v && v.imageUrl) || product?.imageUrl || '';
};
export const hasVariants = (p) => Array.isArray(p?.variants) && p.variants.length > 0;
