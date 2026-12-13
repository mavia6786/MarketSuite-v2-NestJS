import { Model } from 'mongoose';
import { dayRange, daysInMonth, toDay } from '../../common/utils/dates';
import { badRequest } from '../../common/http-error';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Working days = all days of the month except Sundays. */
function workingDaysInMonth(month: number, year: number) {
  let count = 0;
  for (let d = 1; d <= daysInMonth(year, month); d++) if (new Date(year, month - 1, d).getDay() !== 0) count++;
  return count;
}

export interface StaffModels {
  Salesman: Model<any>;
  Attendance: Model<any>;
  SalaryRecord: Model<any>;
  Advance: Model<any>;
  /** name of the salesman foreign key on attendance / salary-record / advance documents */
  fk: string;
  idPrefix: string;
}

export const SHOE_STAFF = 'SHOE_STAFF_SERVICE';
export const CLOTHES_STAFF = 'CLOTHES_STAFF_SERVICE';

/**
 * One payroll engine for both verticals (shoes / clothes): staff CRUD, attendance, advances, bonus, salary report.
 * Two instances are created by factory providers in StaffModule (one per vertical, each with its own collections).
 */
export class StaffService {
  constructor(private readonly m: StaffModels) {}

  // ── CRUD ──
  getAll(shopId: any) {
    return this.m.Salesman.find({ shopId }).sort({ name: 1 });
  }
  getActive(shopId: any) {
    return this.m.Salesman.find({ shopId, isActive: true }).sort({ name: 1 });
  }
  getById(id: string, shopId: any) {
    return this.m.Salesman.findOne({ _id: id, shopId });
  }

  async create(data: any, shopId: any) {
    if (!data.name || !String(data.name).trim()) throw badRequest('Name is required');
    let employeeId = String(data.employeeId || '').trim();
    if (!employeeId) {
      const count = await this.m.Salesman.countDocuments({ shopId });
      employeeId = `${this.m.idPrefix}-${String(count + 1).padStart(3, '0')}`;
    }
    return this.m.Salesman.create({
      name: data.name, employeeId, phone: data.phone, email: data.email, salary: data.salary,
      joiningDate: data.joiningDate, address: data.address, notes: data.notes, isActive: data.isActive !== false, shopId,
    });
  }

  async update(id: string, data: any, shopId: any) {
    const e = await this.m.Salesman.findOne({ _id: id, shopId });
    if (!e) throw badRequest('Staff not found');
    ['name', 'employeeId', 'phone', 'email', 'salary', 'joiningDate', 'address', 'notes', 'isActive'].forEach((k) => {
      if (data[k] !== undefined) e[k] = data[k];
    });
    await e.save();
    return e;
  }

  async remove(id: string, shopId: any) {
    const removed = await this.m.Salesman.findOneAndDelete({ _id: id, shopId });
    if (removed) {
      await this.m.Attendance.deleteMany({ [this.m.fk]: id });
      await this.m.SalaryRecord.deleteMany({ [this.m.fk]: id });
      await this.m.Advance.deleteMany({ [this.m.fk]: id, shopId });
    }
  }

  // ── Attendance ──
  getAttendance(salesmanId: string, month: number, year: number) {
    const { start, end } = dayRange(year, month);
    return this.m.Attendance.find({ [this.m.fk]: salesmanId, date: { $gte: start, $lt: end } }).sort({ date: 1 });
  }

  getPresentDays(salesmanId: string, month: number, year: number) {
    const { start, end } = dayRange(year, month);
    return this.m.Attendance.countDocuments({ [this.m.fk]: salesmanId, date: { $gte: start, $lt: end }, isPresent: true });
  }

  markAttendance(salesmanId: string, date: any, isPresent: boolean, checkIn = '', checkOut = '', notes = '') {
    let hours = 0;
    if (checkIn && checkOut) {
      const [inH, inM] = checkIn.split(':').map(Number);
      const [outH, outM] = checkOut.split(':').map(Number);
      if (outH * 60 + outM > inH * 60 + inM) hours = (outH * 60 + outM - (inH * 60 + inM)) / 60;
    }
    const day = toDay(date);
    const set: any = { isPresent: !!isPresent };
    if (checkIn) set.checkIn = checkIn;
    if (checkOut) set.checkOut = checkOut;
    if (hours > 0) set.workingHours = hours;
    if (notes) set.notes = notes;
    return this.m.Attendance.findOneAndUpdate(
      { [this.m.fk]: salesmanId, date: day },
      { $set: set, $setOnInsert: { [this.m.fk]: salesmanId, date: day } },
      { upsert: true, new: true },
    );
  }

  // ── Advances ──
  getAdvances(salesmanId: string, month: number, year: number, shopId: any) {
    const { start, end } = dayRange(year, month);
    return this.m.Advance.find({ shopId, [this.m.fk]: salesmanId, date: { $gte: start, $lt: end } }).sort({ date: 1 });
  }

  async addAdvance(salesmanId: string, shopId: any, { amount, date, note = '' }: any) {
    const s = await this.m.Salesman.findOne({ _id: salesmanId, shopId });
    if (!s) throw badRequest('Staff not found');
    if (!(Number(amount) > 0)) throw badRequest('Advance amount must be greater than 0');
    return this.m.Advance.create({ shopId, [this.m.fk]: salesmanId, amount: Number(amount), date: toDay(date || new Date()), note });
  }

  async deleteAdvance(advanceId: string, shopId: any) {
    await this.m.Advance.findOneAndDelete({ _id: advanceId, shopId });
  }

  // ── Salary records ──
  private async getOrCreateRecord(salesmanId: string, month: number, year: number) {
    let rec = await this.m.SalaryRecord.findOne({ [this.m.fk]: salesmanId, month, year });
    if (!rec) rec = await this.m.SalaryRecord.create({ [this.m.fk]: salesmanId, month, year });
    return rec;
  }

  async markSalaryPaid(salesmanId: string, month: number, year: number, amountPaid: number, note = '') {
    const rec = await this.getOrCreateRecord(salesmanId, month, year);
    rec.isPaid = true;
    rec.amountPaid = amountPaid;
    rec.paymentNote = note;
    rec.paidAt = new Date();
    await rec.save();
    return rec;
  }

  async undoSalaryPaid(salesmanId: string, month: number, year: number) {
    const rec = await this.m.SalaryRecord.findOne({ [this.m.fk]: salesmanId, month, year });
    if (!rec) return;
    rec.isPaid = false;
    rec.amountPaid = 0;
    rec.paidAt = null;
    await rec.save();
  }

  async addBonus(salesmanId: string, month: number, year: number, bonus: number, note = '') {
    const rec = await this.getOrCreateRecord(salesmanId, month, year);
    rec.bonus = bonus;
    rec.bonusNote = note;
    await rec.save();
    return rec;
  }

  // ── Salary report ──
  // earned = perDay x presentDays; net payable = earned + bonus - advances taken that month (never below 0)
  async getSalaryReport(salesmanId: string, month: number, year: number, shopId: any) {
    const salesman = await this.m.Salesman.findOne({ _id: salesmanId, shopId });
    if (!salesman) throw badRequest('Staff not found');
    const workingDays = workingDaysInMonth(month, year);
    const [attendance, advances, record] = await Promise.all([
      this.getAttendance(salesmanId, month, year),
      this.getAdvances(salesmanId, month, year, shopId),
      this.m.SalaryRecord.findOne({ [this.m.fk]: salesmanId, month, year }),
    ]);
    const presentDays = attendance.filter((a: any) => a.isPresent).length;
    const perDay = workingDays > 0 ? salesman.salary / workingDays : 0;
    const earned = round2(perDay * presentDays);
    const deductions = round2(salesman.salary - earned);
    const bonus = record?.bonus || 0;
    const advanceTotal = advances.reduce((s: number, a: any) => s + a.amount, 0);
    const gross = earned + bonus;
    const advanceDeducted = Math.min(advanceTotal, gross);
    const netPayable = round2(gross - advanceDeducted);
    const amountPaid = record?.amountPaid || 0;
    return {
      salesman, month, year, workingDays, presentDays, absentDays: workingDays - presentDays,
      monthlySalary: salesman.salary, perDaySalary: round2(perDay), earnedSalary: earned, deductions,
      bonus, bonusNote: record?.bonusNote || '',
      advanceTotal, advanceDeducted, advanceCarryOver: advanceTotal - advanceDeducted, advances,
      netPayable, isPaid: record?.isPaid || false, amountPaid,
      remaining: round2(netPayable - amountPaid), paymentNote: record?.paymentNote || '',
      totalWorkingHours: attendance.reduce((s: number, a: any) => s + (a.workingHours || 0), 0),
      attendance,
    };
  }

  async getAllSalaryReports(shopId: any, month: number, year: number) {
    const all = await this.getActive(shopId);
    return Promise.all(all.map((s: any) => this.getSalaryReport(s._id, month, year, shopId)));
  }

  /** Salary cost of a month for profit/loss (accrual based; untracked staff assume full salary and are flagged). */
  async payrollCost(shopId: any, month: number, year: number) {
    const { start, end } = dayRange(year, month);
    const staff = await this.m.Salesman.find({ shopId });
    if (!staff.length) return { salary: 0, bonus: 0, estimated: false };
    const ids = staff.map((s: any) => s._id);
    const fk = this.m.fk;
    const [att, recs] = await Promise.all([
      this.m.Attendance.find({ [fk]: { $in: ids }, date: { $gte: start, $lt: end } }),
      this.m.SalaryRecord.find({ [fk]: { $in: ids }, month, year }),
    ]);
    const presentBy: Record<string, number> = {};
    const markedBy: Record<string, boolean> = {};
    att.forEach((a: any) => {
      const k = String(a[fk]);
      markedBy[k] = true;
      if (a.isPresent) presentBy[k] = (presentBy[k] || 0) + 1;
    });
    const bonusBy: Record<string, number> = {};
    recs.forEach((r: any) => {
      bonusBy[String(r[fk])] = r.bonus || 0;
    });
    const wd = workingDaysInMonth(month, year);
    let salary = 0, bonus = 0, estimated = false;
    for (const s of staff) {
      const k = String(s._id);
      if (s.joiningDate && new Date(s.joiningDate) >= end) continue;
      if (markedBy[k]) {
        salary += wd > 0 ? (s.salary / wd) * (presentBy[k] || 0) : 0;
        bonus += bonusBy[k] || 0;
      } else if (s.isActive) {
        salary += s.salary;
        bonus += bonusBy[k] || 0;
        estimated = true;
      }
    }
    return { salary: round2(salary), bonus: round2(bonus), estimated };
  }

  async monthlyFullSalary(shopId: any) {
    const staff = await this.m.Salesman.find({ shopId, isActive: true });
    return staff.reduce((s: number, x: any) => s + (x.salary || 0), 0);
  }
}
