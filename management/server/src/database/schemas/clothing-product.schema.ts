import { Schema } from 'mongoose';
import { ColorVariantSchema } from './color-variant.schema';

export const ClothingProductSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 200 },
    brand: { type: String, maxlength: 100, default: '' },
    sku: { type: String, maxlength: 50, default: '' },
    category: { type: String, maxlength: 100, default: '' },
    gender: { type: String, maxlength: 20, default: 'Unisex' },
    size: { type: String, maxlength: 20, default: '' },
    color: { type: String, maxlength: 300, default: '' },                // single colour, or "Black, White" when variants exist
    variants: { type: [ColorVariantSchema], default: [] },              // per-colour image + stock
    material: { type: String, maxlength: 100, default: '' },
    season: { type: String, maxlength: 20, default: 'All Season' },
    costPrice: { type: Number, default: 0 },
    sellingPrice: { type: Number, default: 0 },
    discountedPrice: { type: Number, default: null },
    stockQuantity: { type: Number, default: 0 },                         // = sum of variants when variants exist
    lowStockThreshold: { type: Number, default: 5 },
    imageUrl: { type: String, maxlength: 1_500_000, default: null },
    description: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    isPublished: { type: Boolean, default: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
ClothingProductSchema.index({ shopId: 1, isPublished: 1, isActive: 1, createdAt: -1 });

ClothingProductSchema.virtual('isOutOfStock').get(function (this: any) {
  return this.stockQuantity <= 0;
});
ClothingProductSchema.virtual('isLowStock').get(function (this: any) {
  return this.stockQuantity > 0 && this.stockQuantity <= this.lowStockThreshold;
});
ClothingProductSchema.virtual('colors').get(function (this: any) {
  if (this.variants && this.variants.length) return this.variants.map((v: any) => v.color);
  return this.color ? [this.color] : [];
});
ClothingProductSchema.virtual('effectivePrice').get(function (this: any) {
  if (this.discountedPrice && this.discountedPrice > 0 && this.discountedPrice < this.sellingPrice) return this.discountedPrice;
  return this.sellingPrice;
});
ClothingProductSchema.set('toJSON', { virtuals: true });
ClothingProductSchema.set('toObject', { virtuals: true });
