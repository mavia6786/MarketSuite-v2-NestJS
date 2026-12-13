import { Schema } from 'mongoose';

/**
 * One colour of a product, with its own picture and its own stock.
 * Example: a shoe in Yellow (5 pairs), Blue (4) and Red (3). The product's stockQuantity is always the sum of its variants.
 * imageUrl is an http(s) link or a small uploaded image (data:image/...;base64, resized in the browser).
 */
export const ColorVariantSchema = new Schema(
  {
    color: { type: String, required: true, trim: true, maxlength: 50 },
    imageUrl: { type: String, default: '', maxlength: 1_500_000 },
    stockQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);
