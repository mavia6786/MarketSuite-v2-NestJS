import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { monthRange, localParts, daysInMonth, toDay } from '../../common/utils/dates';
import { CLOTHES_STAFF, SHOE_STAFF, StaffService } from '../staff/staff.service';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const round = (n: number) => Math.round(n || 0);
// passes the index too (the forecast's weighted average relies on it)
const sum = <T>(arr: T[], f: (x: T, i: number) => number) => arr.reduce((s, x, i) => s + f(x, i), 0);
const ymKey = (y: number, m: number) => y * 12 + (m - 1);
const fromKey = (k: number) => ({ year: Math.floor(k / 12), month: (k % 12) + 1 });

export const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Utilities', 'Transport', 'Marketing', 'Maintenance', 'Packaging', 'Tax', 'Misc'];

interface Adapter {
  Sale: Model<any>;
  Product: Model<any>;
  total: (s: any) => number;
  staff: StaffService;
}

function saleCost(sale: any, costMap: Map<string, number>, flags: { missing: number }) {
  let cost = 0;
  for (const it of sale.items || []) {
    let unit = it.unitCost || 0;
    if (!unit && it.productId) unit = costMap.get(String(it.productId)) || 0; // older sales: use current product cost
    if (!unit) flags.missing += 1;
    cost += unit * (it.quantity || 0);
  }
  return cost;
}

function linearFit(ys: number[]) {
  const n = ys.length;
  const xs = ys.map((_, i) => i);
  const mx = sum(xs, (x) => x) / n;
  const my = sum(ys, (y) => y) / n;
  const den = sum(xs, (x) => (x - mx) ** 2) || 1;
  const slope = sum(xs, (x) => (x - mx) * (ys[x] - my)) / den;
  const intercept = my - slope * mx;
  const resid = ys.map((y, i) => y - (intercept + slope * i));
  const sd = Math.sqrt(sum(resid, (r) => r * r) / Math.max(1, n - 2));
  return { slope, intercept, sd };
}

/** Monthly profit & loss, month detail, forecast + reorder suggestions, and expenses. */
@Injectable()
export class FinanceService {
  constructor(
    @InjectModel(M.Expense) private readonly Expense: Model<any>,
    @InjectModel(M.SupplierOrder) private readonly SupplierOrder: Model<any>,
    @InjectModel(M.ShoeSale) private readonly ShoeSale: Model<any>,
    @InjectModel(M.ShoeProduct) private readonly ShoeProduct: Model<any>,
    @InjectModel(M.ClothingSale) private readonly ClothingSale: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly ClothingProduct: Model<any>,
    @Inject(SHOE_STAFF) private readonly shoeStaff: StaffService,
    @Inject(CLOTHES_STAFF) private readonly clothesStaff: StaffService,
  ) {}

  private adapterFor(shop: any): Adapter {
    return shop.type === 'Clothes'
      ? { Sale: this.ClothingSale, Product: this.ClothingProduct, total: (s) => s.totalAmount, staff: this.clothesStaff }
      : { Sale: this.ShoeSale, Product: this.ShoeProduct, total: (s) => s.total, staff: this.shoeStaff };
  }

  private async firstActivityKey(shop: any, A: Adapter) {
    const [s, e] = await Promise.all([
      A.Sale.findOne({ shopId: shop._id }).sort({ saleDate: 1 }).lean<any>(),
      this.Expense.findOne({ shopId: shop._id }).sort({ date: 1 }).lean<any>(),
    ]);
    const dates = [s?.saleDate, e?.date].filter(Boolean).map((d) => new Date(d).getTime());
    if (!dates.length) return null;
    const first = localParts(new Date(Math.min(...dates)));
    return ymKey(first.year, first.month);
  }

  async getMonthly(shop: any, year: number) {
    const A = this.adapterFor(shop);
    const shopId = shop._id;
    const yStart = monthRange(year, 1).start;
    const yEnd = monthRange(year, 12).end;
    const now = localParts(new Date());
    const nowKey = ymKey(now.year, now.month);
    const firstKey = await this.firstActivityKey(shop, A);

    const [sales, products, expenses, orders] = await Promise.all([
      A.Sale.find({ shopId, status: 'Completed', saleDate: { $gte: yStart, $lt: yEnd } }).lean<any[]>(),
      A.Product.find({ shopId }).lean<any[]>(),
      this.Expense.find({ shopId, date: { $gte: yStart, $lt: yEnd } }).lean<any[]>(),
      this.SupplierOrder.find({ shopId, status: { $ne: 'Cancelled' } }).lean<any[]>(),
    ]);
    const costMap = new Map(products.map((p) => [String(p._id), p.costPrice || 0]));

    const rows: any[] = [];
    for (let m = 1; m <= 12; m++) {
      const k = ymKey(year, m);
      const { start, end } = monthRange(year, m);
      const isFuture = k > nowKey;
      const tracked = firstKey !== null && k >= firstKey && !isFuture;

      const ms = sales.filter((s) => s.saleDate >= start && s.saleDate < end);
      const flags = { missing: 0 };
      const revenue = sum(ms, A.total);
      const cogs = sum(ms, (s) => saleCost(s, costMap, flags));
      const me = expenses.filter((e) => e.date >= start && e.date < end);
      const expenseTotal = sum(me, (e) => e.amount);
      const byCat: Record<string, number> = {};
      me.forEach((e) => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });

      const payroll = tracked ? await A.staff.payrollCost(shopId, m, year) : { salary: 0, bonus: 0, estimated: false };
      const salaries = payroll.salary + payroll.bonus;

      const grossProfit = revenue - cogs;
      const netProfit = grossProfit - salaries - expenseTotal;
      const hasData = tracked && (ms.length > 0 || expenseTotal > 0 || salaries > 0);

      rows.push({
        year, month: m, label: MONTH_LABELS[m - 1], isFuture, isCurrent: k === nowKey,
        orders: ms.length, revenue: round(revenue), cogs: round(cogs), grossProfit: round(grossProfit),
        grossMargin: revenue > 0 ? Math.round((grossProfit / revenue) * 1000) / 10 : 0,
        salaries: round(salaries), salaryEstimated: payroll.estimated,
        expenses: round(expenseTotal), expenseByCategory: byCat,
        netProfit: round(netProfit),
        status: !hasData ? 'No data' : netProfit >= 0 ? 'Profit' : 'Loss',
        supplierPurchases: round(sum(orders.filter((o) => o.orderDate >= start && o.orderDate < end), (o) => o.totalAmount)),
        supplierPaid: round(sum(orders, (o) => sum((o.payments || []).filter((p: any) => p.date >= start && p.date < end), (p: any) => p.amount))),
        itemsMissingCost: flags.missing,
      });
    }

    const real = rows.filter((r) => r.status !== 'No data');
    const totals = {
      revenue: sum(real, (r) => r.revenue), cogs: sum(real, (r) => r.cogs), grossProfit: sum(real, (r) => r.grossProfit),
      salaries: sum(real, (r) => r.salaries), expenses: sum(real, (r) => r.expenses), netProfit: sum(real, (r) => r.netProfit),
      orders: sum(real, (r) => r.orders),
      profitMonths: real.filter((r) => r.status === 'Profit').length,
      lossMonths: real.filter((r) => r.status === 'Loss').length,
      bestMonth: real.length ? real.reduce((a, b) => (b.netProfit > a.netProfit ? b : a)).label : null,
      worstMonth: real.length ? real.reduce((a, b) => (b.netProfit < a.netProfit ? b : a)).label : null,
      itemsMissingCost: sum(real, (r) => r.itemsMissingCost),
    };
    return { year, months: rows, totals };
  }

  async getMonthDetail(shop: any, year: number, month: number) {
    const A = this.adapterFor(shop);
    const shopId = shop._id;
    const { start, end } = monthRange(year, month);
    const [sales, products, expenses] = await Promise.all([
      A.Sale.find({ shopId, status: 'Completed', saleDate: { $gte: start, $lt: end } }).lean<any[]>(),
      A.Product.find({ shopId }).lean<any[]>(),
      this.Expense.find({ shopId, date: { $gte: start, $lt: end } }).sort({ date: -1 }).lean<any[]>(),
    ]);
    const costMap = new Map(products.map((p) => [String(p._id), p.costPrice || 0]));
    const byProduct = new Map<string, any>();
    const payMix: Record<string, number> = {};
    for (const s of sales) {
      payMix[s.paymentMethod] = (payMix[s.paymentMethod] || 0) + A.total(s);
      for (const it of s.items || []) {
        const unitCost = it.unitCost || costMap.get(String(it.productId)) || 0;
        const key = it.productName;
        const row = byProduct.get(key) || { name: key, units: 0, revenue: 0, profit: 0 };
        const lineRev = it.lineTotal != null && it.lineTotal > 0 ? it.lineTotal : it.unitPrice * it.quantity;
        row.units += it.quantity;
        row.revenue += lineRev;
        row.profit += lineRev - unitCost * it.quantity;
        byProduct.set(key, row);
      }
    }
    const top = [...byProduct.values()].sort((a, b) => b.profit - a.profit).slice(0, 8).map((r) => ({ ...r, revenue: round(r.revenue), profit: round(r.profit) }));
    return { top, payMix, expenses };
  }

  async getForecast(shop: any, horizon = 3) {
    const A = this.adapterFor(shop);
    const now = localParts(new Date());
    const nowKey = ymKey(now.year, now.month);
    const [cur, prev] = await Promise.all([this.getMonthly(shop, now.year), this.getMonthly(shop, now.year - 1)]);
    const all = [...prev.months, ...cur.months].filter((r) => ymKey(r.year, r.month) <= nowKey && r.status !== 'No data');
    const currentRow = all.find((r) => r.isCurrent) || null;
    const completed = all.filter((r) => !r.isCurrent).slice(-6);

    const out: any = {
      history: [...completed, ...(currentRow ? [currentRow] : [])],
      basedOnMonths: completed.length,
      confidence: completed.length >= 6 ? 'Good' : completed.length >= 3 ? 'Medium' : completed.length >= 2 ? 'Low' : 'Insufficient data',
      forecast: [],
      thisMonth: null,
      method: 'Weighted recent average + damped linear trend on revenue; margin and fixed costs from recent months.',
      reorder: [],
    };

    if (completed.length >= 2) {
      const rev = completed.map((r) => r.revenue);
      const fit = completed.length >= 3 ? linearFit(rev) : { slope: 0, sd: Math.abs(rev[1] - rev[0]) / 2 };
      const recent = rev.slice(-3);
      const weights = recent.map((_, i) => i + 1);
      const level = sum(recent, (v, i) => v * weights[i]) / sum(weights, (w) => w);
      const slope = (fit.slope || 0) * 0.5;
      const totalRev = sum(completed, (r) => r.revenue) || 1;
      const margin = sum(completed, (r) => r.grossProfit) / totalRev;
      const last3 = completed.slice(-3);
      const avgExpenses = sum(last3, (r) => r.expenses) / last3.length;
      const avgSalaries = sum(last3, (r) => r.salaries) / last3.length;
      const salaries = avgSalaries > 0 ? avgSalaries : await A.staff.monthlyFullSalary(shop._id);

      for (let i = 1; i <= horizon; i++) {
        const { year, month } = fromKey(nowKey + i);
        const revenue = Math.max(0, level + slope * i);
        const band = fit.sd || 0;
        const grossProfit = revenue * margin;
        const net = grossProfit - avgExpenses - salaries;
        out.forecast.push({
          year, month, label: `${MONTH_LABELS[month - 1]} ${year}`,
          revenue: round(revenue), revenueLow: round(Math.max(0, revenue - band)), revenueHigh: round(revenue + band),
          grossProfit: round(grossProfit), expenses: round(avgExpenses), salaries: round(salaries),
          netProfit: round(net), status: net >= 0 ? 'Profit' : 'Loss',
        });
      }

      if (currentRow) {
        const dim = daysInMonth(now.year, now.month);
        const soFar = currentRow.revenue;
        const projectedRevenue = (soFar / Math.max(1, now.day)) * dim;
        const m = currentRow.revenue > 0 ? currentRow.grossProfit / currentRow.revenue : margin;
        const exp = Math.max(currentRow.expenses, avgExpenses);
        const sal = Math.max(currentRow.salaries, salaries);
        const net = projectedRevenue * m - exp - sal;
        out.thisMonth = {
          label: `${MONTH_LABELS[now.month - 1]} ${now.year}`, daysElapsed: now.day, daysInMonth: dim,
          revenueSoFar: round(soFar), projectedRevenue: round(projectedRevenue),
          projectedNetProfit: round(net), status: net >= 0 ? 'Profit' : 'Loss',
        };
      }
    }

    const since = new Date(Date.now() - 30 * 86400000);
    const [recent, products] = await Promise.all([
      A.Sale.find({ shopId: shop._id, status: 'Completed', saleDate: { $gte: since } }).lean<any[]>(),
      A.Product.find({ shopId: shop._id, isActive: true }).lean<any[]>(),
    ]);
    const sold = new Map<string, number>();
    recent.forEach((s) => (s.items || []).forEach((it: any) => {
      if (it.productId) sold.set(String(it.productId), (sold.get(String(it.productId)) || 0) + it.quantity);
    }));
    out.reorder = products
      .map((p) => {
        const sold30 = sold.get(String(p._id)) || 0;
        const rate = sold30 / 30;
        const daysLeft = rate > 0 ? p.stockQuantity / rate : null;
        const suggestedQty = Math.max(0, Math.ceil(rate * 30) - p.stockQuantity);
        return { productId: p._id, name: p.name, stock: p.stockQuantity, sold30, daysLeft: daysLeft === null ? null : Math.round(daysLeft * 10) / 10,
          suggestedQty, estCost: round(suggestedQty * (p.costPrice || 0)) };
      })
      .filter((r) => r.sold30 > 0 && r.daysLeft !== null && r.daysLeft <= 21 && r.suggestedQty > 0)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 10);
    return out;
  }

  async listExpenses(shopId: any, year: number, month: number) {
    const { start, end } = monthRange(year, month);
    const items = await this.Expense.find({ shopId, date: { $gte: start, $lt: end } }).sort({ date: -1 });
    const byCategory: Record<string, number> = {};
    items.forEach((e: any) => { byCategory[e.category] = (byCategory[e.category] || 0) + e.amount; });
    return { items, total: sum(items, (e: any) => e.amount), byCategory };
  }

  async addExpense(shopId: any, body: any) {
    const { category, amount, date, note } = body || {};
    if (!(Number(amount) > 0)) throw new Error('Amount must be greater than 0');
    return this.Expense.create({ shopId, category: category || 'Misc', amount: Number(amount), date: toDay(date || new Date()), note: note || '' });
  }

  removeExpense(shopId: any, id: string) {
    return this.Expense.findOneAndDelete({ _id: id, shopId });
  }
}
