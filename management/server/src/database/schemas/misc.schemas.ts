import { Schema } from 'mongoose';

/** Atomic sequence counters (invoice / PO / order numbers). */
export const CounterSchema = new Schema({ key: { type: String, unique: true }, seq: { type: Number, default: 0 } });

/** Append-only record of who did what. Never updated or deleted by the application. */
export const AuditLogSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    userEmail: { type: String, default: '' },
    role: { type: String, default: '' },
    action: { type: String, required: true, maxlength: 80 },
    entityType: { type: String, default: '' },
    entityId: { type: String, default: '' },
    method: { type: String, default: '' },
    path: { type: String, default: '' },
    status: { type: Number, default: null },
    ip: { type: String, default: '' },
    meta: { type: Schema.Types.Mixed, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);
AuditLogSchema.index({ shopId: 1, createdAt: -1 });
AuditLogSchema.index({ shopId: 1, action: 1, createdAt: -1 });

/** Shop running costs (rent, electricity, ...). */
export const ExpenseSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    category: { type: String, maxlength: 60, default: 'Misc' },
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, required: true },
    note: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true },
);
ExpenseSchema.index({ shopId: 1, date: 1 });

export const SupplierSchema = new Schema(
  {
    companyName: { type: String, required: true, maxlength: 200 },
    contactPerson: { type: String, maxlength: 100, default: '' },
    phone: { type: String, maxlength: 20, default: '' },
    email: { type: String, maxlength: 200, default: '' },
    address: { type: String, maxlength: 500, default: '' },
    city: { type: String, maxlength: 100, default: '' },
    productsSupplied: { type: String, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true },
    notes: { type: String, maxlength: 500, default: '' },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false } },
);

const SupplierOrderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, default: null },
    productName: { type: String, required: true, maxlength: 200 },
    color: { type: String, maxlength: 50, default: '' },   // colour variant that receives the stock (optional)
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, default: 0, min: 0 },
  },
  { _id: true },
);
const SupplierPaymentSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    method: { type: String, maxlength: 50, default: 'Cash' },
    note: { type: String, maxlength: 300, default: '' },
  },
  { _id: true },
);
export const SupplierOrderSchema = new Schema({
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
  orderNumber: { type: String, maxlength: 100, default: '' },
  itemsDescription: { type: String, maxlength: 1000, default: '' },
  items: { type: [SupplierOrderItemSchema], default: [] },
  payments: { type: [SupplierPaymentSchema], default: [] },
  totalAmount: { type: Number, default: 0, min: 0 },
  paidAmount: { type: Number, default: 0, min: 0 },
  status: { type: String, maxlength: 50, default: 'Pending' },   // Pending, Confirmed, Delivered, Cancelled
  stockApplied: { type: Boolean, default: false },               // guards against receiving twice
  orderDate: { type: Date, default: Date.now },
  expectedDelivery: { type: Date, default: null },
  actualDelivery: { type: Date, default: null },
  notes: { type: String, maxlength: 500, default: '' },
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
});
SupplierOrderSchema.index({ shopId: 1, orderDate: -1 });
SupplierOrderSchema.index({ shopId: 1, supplierId: 1 });
SupplierOrderSchema.virtual('pendingAmount').get(function (this: any) {
  return this.totalAmount - this.paidAmount;
});
SupplierOrderSchema.set('toJSON', { virtuals: true });
SupplierOrderSchema.set('toObject', { virtuals: true });

const NotificationItemSchema = new Schema(
  {
    dedupeKey: { type: String, required: true, maxlength: 256 },
    productId: { type: String, maxlength: 100, default: null },
    type: { type: String, maxlength: 80, default: '' },
    severity: { type: String, maxlength: 30, default: '' },
    message: { type: String, maxlength: 1000, default: '' },
  },
  { _id: false },
);
export const AutomationNotificationSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    recipient: { type: String, required: true, lowercase: true, trim: true, maxlength: 200 },
    channel: { type: String, enum: ['email'], default: 'email' },
    type: { type: String, maxlength: 80, default: 'inventory_alert' },
    subject: { type: String, maxlength: 300, default: '' },
    idempotencyKey: { type: String, maxlength: 200, default: undefined },
    status: { type: String, enum: ['pending', 'sent', 'failed', 'expired', 'noop'], default: 'pending', index: true },
    items: { type: [NotificationItemSchema], default: [] },
    dedupeKeys: { type: [String], default: [] },
    cachedResponse: { type: Schema.Types.Mixed, default: null },
    providerMessageId: { type: String, maxlength: 200, default: null },
    errorMessage: { type: String, maxlength: 1000, default: null },
    sentAt: { type: Date, default: null },
  },
  { collection: 'automationNotifications', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
AutomationNotificationSchema.index({ shopId: 1, dedupeKeys: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['pending', 'sent'] } } });
AutomationNotificationSchema.index({ shopId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

export const AutomationRunSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    workflowName: { type: String, required: true, maxlength: 150, trim: true },
    executionId: { type: String, maxlength: 150, default: null },
    status: { type: String, enum: ['success', 'partial', 'failed', 'skipped'], required: true },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: Date.now },
    summary: { type: Schema.Types.Mixed, default: {} },
    errorMessage: { type: String, maxlength: 1000, default: null },
  },
  { collection: 'automationRuns', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
AutomationRunSchema.index({ shopId: 1, createdAt: -1 });
