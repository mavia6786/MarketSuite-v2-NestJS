import { Schema } from 'mongoose';

// ---- Shoes ----
const ShoeSaleItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'ShoeProduct', default: null },
    productName: { type: String, maxlength: 200, default: '' },
    size: { type: String, maxlength: 20, default: '' },
    color: { type: String, maxlength: 50, default: '' },   // which colour was sold (variant stock is decremented)
    quantity: { type: Number, default: 0 },
    unitPrice: { type: Number, default: 0 },
    unitCost: { type: Number, default: 0 },                // cost snapshot at time of sale
  },
  { _id: true },
);
ShoeSaleItemSchema.virtual('lineTotal').get(function (this: any) {
  return this.unitPrice * this.quantity;
});
ShoeSaleItemSchema.set('toJSON', { virtuals: true });
ShoeSaleItemSchema.set('toObject', { virtuals: true });

export const ShoeSaleSchema = new Schema({
  invoiceNumber: { type: String, maxlength: 50, default: '' },
  saleDate: { type: Date, default: Date.now },
  subTotal: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  paymentMethod: { type: String, maxlength: 50, default: 'Cash' },   // Cash, Card, Digital, COD
  customerName: { type: String, maxlength: 200, default: 'Walk-in Customer' },
  customerPhone: { type: String, maxlength: 20, default: '' },
  status: { type: String, maxlength: 50, default: 'Completed' },      // Completed, Refunded, Pending
  notes: { type: String, default: '' },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
  cashierId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  items: [ShoeSaleItemSchema],
});

// ---- Clothes ----
const ClothingSaleItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'ClothingProduct', default: null },
    productName: { type: String, required: true, maxlength: 200 },
    size: { type: String, maxlength: 20, default: null },
    color: { type: String, maxlength: 50, default: null },
    sku: { type: String, maxlength: 50, default: null },
    quantity: { type: Number, default: 0 },
    unitPrice: { type: Number, default: 0 },
    unitCost: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, default: 0 },
  },
  { _id: true },
);

export const ClothingSaleSchema = new Schema(
  {
    invoiceNumber: { type: String, maxlength: 50, default: '' },
    customerName: { type: String, maxlength: 200, default: null },
    customerPhone: { type: String, maxlength: 20, default: null },
    customerEmail: { type: String, maxlength: 200, default: null },
    paymentMethod: { type: String, maxlength: 50, default: 'Cash' },
    status: { type: String, maxlength: 50, default: 'Completed' },
    salesmanName: { type: String, maxlength: 100, default: null },
    subTotal: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 },
    totalItemCount: { type: Number, default: 0 },
    notes: { type: String, default: null },
    items: [ClothingSaleItemSchema],
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
    saleDate: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false } },
);
