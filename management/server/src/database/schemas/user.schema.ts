import { Schema } from 'mongoose';

export const UserSchema = new Schema(
  {
    fullName: { type: String, required: true, maxlength: 100, trim: true },
    email: { type: String, required: true, maxlength: 200, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    // Owner | Manager | Cashier | StockManager | Accountant (see config/permissions.ts). Legacy values are treated as Cashier.
    role: { type: String, maxlength: 50, default: 'Cashier' },
    phone: { type: String, maxlength: 20, default: '' },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', default: null },
    isActive: { type: Boolean, default: true },
    // Every JWT carries tokenVersion; bumping it invalidates all issued tokens (logout, password change, disable, role change).
    tokenVersion: { type: Number, default: 0 },
    // Brute-force protection (stored in the DB so it works with several server instances).
    failedLogins: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  // Users are looked up by globally-unique email / id for authentication, so the shop-scope guard is exempt here;
  // every user-MANAGEMENT query filters by shopId explicitly.
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }, shopScopeExempt: true } as any,
);
UserSchema.index({ shopId: 1, role: 1 });
