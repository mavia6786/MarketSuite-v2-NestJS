import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { CounterService } from '../../database/counter.service';
import { StockService } from '../inventory/stock.service';
import { monthRange, localParts } from '../../common/utils/dates';
import { isId, money, round2, text } from '../../common/utils/validate';
import * as Money from '../../common/utils/money';
import { badRequest } from '../../common/http-error';

const live = (o: any) => o.status !== 'Cancelled';
const sum = <T>(arr: T[], f: (x: T) => number) => arr.reduce((s, x) => s + f(x), 0);
const SUPPLIER_EDITABLE = ['companyName', 'contactPerson', 'phone', 'email', 'address', 'city', 'productsSupplied', 'notes', 'isActive'];

function statsOf(orders: any[]) {
  const active = orders.filter(live);
  const received = active.filter((o) => o.status === 'Delivered');
  return {
    totalOrders: active.length,
    pendingDeliveries: active.filter((o) => o.status !== 'Delivered').length,
    totalPurchased: sum(active, (o) => o.totalAmount),
    totalPaid: sum(active, (o) => o.paidAmount),
    totalPending: sum(active, (o) => o.totalAmount - o.paidAmount),
    unitsReceived: sum(received, (o) => sum(o.items || [], (i: any) => i.quantity)),
    lastOrderDate: orders.length ? orders.map((o) => o.orderDate).sort((a, b) => b - a)[0] : null,
  };
}

/** Suppliers, purchase orders, partial payments and receiving stock (weighted-average cost). */
@Injectable()
export class SupplierService {
  constructor(
    @InjectModel(M.Supplier) private readonly suppliers: Model<any>,
    @InjectModel(M.SupplierOrder) private readonly orders: Model<any>,
    @InjectModel(M.ShoeProduct) private readonly shoeProducts: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly clothingProducts: Model<any>,
    private readonly counter: CounterService,
    private readonly stock: StockService,
  ) {}

  private productModelFor(shop: any) {
    return shop.type === 'Clothes' ? this.clothingProducts : this.shoeProducts;
  }

  async getAllWithStats(shopId: any) {
    const [suppliers, orders] = await Promise.all([this.suppliers.find({ shopId, isActive: true }).sort({ companyName: 1 }), this.orders.find({ shopId })]);
    return suppliers.map((s: any) => ({ ...s.toObject(), stats: statsOf(orders.filter((o: any) => String(o.supplierId) === String(s._id))) }));
  }

  getById(id: string, shopId: any) {
    return this.suppliers.findOne({ _id: id, shopId });
  }

  async getDetail(id: string, shopId: any) {
    const supplier = await this.getById(id, shopId);
    if (!supplier) return null;
    const orders = await this.orders.find({ supplierId: id, shopId }).sort({ orderDate: -1 });
    return { ...supplier.toObject(), orders, stats: statsOf(orders) };
  }

  create(data: any, shopId: any) {
    if (!data.companyName || !String(data.companyName).trim()) throw badRequest('Company name is required');
    return this.suppliers.create({
      companyName: data.companyName, contactPerson: data.contactPerson, phone: data.phone, email: data.email,
      address: data.address, city: data.city, productsSupplied: data.productsSupplied, notes: data.notes, shopId,
    });
  }

  update(id: string, data: any, shopId: any) {
    const set: any = {};
    SUPPLIER_EDITABLE.forEach((k) => {
      if (data[k] !== undefined) set[k] = data[k];
    });
    return this.suppliers.findOneAndUpdate({ _id: id, shopId }, set, { new: true });
  }

  remove(id: string, shopId: any) {
    return this.suppliers.findOneAndUpdate({ _id: id, shopId }, { isActive: false });
  }

  getOrders(shopId: any, status?: string, supplierId?: string) {
    const query: any = { shopId };
    if (status) query.status = status;
    if (supplierId) query.supplierId = supplierId;
    return this.orders.find(query).populate({ path: 'supplierId', match: { shopId } }).sort({ orderDate: -1 });
  }

  async createOrder(data: any, shopId: any) {
    const supplier = await this.suppliers.findOne({ _id: data.supplierId, shopId });
    if (!supplier) throw badRequest('Supplier not found');
    const items = (data.items || [])
      .filter((i: any) => i.productName && Number(i.quantity) > 0)
      .map((i: any) => {
        if (i.productId && !isId(i.productId)) throw badRequest(`Invalid product for "${i.productName}"`);
        if (!Number.isInteger(Number(i.quantity))) throw badRequest(`Quantity for "${i.productName}" must be a whole number`);
        return {
          productId: i.productId || null,
          productName: text(i.productName),
          color: text(i.color, 50),
          quantity: Number(i.quantity),
          unitCost: money(i.unitCost === undefined || i.unitCost === '' ? 0 : i.unitCost, `Unit cost for "${i.productName}"`),
        };
      });
    const totalAmount = round2(items.length ? Money.sum(items, (i: any) => Money.mul(i.unitCost, i.quantity)) : Number(data.totalAmount) || 0);
    if (!(totalAmount > 0)) throw badRequest('Order total must be greater than 0');
    const initialPaid = round2(Math.min(Math.max(Number(data.initialPayment) || 0, 0), totalAmount));
    const year = new Date().getFullYear();
    const seq = await this.counter.next(`po:${shopId}:${year}`);
    return this.orders.create({
      supplierId: supplier._id,
      shopId,
      orderNumber: `PO-${year}-${String(seq).padStart(4, '0')}`,
      itemsDescription: data.itemsDescription || items.map((i: any) => `${i.productName}${i.color ? ` (${i.color})` : ''} x${i.quantity}`).join(', '),
      items,
      totalAmount,
      paidAmount: initialPaid,
      payments: initialPaid > 0 ? [{ amount: initialPaid, date: new Date(), method: data.paymentMethod || 'Cash', note: 'Advance with order' }] : [],
      status: 'Pending',
      orderDate: data.orderDate ? new Date(data.orderDate) : new Date(),
      expectedDelivery: data.expectedDelivery ? new Date(data.expectedDelivery) : null,
      notes: data.notes || '',
    });
  }

  async updateOrder(id: string, data: any, shopId: any) {
    const order = await this.orders.findOne({ _id: id, shopId });
    if (!order) throw badRequest('Order not found');
    if (data.notes !== undefined) order.notes = data.notes;
    if (data.expectedDelivery !== undefined) order.expectedDelivery = data.expectedDelivery ? new Date(data.expectedDelivery) : null;
    if (data.status === 'Confirmed' && order.status === 'Pending') order.status = 'Confirmed';
    await order.save();
    return order;
  }

  async cancelOrder(id: string, shopId: any) {
    const order = await this.orders.findOne({ _id: id, shopId });
    if (!order) throw badRequest('Order not found');
    if (order.stockApplied) throw badRequest('Stock from this order is already in inventory and cannot be cancelled');
    order.status = 'Cancelled';
    await order.save();
    return order;
  }

  /** The overpay check lives INSIDE the update filter, so two simultaneous payments can never exceed the total. */
  async addPayment(id: string, shopId: any, { amount, date, method, note }: any) {
    const order = await this.orders.findOne({ _id: id, shopId });
    if (!order) throw badRequest('Order not found');
    if (order.status === 'Cancelled') throw badRequest('Cannot pay a cancelled order');
    const amt = money(amount, 'Payment amount', { allowZero: false });
    const pending = Money.sub(order.totalAmount, order.paidAmount);
    if (amt > pending + 0.005) throw badRequest(`Payment exceeds pending amount (Rs. ${pending})`);
    const updated = await this.orders.findOneAndUpdate(
      { _id: id, shopId, status: { $ne: 'Cancelled' }, paidAmount: { $lte: order.totalAmount - amt + 0.005 } },
      { $inc: { paidAmount: amt }, $push: { payments: { amount: amt, date: date ? new Date(date) : new Date(), method: text(method, 50) || 'Cash', note: text(note, 300) } } },
      { new: true },
    );
    if (!updated) throw badRequest('Payment exceeds pending amount or order changed - please refresh and retry');
    return updated;
  }

  async removePayment(id: string, paymentId: string, shopId: any) {
    const order = await this.orders.findOne({ _id: id, shopId });
    if (!order) throw badRequest('Order not found');
    const p = order.payments.id(paymentId);
    if (!p) throw badRequest('Payment not found');
    const updated = await this.orders.findOneAndUpdate(
      { _id: id, shopId, 'payments._id': paymentId },
      { $pull: { payments: { _id: paymentId } }, $inc: { paidAmount: -p.amount } },
      { new: true },
    );
    if (!updated) throw badRequest('Payment not found');
    return updated;
  }

  /**
   * Marks the order delivered and adds the quantities to inventory (into the line's colour when the product has colours).
   * Cost price is updated using a weighted average. The order is claimed atomically first, so receiving happens once.
   */
  async receiveOrder(id: string, shop: any) {
    const shopId = shop._id;
    const claimed = await this.orders.findOneAndUpdate(
      { _id: id, shopId, status: { $ne: 'Cancelled' }, stockApplied: { $ne: true } },
      { $set: { stockApplied: true } },
      { new: true },
    );
    if (!claimed) {
      const o = await this.orders.findOne({ _id: id, shopId });
      if (!o) throw badRequest('Order not found');
      if (o.status === 'Cancelled') throw badRequest('Order is cancelled');
      throw badRequest('Stock for this order was already received');
    }
    const Product = this.productModelFor(shop);
    const skipped: string[] = [];
    const applied: { productId: any; quantity: number; color: string }[] = [];
    try {
      for (const item of claimed.items) {
        if (!item.productId) {
          skipped.push(item.productName);
          continue;
        }
        const p = await Product.findOne({ _id: item.productId, shopId });
        if (!p) {
          skipped.push(item.productName);
          continue;
        }
        const oldQty = Math.max(0, p.stockQuantity);
        const oldCost = p.costPrice || 0;
        const newQty = oldQty + item.quantity;
        const set: any = {};
        if (item.unitCost > 0) set.costPrice = Math.round(((oldQty * oldCost + item.quantity * item.unitCost) / newQty) * 100) / 100;
        // $inc (not an absolute write) so a sale happening at the same moment is never overwritten
        const color = await this.stock.receive(Product, shopId, item.productId, item.quantity, item.color || '', set);
        applied.push({ productId: item.productId, quantity: item.quantity, color });
      }
      claimed.status = 'Delivered';
      claimed.actualDelivery = new Date();
      await claimed.save();
    } catch (err) {
      for (const a of applied) await this.stock.receive(Product, shopId, a.productId, -a.quantity, a.color);
      await this.orders.updateOne({ _id: id, shopId }, { $set: { stockApplied: false } });
      throw err;
    }
    return { order: claimed, skipped };
  }

  async getTotalPendingAmount(shopId: any) {
    const orders = await this.orders.find({ shopId, status: { $ne: 'Cancelled' } });
    return sum(orders, (o: any) => o.totalAmount - o.paidAmount);
  }

  async getOverview(shopId: any) {
    const orders = await this.orders.find({ shopId });
    const active = orders.filter(live);
    const { year, month } = localParts(new Date());
    const { start, end } = monthRange(year, month);
    const inMonth = active.filter((o: any) => o.orderDate >= start && o.orderDate < end);
    const paidThisMonth = sum(active, (o: any) => sum((o.payments || []).filter((p: any) => p.date >= start && p.date < end), (p: any) => p.amount));
    return {
      totalPurchased: sum(active, (o: any) => o.totalAmount),
      totalPaid: sum(active, (o: any) => o.paidAmount),
      totalPending: sum(active, (o: any) => o.totalAmount - o.paidAmount),
      openDeliveries: active.filter((o: any) => o.status !== 'Delivered').length,
      purchasedThisMonth: sum(inMonth, (o: any) => o.totalAmount),
      paidThisMonth,
    };
  }
}
