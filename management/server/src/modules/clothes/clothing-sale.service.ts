import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { CounterService } from '../../database/counter.service';
import { StockService } from '../inventory/stock.service';
import { money, normalizeDiscount, normalizeSaleLines, text } from '../../common/utils/validate';
import * as Money from '../../common/utils/money';
import { badRequest } from '../../common/http-error';

/** Clothing POS: bills, refunds and stats. Totals are computed on the server (client totals are ignored). */
@Injectable()
export class ClothingSaleService {
  constructor(
    @InjectModel(M.ClothingSale) private readonly sales: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly products: Model<any>,
    private readonly counter: CounterService,
    private readonly stock: StockService,
  ) {}

  getAllSales(shopId: any) {
    return this.sales.find({ shopId }).sort({ saleDate: -1 });
  }

  getSalesByDateRange(from: string, to: string, shopId: any) {
    return this.sales.find({ shopId, saleDate: { $gte: new Date(from), $lte: new Date(to) } }).sort({ saleDate: -1 });
  }

  getSaleById(id: string, shopId: any) {
    return this.sales.findOne({ _id: id, shopId });
  }

  getSaleByInvoice(invoiceNumber: string, shopId: any) {
    return this.sales.findOne({ invoiceNumber, shopId });
  }

  async getTotalRevenue(from: string, to: string, shopId: any) {
    const result = await this.sales.aggregate([
      { $match: { shopId, saleDate: { $gte: new Date(from), $lte: new Date(to) }, status: 'Completed' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]);
    return result[0]?.total || 0;
  }

  getTotalTransactions(from: string, to: string, shopId: any) {
    return this.sales.countDocuments({ shopId, saleDate: { $gte: new Date(from), $lte: new Date(to) }, status: 'Completed' });
  }

  async getTopSellingProducts(from: string, to: string, limit: number, shopId: any) {
    const result = await this.sales.aggregate([
      { $match: { shopId, saleDate: { $gte: new Date(from), $lte: new Date(to) }, status: 'Completed' } },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', productName: { $first: '$items.productName' }, totalSold: { $sum: '$items.quantity' }, totalRevenue: { $sum: '$items.lineTotal' } } },
      { $sort: { totalSold: -1 } },
      { $limit: limit },
    ]);
    const productIds = result.map((r: any) => r._id).filter(Boolean);
    const products = await this.products.find({ _id: { $in: productIds }, shopId });
    const productMap = new Map(products.map((p: any) => [String(p._id), p]));
    return result.map((r: any) => ({ product: productMap.get(String(r._id)) || null, productName: r.productName, totalSold: r.totalSold, totalRevenue: r.totalRevenue }));
  }

  async getStats(from: string, to: string, limit: number, shopId: any) {
    const [revenue, transactions, topProducts] = await Promise.all([
      this.getTotalRevenue(from, to, shopId),
      this.getTotalTransactions(from, to, shopId),
      this.getTopSellingProducts(from, to, limit, shopId),
    ]);
    return { revenue, transactions, topProducts };
  }

  /** Creates a bill; for products with colour variants the sold colour's stock is decremented. */
  async processSale(saleData: any, shopId: any) {
    const lines = normalizeSaleLines(saleData.items);
    const ids = [...new Set(lines.map((l) => l.productId))];
    const found = await this.products.find({ _id: { $in: ids }, shopId });
    const products = new Map(found.map((p: any) => [String(p._id), p]));
    for (const l of lines) if (!products.has(l.productId)) throw badRequest(`Product not found: ${l.productName || l.productId}`);

    const items = lines.map((l) => ({ ...l, lineTotal: Money.mul(l.unitPrice, l.quantity) }));
    const subTotal = Money.sum(items, (i) => i.lineTotal);
    const discountAmount = normalizeDiscount(saleData.discountAmount, subTotal);
    const taxAmount = money(saleData.taxAmount === undefined || saleData.taxAmount === '' || saleData.taxAmount === null ? 0 : saleData.taxAmount, 'Tax');
    const totalAmount = Money.add(Money.sub(subTotal, discountAmount), taxAmount);
    const amountPaid = money(saleData.amountPaid === undefined || saleData.amountPaid === '' || saleData.amountPaid === null ? totalAmount : saleData.amountPaid, 'Amount paid');

    // For colour-variant products the line colour decides which stock goes down. A single-colour product keeps its colour text.
    const stockLines = lines.map((l) => {
      const p = products.get(l.productId);
      return { ...l, color: p.variants?.length ? l.color : '' };
    });
    const applied = await this.stock.deduct(this.products, shopId, stockLines);
    const variantColor = (l: any) => {
      const p = products.get(l.productId);
      if (!p.variants?.length) return l.color || p.color || null;
      const a = applied.find((x) => x.productId === l.productId && x.color.toLowerCase() === String(l.color || '').toLowerCase())
        || applied.find((x) => x.productId === l.productId);
      return a ? a.color : l.color || null;
    };

    try {
      const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const seq = await this.counter.next(`cloth-inv:${shopId}:${day}`);
      const invoiceNumber = `CL-${day}-${String(seq).padStart(4, '0')}`;
      return await this.sales.create({
        invoiceNumber,
        customerName: text(saleData.customerName) || 'Walk-in Customer',
        customerPhone: text(saleData.customerPhone, 20) || null,
        customerEmail: text(saleData.customerEmail) || null,
        paymentMethod: text(saleData.paymentMethod, 50) || 'Cash',
        salesmanName: text(saleData.salesmanName, 100) || null,
        notes: text(saleData.notes, 1000) || null,
        subTotal,
        discountAmount,
        taxAmount,
        totalAmount,
        amountPaid,
        totalItemCount: items.reduce((n, i) => n + i.quantity, 0),
        items: items.map((i) => ({
          productId: i.productId,
          productName: products.get(i.productId).name,
          size: i.size || products.get(i.productId).size || null,
          color: variantColor(i),
          sku: i.sku || products.get(i.productId).sku || null,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          unitCost: products.get(i.productId).costPrice || 0,
          discountAmount: 0,
          lineTotal: i.lineTotal,
        })),
        shopId,
        saleDate: new Date(),
        status: 'Completed',
      });
    } catch (err) {
      await this.stock.restore(this.products, shopId, applied);
      throw err;
    }
  }

  /** Atomically claims the sale (Completed -> Refunded) so duplicate refunds can only succeed once. */
  async refundSale(saleId: string, shopId: any) {
    const sale = await this.sales.findOneAndUpdate({ _id: saleId, shopId, status: 'Completed' }, { $set: { status: 'Refunded', updatedAt: new Date() } }, { new: true });
    if (!sale) {
      const exists = await this.sales.exists({ _id: saleId, shopId });
      throw badRequest(exists ? 'Sale already refunded or not refundable' : 'Sale not found');
    }
    try {
      await this.stock.restore(this.products, shopId, sale.items.filter((i: any) => i.productId).map((i: any) => ({ productId: i.productId, quantity: i.quantity, color: i.color || '' })));
    } catch (err) {
      await this.sales.updateOne({ _id: saleId, shopId }, { $set: { status: 'Completed' } });
      throw err;
    }
    return sale;
  }
}
