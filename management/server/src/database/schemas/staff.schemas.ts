import { Schema } from 'mongoose';

// ---- Shoes staff ----
export const ShoeSalesmanSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
  name: { type: String, default: '' },
  employeeId: { type: String, default: '' },
  phone: { type: String, default: '' },
  email: { type: String, default: '' },
  salary: { type: Number, default: 0 },
  joiningDate: { type: Date, default: Date.now },
  address: { type: String, default: '' },
  notes: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
});

export const ShoeSalesmanAttendanceSchema = new Schema({
  salesmanId: { type: Schema.Types.ObjectId, ref: 'ShoeSalesman', required: true },
  date: { type: Date, required: true },
  isPresent: { type: Boolean, default: false },
  checkIn: { type: String, maxlength: 10, default: '' },
  checkOut: { type: String, maxlength: 10, default: '' },
  workingHours: { type: Number, default: 0 },
  notes: { type: String, maxlength: 200, default: '' },
});
ShoeSalesmanAttendanceSchema.index({ salesmanId: 1, date: 1 }, { unique: true });

export const ShoeAdvanceSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    salesmanId: { type: Schema.Types.ObjectId, ref: 'ShoeSalesman', required: true },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    note: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true },
);
ShoeAdvanceSchema.index({ salesmanId: 1, date: 1 });

export const ShoeSalaryRecordSchema = new Schema(
  {
    salesmanId: { type: Schema.Types.ObjectId, ref: 'ShoeSalesman', required: true },
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    isPaid: { type: Boolean, default: false },
    amountPaid: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    bonusNote: { type: String, maxlength: 500, default: '' },
    paymentNote: { type: String, maxlength: 500, default: '' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true },
);
ShoeSalaryRecordSchema.index({ salesmanId: 1, month: 1, year: 1 }, { unique: true });

// ---- Clothes staff ----
export const ClothingSalesmanSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    employeeId: { type: String, maxlength: 20, default: '' },
    phone: { type: String, maxlength: 20, default: '' },
    email: { type: String, maxlength: 200, default: '' },
    salary: { type: Number, default: 0 },
    joiningDate: { type: Date, default: Date.now },
    address: { type: String, maxlength: 500, default: '' },
    notes: { type: String, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true },
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false } },
);

export const ClothingSalesmanAttendanceSchema = new Schema({
  clothingSalesmanId: { type: Schema.Types.ObjectId, ref: 'ClothingSalesman', required: true },
  date: { type: Date, required: true },
  isPresent: { type: Boolean, default: false },
  checkIn: { type: String, maxlength: 10, default: '' },
  checkOut: { type: String, maxlength: 10, default: '' },
  workingHours: { type: Number, default: 0 },
  notes: { type: String, maxlength: 200, default: '' },
});
ClothingSalesmanAttendanceSchema.virtual('statusLabel').get(function (this: any) {
  return this.isPresent ? 'Present' : 'Absent';
});
ClothingSalesmanAttendanceSchema.virtual('workingHoursLabel').get(function (this: any) {
  return this.workingHours > 0 ? `${this.workingHours.toFixed(1)} hrs` : '—';
});
ClothingSalesmanAttendanceSchema.set('toJSON', { virtuals: true });
ClothingSalesmanAttendanceSchema.set('toObject', { virtuals: true });

export const ClothingAdvanceSchema = new Schema(
  {
    shopId: { type: Schema.Types.ObjectId, ref: 'Shop', required: true },
    clothingSalesmanId: { type: Schema.Types.ObjectId, ref: 'ClothingSalesman', required: true },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    note: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true },
);
ClothingAdvanceSchema.index({ clothingSalesmanId: 1, date: 1 });

export const ClothingSalaryRecordSchema = new Schema(
  {
    clothingSalesmanId: { type: Schema.Types.ObjectId, ref: 'ClothingSalesman', required: true },
    month: { type: Number, required: true },
    year: { type: Number, required: true },
    isPaid: { type: Boolean, default: false },
    amountPaid: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    bonusNote: { type: String, maxlength: 500, default: '' },
    paymentNote: { type: String, maxlength: 500, default: '' },
    paidAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
);
ClothingSalaryRecordSchema.index({ clothingSalesmanId: 1, month: 1, year: 1 }, { unique: true });
