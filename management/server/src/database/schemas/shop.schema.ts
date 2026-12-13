import { Schema } from 'mongoose';

/** Per-shop home-delivery settings (used by the public Store checkout and the Online Orders page). */
export const DeliverySettingsSchema = new Schema(
  {
    enabled: { type: Boolean, default: true },          // accept online (COD) orders at all
    fee: { type: Number, default: 0, min: 0 },          // flat delivery charge per order (PKR)
    freeAbove: { type: Number, default: 0, min: 0 },    // order subtotal at/above which delivery is free (0 = never free)
    etaMinDays: { type: Number, default: 2, min: 0, max: 60 },
    etaMaxDays: { type: Number, default: 5, min: 0, max: 60 },
    cities: { type: [String], default: [] },            // cities delivered to (empty = all cities)
    note: { type: String, maxlength: 300, default: '' }, // shown to customers at checkout
  },
  { _id: false },
);

export const ShopSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 200 },
    ownerName: { type: String, maxlength: 100, default: '' },
    phone: { type: String, maxlength: 20, default: '' },
    address: { type: String, maxlength: 500, default: '' },
    city: { type: String, maxlength: 100, default: '' },
    email: { type: String, maxlength: 200, default: null },
    // "Shoes" or "Clothes"
    type: { type: String, maxlength: 50, default: 'Shoes' },
    isActive: { type: Boolean, default: true },
    // Public storefront. slug = stable URL name; the shop is invisible to the public until storefrontEnabled.
    slug: { type: String, maxlength: 80, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    storefrontEnabled: { type: Boolean, default: false },
    delivery: { type: DeliverySettingsSchema, default: () => ({}) },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }, shopScopeExempt: true } as any,
);
// Unique only among shops that have a slug.
ShopSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { slug: { $type: 'string' } } });
