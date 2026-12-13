import { Schema } from 'mongoose';

/**
 * Delivery workflow of an online (Cash on Delivery) order:
 *   Pending -> Confirmed -> Shipped -> OutForDelivery -> Delivered
 *   Pending/Confirmed -> Cancelled         (stock restored)
 *   Shipped/OutForDelivery -> Returned     (delivery failed / customer refused; stock restored)
 */
export const ORDER_STATUSES = ['Pending', 'Confirmed', 'Shipped', 'OutForDelivery', 'Delivered', 'Cancelled', 'Returned'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const OrderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, maxlength: 200 },
    brand: { type: String, maxlength: 100, default: '' },
    category: { type: String, maxlength: 100, default: '' },
    price: { type: Number, required: true, min: 0 },
    originalPrice: { type: Number, default: null },
    unitCost: { type: Number, default: 0 },
    quantity: { type: Number, required: true, min: 1, max: 50 },
    size: { type: String, maxlength: 50, default: '' },
    color: { type: String, maxlength: 50, default: '' },
    variantStock: { type: Boolean, default: false },     // true when the stock was taken from the colour variant
    imageUrl: { type: String, maxlength: 2000, default: '' },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const StatusHistorySchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: String, default: 'System' },
    note: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const DeliveryInfoSchema = new Schema(
  {
    riderName: { type: String, maxlength: 100, default: '' },
    riderPhone: { type: String, maxlength: 30, default: '' },
    courier: { type: String, maxlength: 100, default: '' },          // e.g. "Own rider", "TCS", "Leopards"
    trackingNumber: { type: String, maxlength: 100, default: '' },
    expectedDeliveryDate: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    outForDeliveryAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    codCollected: { type: Boolean, default: false },
    codAmount: { type: Number, default: 0 },
    attempts: { type: Number, default: 0 },
    failedReason: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

export const OnlineOrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    shopName: { type: String, required: true },
    shopSlug: { type: String, required: true, index: true },
    shopType: { type: String, enum: ['Shoes', 'Clothes'], required: true },
    customer: {
      name: { type: String, required: true, maxlength: 100, trim: true },
      phone: { type: String, required: true, maxlength: 30, trim: true, index: true },
      address: { type: String, required: true, maxlength: 300, trim: true },
      city: { type: String, maxlength: 100, trim: true, default: '' },
      notes: { type: String, maxlength: 500, trim: true, default: '' },
    },
    items: {
      type: [OrderItemSchema],
      validate: [(val: unknown[]) => val && val.length > 0 && val.length <= 50, 'Order must contain 1 to 50 items'],
    },
    subtotal: { type: Number, required: true, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['COD'], default: 'COD' },
    status: { type: String, enum: ORDER_STATUSES, default: 'Pending', index: true },
    statusHistory: [StatusHistorySchema],
    delivery: { type: DeliveryInfoSchema, default: () => ({}) },
    cancelReason: { type: String, maxlength: 500, default: '' },
    cancelledBy: { type: String, maxlength: 20, default: '' },        // 'Customer' | 'Shop'
    saleId: { type: Schema.Types.ObjectId, default: null },
    invoiceNumber: { type: String, default: null },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
OnlineOrderSchema.index({ shopId: 1, createdAt: -1 });
OnlineOrderSchema.index({ orderNumber: 1, 'customer.phone': 1 });
