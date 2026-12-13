import { Schema } from 'mongoose';
import { ColorVariantSchema } from './color-variant.schema';

export const ShoeProductSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 200 },
    brand: { type: String, maxlength: 100, default: '' },
    category: { type: String, maxlength: 50, default: 'Men' },        // Men, Women, Kids
    subCategory: { type: String, maxlength: 100, default: '' },        // Running, Casual, Sports, Formal
    costPrice: { type: Number, default: 0 },                           // what the shop paid (real profit/loss)
    price: { type: Number, default: 0 },
    originalPrice: { type: Number, default: null },
    stockQuantity: { type: Number, default: 0 },                       // = sum of variants when variants exist
    lowStockThreshold: { type: Number, default: 5 },
    sizesJson: { type: String, maxlength: 500, default: '' },          // "38,39,40,41,42,43"
    colorsJson: { type: String, maxlength: 500, default: '' },         // "Black,White,Red" (kept in sync with variants)
    variants: { type: [ColorVariantSchema], default: [] },             // per-colour image + stock
    imageUrl: { type: String, default: '', maxlength: 1_500_000 },
    description: { type: String, maxlength: 1000, default: '' },
    isActive: { type: Boolean, default: true },
    isPublished: { type: Boolean, default: true },                     // shown on the public Store
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
ShoeProductSchema.index({ shopId: 1, isPublished: 1, isActive: 1, createdAt: -1 });

ShoeProductSchema.virtual('sizes').get(function (this: any) {
  return this.sizesJson ? this.sizesJson.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
});
ShoeProductSchema.virtual('colors').get(function (this: any) {
  if (this.variants && this.variants.length) return this.variants.map((v: any) => v.color);
  return this.colorsJson ? this.colorsJson.split(',').map((c: string) => c.trim()).filter(Boolean) : [];
});
ShoeProductSchema.virtual('isLowStock').get(function (this: any) {
  return this.stockQuantity > 0 && this.stockQuantity <= this.lowStockThreshold;
});
ShoeProductSchema.virtual('isOutOfStock').get(function (this: any) {
  return this.stockQuantity <= 0;
});
ShoeProductSchema.set('toJSON', { virtuals: true });
ShoeProductSchema.set('toObject', { virtuals: true });
