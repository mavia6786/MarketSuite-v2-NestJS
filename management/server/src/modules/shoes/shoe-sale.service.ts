import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { CounterService } from '../../database/counter.service';
import { StockService } from '../inventory/stock.service';
import { normalizeDiscount, normalizeSaleLines, text } from '../../common/utils/validate';
import * as Money from '../../common/utils/money';
import { badRequest } from '../../common/http-error';

/** Shoe POS: bills (sales), refunds and dashboard numbers. */
@Injectable()
export class ShoeSaleService {
  constructor(
    @InjectModel(M.ShoeSale) private readonly sales: Model<any>,
    @InjectModel(M.ShoeProduct) private readonly products: Model<any>,
    private readonly counter: CounterService,
    private readonly stock: StockService,
  ) {}

  async generateInvoiceNumber(shopId: any) {
    const year = new Date().getFullYear();
    const seq = await this.counter.next(`shoe-inv:${shopId}:${year}`);
    return `INV-${year}-${String(seq).padStart(4, '0')}`;
  }

  /**
   * Creates a bill. Each cart line says which colour was sold; for products with colour variants
   * that colour's stock is decremented (and the sale is refused if that colour is short).
   */
  async createSale(shopId: any, cashierId: any, body: any) {
    const { customerName, customerPhone, paymentMethod, discountAmount, cartItems, notes } = body || {};
    if (!cartItems || !cartItems.length) throw badRequest('Cart is empty.');
    const lines = normalizeSaleLines(cartItems);

    const ids = [...new Set(lines.map((l) => l.productId))];
    const found = await this.products.find({ _id: { $in: ids }, shopId });
    const products = new Map(found.map((p: any) => [String(p._id), p]));
    for (const l of lines) if (!products.has(l.productId)) throw badRequest(`Product not found: ${l.productName || l.productId}`);

    const subTotal = Money.sum(lines, (l) => Money.mul(l.unitPrice, l.quantity));
    const discount = normalizeDiscount(discountAmount || 0, subTotal);
    const total = Money.sub(subTotal, discount);

    // atomic, colour-aware stock deduction (rolls back if any line is short)
    const applied = await this.stock.deduct(this.products, shopId, lines);
    const colorOf = (l: any) => {
      const a = applied.find((x) => x.productId === l.productId && x.color && x.color.toLowerCase() === String(l.color || '').toLowerCase());
      if (a) return a.color;
      const only = applied.find((x) => x.productId === l.productId && x.color);
      return only && !l.color ? only.color : l.color;
    };

    try {
      const invoiceNumber = await this.generateInvoiceNumber(shopId);
      return await this.sales.create({
        invoiceNumber,
        shopId,
        cashierId: cashierId || null,
        customerName: customerName && String(customerName).trim() ? text(customerName) : 'Walk-in Customer',
        customerPhone: text(customerPhone, 20),
        paymentMethod: text(paymentMethod, 50) || 'Cash',
        subTotal,
        discountAmount: discount,
        taxAmount: 0,
        total,
        status: 'Completed',
        saleDate: new Date(),
        notes: text(notes, 1000),
        items: lines.map((l) => ({
          productId: l.productId,
          productName: products.get(l.productId).name,
          size: l.size,
          color: colorOf(l),
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          unitCost: products.get(l.productId).costPrice || 0,
        })),
      });
    } catch (err) {
      await this.stock.restore(this.products, shopId, applied);
      throw err;
    }
  }

  /** Refund: atomically claims the sale (Completed -> Refunded) so it can only succeed once, then restocks each colour. */
  async refundSale(saleId: string, shopId: any) {
    const sale = await this.sales.findOneAndUpdate({ _id: saleId, shopId, status: 'Completed' }, { $set: { status: 'Refunded' } }, { new: true });
    if (!sale) {
      const exists = await this.sales.exists({ _id: saleId, shopId });
      throw badRequest(exists ? 'Sale already refunded or not refundable' : 'Sale not found');
    }
    try {
      await this.stock.restore(this.products, shopId, sale.items.filter((i: any) => i.productId).map((i: any) => ({ productId: i.productId, quantity: i.quantity, color: i.color })));
    } catch (err) {
      await this.sales.updateOne({ _id: saleId, shopId }, { $set: { status: 'Completed' } });
      throw err;
    }
    return sale;
  }

  private range(from?: string, to?: string) {
    if (!from && !to) return undefined;
    const r: any = {};
    if (from) r.$gte = new Date(from);
    if (to) r.$lte = new Date(to);
    return r;
  }

  getAllSales(shopId: any, from?: string, to?: string) {
    const query: any = { shopId };
    const r = this.range(from, to);
    if (r) query.saleDate = r;
    return this.sales.find(query).populate('cashierId').sort({ saleDate: -1 });
  }

  getSaleById(id: string, shopId: any) {
    return this.sales.findOne({ _id: id, shopId }).populate('cashierId').populate({ path: 'items.productId', match: { shopId } });
  }

  async getTotalRevenue(shopId: any, from?: string, to?: string) {
    const query: any = { shopId, status: 'Completed' };
    const r = this.range(from, to);
    if (r) query.saleDate = r;
    const result = await this.sales.aggregate([{ $match: query }, { $group: { _id: null, total: { $sum: '$total' } } }]);
    return result[0]?.total || 0;
  }

  getTotalOrders(shopId: any, from?: string, to?: string) {
    const query: any = { shopId, status: 'Completed' };
    const r = this.range(from, to);
    if (r) query.saleDate = r;
    return this.sales.countDocuments(query);
  }

  async getAverageOrderValue(shopId: any) {
    const count = await this.sales.countDocuments({ shopId, status: 'Completed' });
    if (count === 0) return 0;
    const result = await this.sales.aggregate([{ $match: { shopId, status: 'Completed' } }, { $group: { _id: null, total: { $sum: '$total' } } }]);
    return (result[0]?.total || 0) / count;
  }

  async getLast7DaysSales(shopId: any) {
    const result = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - i);
      const nextDay = new Date(date);
      nextDay.setDate(nextDay.getDate() + 1);
      const agg = await this.sales.aggregate([
        { $match: { shopId, status: 'Completed', saleDate: { $gte: date, $lt: nextDay } } },
        { $group: { _id: null, total: { $sum: '$total' } } },
      ]);
      result.push({ date, revenue: agg[0]?.total || 0 });
    }
    return result;
  }

  async getTopProducts(shopId: any, count = 5) {
    const result = await this.sales.aggregate([
      { $match: { shopId, status: 'Completed' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: { productId: '$items.productId', productName: '$items.productName' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] } },
        },
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: count },
    ]);
    return result.map((r: any) => ({ productId: r._id.productId, productName: r._id.productName, totalQuantity: r.totalQuantity, totalRevenue: r.totalRevenue }));
  }

  async getDashboardStats(shopId: any, from?: string, to?: string) {
    const [revenue, orders, avgOrder, last7Days, topProducts] = await Promise.all([
      this.getTotalRevenue(shopId, from, to),
      this.getTotalOrders(shopId, from, to),
      this.getAverageOrderValue(shopId),
      this.getLast7DaysSales(shopId),
      this.getTopProducts(shopId, 5),
    ]);
    return { revenue, orders, avgOrder, last7Days, topProducts };
  }
}
