import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { CounterService } from '../../database/counter.service';
import { StockService, StockLine } from '../inventory/stock.service';
import { findVariant, safeImage } from '../inventory/variants';
import * as money from '../../common/utils/money';
import { isValidSlug } from '../../common/utils/slug';
import { escapeRegex, isId } from '../../common/utils/validate';
import { AppError, badRequest } from '../../common/http-error';
import { ORDER_STATUSES } from '../../database/schemas/online-order.schema';
import { addDays, assertTransition, citiesServed, deliveryOf, parseDeliveryPatch, shippingFeeFor } from './delivery';

const normalizePhone = (p: unknown) => String(p || '').replace(/[\s\-()]/g, '').trim();
const orderError = (message: string, code = 'VALIDATION', status = 400) => new AppError(status, message, code);

function effectivePrice(type: string, p: any) {
  if (type === 'Clothes') {
    const discounted = p.discountedPrice && p.discountedPrice > 0 && p.discountedPrice < p.sellingPrice;
    return { price: discounted ? p.discountedPrice : p.sellingPrice, originalPrice: discounted ? p.sellingPrice : null };
  }
  return { price: p.price, originalPrice: p.originalPrice && p.originalPrice > p.price ? p.originalPrice : null };
}

const STATUS_NOTES: Record<string, string> = {
  Confirmed: 'Order confirmed by the shop',
  Shipped: 'Order packed and handed over for delivery',
  OutForDelivery: 'Rider is on the way',
  Delivered: 'Delivered and cash collected',
  Cancelled: 'Cancelled by the shop',
  Returned: 'Delivery failed, parcel returned to the shop',
};

/**
 * Online (Cash on Delivery) orders: guest checkout, customer tracking / cancel,
 * and the shop's delivery workflow (confirm -> dispatch with rider/courier -> out for delivery -> delivered / returned).
 */
@Injectable()
export class OnlineOrdersService {
  private readonly logger = new Logger('OnlineOrders');

  constructor(
    @InjectModel(M.Shop) private readonly Shop: Model<any>,
    @InjectModel(M.ShoeProduct) private readonly ShoeProduct: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly ClothingProduct: Model<any>,
    @InjectModel(M.ShoeSale) private readonly ShoeSale: Model<any>,
    @InjectModel(M.ClothingSale) private readonly ClothingSale: Model<any>,
    @InjectModel(M.OnlineOrder) private readonly OnlineOrder: Model<any>,
    private readonly counter: CounterService,
    private readonly stock: StockService,
  ) {}

  private modelFor(type: string) {
    return type === 'Clothes' ? this.ClothingProduct : this.ShoeProduct;
  }

  // ───────────────────────────── public checkout ─────────────────────────────
  /** Re-prices everything from the database (client prices are ignored) and takes stock atomically, colour by colour. */
  async createOnlineOrder(slug: string, payload: any) {
    if (!slug || !isValidSlug(slug)) throw orderError('Invalid shop identifier.', 'SHOP_NOT_FOUND', 404);
    const shop = await this.Shop.findOne({ slug, storefrontEnabled: true, isActive: { $ne: false } }).lean<any>();
    if (!shop) throw orderError('Shop not found or not accepting online orders.', 'SHOP_NOT_FOUND', 404);
    const delivery = deliveryOf(shop);
    if (!delivery.enabled) throw orderError('This shop is not taking home-delivery orders right now.', 'DELIVERY_DISABLED');

    const c = payload?.customer || {};
    const name = String(c.name || '').trim();
    const phone = String(c.phone || '').trim();
    const address = String(c.address || '').trim();
    const city = String(c.city || shop.city || '').trim().slice(0, 100);
    const notes = String(c.notes || '').trim().slice(0, 500);
    if (!name || name.length < 2 || name.length > 100) throw orderError('Please provide your name (2 to 100 characters).');
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone || cleanPhone.length < 7 || cleanPhone.length > 20 || !/^(\+?\d{7,15})$/.test(cleanPhone)) {
      throw orderError('Please provide a valid phone number (e.g. 03001234567).');
    }
    if (!address || address.length < 5 || address.length > 300) throw orderError('Please provide a complete delivery address (5 to 300 characters).');
    if (!citiesServed(delivery, city)) {
      throw orderError(`Sorry, this shop does not deliver to ${city || 'your city'} yet. Delivery cities: ${delivery.cities.join(', ')}.`, 'CITY_NOT_SERVED');
    }

    const itemsRaw = payload?.items;
    if (!Array.isArray(itemsRaw) || itemsRaw.length === 0) throw orderError('Your cart is empty. Add items before placing an order.');
    if (itemsRaw.length > 20) throw orderError('An order can contain at most 20 different items.');

    const Model = this.modelFor(shop.type);
    const lines: StockLine[] = [];
    const items: any[] = [];
    for (const raw of itemsRaw) {
      const productId = raw?.productId || raw?.id;
      if (!isId(productId)) throw orderError('Invalid product in cart.');
      const qty = Number(raw.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 10) throw orderError('Quantity must be a whole number between 1 and 10 per item.');
      const p = await Model.findOne({ _id: productId, shopId: shop._id, isPublished: true, isActive: true }).lean<any>();
      if (!p) throw orderError('One of the products in your cart is no longer available. Please refresh your cart.', 'PRODUCT_NOT_AVAILABLE');

      const wanted = String(raw.color || '').trim().slice(0, 50);
      let color = wanted;
      let variantStock = false;
      let imageUrl = safeImage(p.imageUrl);
      if (p.variants?.length) {
        const v = findVariant(p, wanted) || (!wanted && p.variants.length === 1 ? p.variants[0] : null);
        if (!v) {
          throw orderError(
            wanted ? `"${p.name}" is not available in ${wanted}.` : `Please choose a colour for "${p.name}".`,
            'COLOR_REQUIRED',
          );
        }
        if (v.stockQuantity < qty) throw orderError(`"${p.name}" (${v.color}) has only ${Math.max(0, v.stockQuantity)} item(s) left in stock.`, 'INSUFFICIENT_STOCK');
        color = v.color;
        variantStock = true;
        imageUrl = safeImage(v.imageUrl) || imageUrl;
      } else if (p.stockQuantity < qty) {
        throw orderError(`"${p.name}" has only ${Math.max(0, p.stockQuantity)} item(s) left in stock.`, 'INSUFFICIENT_STOCK');
      }
      lines.push({ productId: String(p._id), quantity: qty, color: variantStock ? color : '' });
      const { price, originalPrice } = effectivePrice(shop.type, p);
      items.push({
        productId: p._id, name: p.name, brand: p.brand || '', category: p.category || '',
        price, originalPrice, unitCost: p.costPrice || 0, quantity: qty,
        size: String(raw.size || '').trim().slice(0, 50), color, variantStock,
        imageUrl: imageUrl.startsWith('data:') && imageUrl.length > 2000 ? '' : imageUrl.slice(0, 2000),
        lineTotal: money.mul(price, qty),
      });
    }

    // take the stock (atomic per line; everything is put back if one line fails)
    try {
      await this.stock.deduct(Model, shop._id, lines, { requirePublished: true });
    } catch (err: any) {
      const code = err?.getResponse?.()?.code;
      if (code === 'INSUFFICIENT_STOCK') throw orderError('Some items in your cart just ran out of stock. Please refresh your cart and try again.', 'INSUFFICIENT_STOCK');
      throw err;
    }

    try {
      const subtotal = money.sum(items, (it) => it.lineTotal);
      const shippingFee = shippingFeeFor(delivery, subtotal);
      const total = money.add(subtotal, shippingFee);
      const seq = await this.counter.next('online-order');
      const now = new Date();
      const order = await this.OnlineOrder.create({
        orderNumber: `ORD-${String(seq).padStart(5, '0')}`,
        shopId: shop._id, shopName: shop.name, shopSlug: shop.slug, shopType: shop.type,
        customer: { name, phone, address, city, notes },
        items, subtotal, shippingFee, total, paymentMethod: 'COD', status: 'Pending',
        delivery: { expectedDeliveryDate: addDays(now, delivery.etaMaxDays), codAmount: total },
        statusHistory: [{ status: 'Pending', changedAt: now, changedBy: 'Customer', note: 'Order placed via online storefront (Cash on Delivery)' }],
      });
      return {
        orderNumber: order.orderNumber,
        shopName: shop.name,
        shopSlug: shop.slug,
        customer: { name: order.customer.name, phone: order.customer.phone, address: order.customer.address, city: order.customer.city },
        itemsCount: order.items.reduce((s: number, it: any) => s + it.quantity, 0),
        items: order.items.map((it: any) => ({
          productId: String(it.productId), name: it.name, quantity: it.quantity, price: it.price, originalPrice: it.originalPrice,
          size: it.size, color: it.color, lineTotal: it.lineTotal,
        })),
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        total: order.total,
        paymentMethod: order.paymentMethod,
        status: order.status,
        estimatedDelivery: { minDays: delivery.etaMinDays, maxDays: delivery.etaMaxDays },
        createdAt: order.createdAt,
      };
    } catch (err) {
      await this.stock.restore(Model, shop._id, lines);
      throw err;
    }
  }

  // ───────────────────────────── public tracking ─────────────────────────────
  private async findForCustomer(body: any) {
    const num = String(body?.orderNumber || '').trim();
    const cleanPhone = normalizePhone(body?.phone);
    if (!num || !cleanPhone || num.length > 30) throw orderError('Please provide both Order Number and Phone Number.');
    // customers do not know the shop id, so this one query is allowed across shops (order number + phone must match)
    const order = await this.OnlineOrder.findOne({ orderNumber: new RegExp(`^${escapeRegex(num)}$`, 'i') }).setOptions({ allowCrossShop: true } as any);
    if (!order) throw orderError('Order not found. Please check your order number.', 'ORDER_NOT_FOUND', 404);
    const orderPhone = normalizePhone(order.customer.phone);
    if (cleanPhone !== orderPhone && !cleanPhone.endsWith(orderPhone) && !orderPhone.endsWith(cleanPhone)) {
      throw orderError('Phone number does not match this order number.', 'ORDER_NOT_FOUND', 404);
    }
    return order;
  }

  private async toCustomerView(order: any) {
    const shop = await this.Shop.findById(order.shopId).select('phone delivery').lean<any>();
    const d = deliveryOf(shop);
    const del = order.delivery || {};
    const dispatched = ['Shipped', 'OutForDelivery', 'Delivered', 'Returned'].includes(order.status);
    return {
      orderNumber: order.orderNumber,
      shopName: order.shopName,
      shopSlug: order.shopSlug,
      shopType: order.shopType,
      shopPhone: shop?.phone || '',
      status: order.status,
      statusHistory: (order.statusHistory || []).map((h: any) => ({ status: h.status, changedAt: h.changedAt, note: h.note })),
      customer: { name: order.customer.name, phone: order.customer.phone, address: order.customer.address, city: order.customer.city || '' },
      items: order.items.map((it: any) => ({
        name: it.name, brand: it.brand || '', price: it.price, originalPrice: it.originalPrice, quantity: it.quantity,
        size: it.size || '', color: it.color || '', imageUrl: it.imageUrl || '', lineTotal: it.lineTotal,
      })),
      subtotal: order.subtotal,
      shippingFee: order.shippingFee,
      total: order.total,
      paymentMethod: order.paymentMethod,
      cancelReason: order.cancelReason || '',
      cancelledBy: order.cancelledBy || '',
      canCancel: order.status === 'Pending',
      delivery: {
        // rider details are shown only once the parcel has left the shop
        riderName: dispatched ? del.riderName || '' : '',
        riderPhone: dispatched ? del.riderPhone || '' : '',
        courier: dispatched ? del.courier || '' : '',
        trackingNumber: dispatched ? del.trackingNumber || '' : '',
        expectedDeliveryDate: del.expectedDeliveryDate || null,
        dispatchedAt: del.dispatchedAt || null,
        outForDeliveryAt: del.outForDeliveryAt || null,
        deliveredAt: del.deliveredAt || null,
        etaMinDays: d.etaMinDays,
        etaMaxDays: d.etaMaxDays,
      },
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  async lookupOnlineOrder(body: any) {
    return this.toCustomerView(await this.findForCustomer(body));
  }

  /** The customer may cancel their own order while the shop has not confirmed it yet. */
  async cancelByCustomer(body: any) {
    const order = await this.findForCustomer(body);
    if (order.status !== 'Pending') {
      throw orderError(
        order.status === 'Cancelled' ? 'This order is already cancelled.' : 'This order has already been confirmed by the shop. Please call the shop to cancel it.',
        'CANNOT_CANCEL',
      );
    }
    const reason = String(body?.reason || '').trim().slice(0, 300);
    const updated = await this.OnlineOrder.findOneAndUpdate(
      { _id: order._id, shopId: order.shopId, status: 'Pending' },
      {
        $set: { status: 'Cancelled', cancelReason: reason || 'Cancelled by customer', cancelledBy: 'Customer' },
        $push: { statusHistory: { status: 'Cancelled', changedAt: new Date(), changedBy: 'Customer', note: reason ? `Cancelled by customer: ${reason}` : 'Cancelled by customer' } },
      },
      { new: true },
    );
    if (!updated) throw orderError('This order has just been updated by the shop. Please refresh.', 'CANNOT_CANCEL', 409);
    await this.restoreOrderStock(updated);
    return this.toCustomerView(updated);
  }

  // ───────────────────────────── shop portal ─────────────────────────────
  async listShopOrders(shopId: any, query: any = {}) {
    const filter: any = { shopId };
    const status = typeof query.status === 'string' ? query.status : '';
    if (status && status !== 'All') {
      if (status === 'Active') filter.status = { $in: ['Pending', 'Confirmed', 'Shipped', 'OutForDelivery'] };
      else if ((ORDER_STATUSES as readonly string[]).includes(status)) filter.status = status;
      else throw orderError('Unknown status filter.');
    }
    if (typeof query.q === 'string' && query.q.trim()) {
      const regex = new RegExp(escapeRegex(query.q.trim().slice(0, 100)), 'i');
      filter.$or = [{ orderNumber: regex }, { 'customer.name': regex }, { 'customer.phone': regex }, { 'delivery.trackingNumber': regex }];
    }
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const [items, total, counts] = await Promise.all([
      this.OnlineOrder.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.OnlineOrder.countDocuments(filter),
      this.OnlineOrder.aggregate([{ $match: { shopId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);
    const byStatus: Record<string, number> = {};
    counts.forEach((c: any) => { byStatus[c._id] = c.n; });
    return { items, total, page, pageSize, counts: byStatus };
  }

  async getShopOrder(shopId: any, id: string) {
    if (!isId(id)) return null;
    return this.OnlineOrder.findOne({ _id: id, shopId }).lean();
  }

  private async restoreOrderStock(order: any) {
    const Model = this.modelFor(order.shopType);
    await this.stock.restore(
      Model,
      order.shopId,
      order.items.map((it: any) => ({ productId: it.productId, quantity: it.quantity, color: it.variantStock ? it.color : '' })),
    );
  }

  /** Online order delivered -> a Completed sale (so it shows in Sales History and profit). Stock was taken at checkout. */
  async createSaleFromOrder(order: any) {
    const now = new Date();
    const notes = `Online order ${order.orderNumber}. ${order.customer.address}, ${order.customer.city}`.trim();
    const Model = this.modelFor(order.shopType);
    const costs = new Map<string, number>();
    const missing = order.items.filter((it: any) => !it.unitCost).map((it: any) => it.productId);
    if (missing.length) {
      (await Model.find({ _id: { $in: missing }, shopId: order.shopId }).select('costPrice').lean<any[]>()).forEach((p) => costs.set(String(p._id), p.costPrice || 0));
    }
    const costOf = (it: any) => it.unitCost || costs.get(String(it.productId)) || 0;

    if (order.shopType === 'Clothes') {
      const day = now.toISOString().slice(0, 10).replace(/-/g, '');
      const seq = await this.counter.next(`cloth-inv:${order.shopId}:${day}`);
      const invoiceNumber = `CL-${day}-${String(seq).padStart(4, '0')}`;
      const sale = await this.ClothingSale.create({
        invoiceNumber, shopId: order.shopId, customerName: order.customer.name, customerPhone: order.customer.phone || null, customerEmail: null,
        paymentMethod: 'COD', status: 'Completed', salesmanName: 'Online Store', notes,
        subTotal: order.subtotal, discountAmount: 0, taxAmount: 0, totalAmount: order.total, amountPaid: order.total,
        totalItemCount: order.items.reduce((n: number, it: any) => n + it.quantity, 0), saleDate: now,
        items: order.items.map((it: any) => ({
          productId: it.productId, productName: it.name, size: it.size || null, color: it.color || null, sku: null,
          quantity: it.quantity, unitPrice: it.price, unitCost: costOf(it), discountAmount: 0, lineTotal: it.lineTotal,
        })),
      });
      return { saleId: sale._id, invoiceNumber };
    }
    const year = now.getFullYear();
    const seq = await this.counter.next(`shoe-inv:${order.shopId}:${year}`);
    const invoiceNumber = `INV-${year}-${String(seq).padStart(4, '0')}`;
    const sale = await this.ShoeSale.create({
      invoiceNumber, shopId: order.shopId, cashierId: null, customerName: order.customer.name, customerPhone: order.customer.phone || '',
      paymentMethod: 'COD', status: 'Completed', notes,
      subTotal: order.subtotal, discountAmount: 0, taxAmount: 0, total: order.total, saleDate: now,
      items: order.items.map((it: any) => ({
        productId: it.productId, productName: it.name, size: it.size || '', color: it.color || '',
        quantity: it.quantity, unitPrice: it.price, unitCost: costOf(it),
      })),
    });
    return { saleId: sale._id, invoiceNumber };
  }

  /**
   * Moves an order along the delivery workflow. Optional `delivery` carries rider / courier / tracking details
   * (typically sent with "Shipped"). Cancelled and Returned orders put their stock back.
   */
  async updateOrderStatus(shopId: any, orderId: string, { status, note, delivery, user }: { status: string; note?: string; delivery?: any; user?: any }) {
    if (!isId(orderId)) throw orderError('Invalid order ID.');
    if (!(ORDER_STATUSES as readonly string[]).includes(status)) throw orderError(`Invalid status. Must be one of: ${ORDER_STATUSES.join(', ')}`);
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 500) : '';
    const patch = parseDeliveryPatch(delivery);

    const order = await this.OnlineOrder.findOne({ _id: orderId, shopId });
    if (!order) throw orderError('Order not found.', 'ORDER_NOT_FOUND', 404);
    const from = order.status;
    if (from === status) return order;
    assertTransition(from, status);

    const now = new Date();
    const d: any = order.delivery || {};
    Object.assign(d, patch);
    if (['Shipped', 'OutForDelivery', 'Delivered'].includes(status) && !d.dispatchedAt) d.dispatchedAt = now;
    if (status === 'Shipped' && !d.expectedDeliveryDate) {
      const shop = await this.Shop.findById(shopId).select('delivery').lean();
      d.expectedDeliveryDate = addDays(now, deliveryOf(shop).etaMaxDays);
    }
    if (status === 'OutForDelivery') {
      d.outForDeliveryAt = now;
      d.attempts = (d.attempts || 0) + 1;
    }
    if (status === 'Delivered') {
      d.deliveredAt = now;
      d.codCollected = true;
      d.codAmount = order.total;
    }
    if (status === 'Returned') d.failedReason = cleanNote || d.failedReason || 'Delivery failed';

    // claim the transition atomically so two staff clicking at once cannot both restore stock / create two sales
    const claimed = await this.OnlineOrder.updateOne({ _id: order._id, shopId, status: from }, { $set: { status, updatedAt: now } });
    if (claimed.modifiedCount !== 1) throw orderError('This order was just updated by someone else. Please refresh.', 'CONFLICT', 409);

    if (status === 'Cancelled' || status === 'Returned') {
      await this.restoreOrderStock(order);
      if (status === 'Cancelled') {
        order.cancelReason = cleanNote || 'Cancelled by merchant';
        order.cancelledBy = 'Shop';
      }
    }
    if (status === 'Delivered' && !order.saleId) {
      try {
        const { saleId, invoiceNumber } = await this.createSaleFromOrder(order);
        order.saleId = saleId;
        order.invoiceNumber = invoiceNumber;
      } catch (err: any) {
        this.logger.error(`Failed to create sale from online order ${order.orderNumber}: ${err?.message}`);
      }
    }

    const who = user?.fullName || user?.name || user?.role || 'Staff';
    let historyNote = cleanNote || STATUS_NOTES[status] || `Status updated to ${status}`;
    if (status === 'Shipped' && (d.riderName || d.courier)) {
      historyNote += ` (${[d.courier, d.riderName, d.riderPhone, d.trackingNumber && `Tracking ${d.trackingNumber}`].filter(Boolean).join(', ')})`;
    }
    order.status = status;
    order.delivery = d;
    order.statusHistory.push({ status, changedAt: now, changedBy: who, note: historyNote.slice(0, 500) });
    await order.save();
    return order;
  }

  /** Edit rider / courier / tracking / expected date without changing the status. */
  async updateDelivery(shopId: any, orderId: string, body: any) {
    if (!isId(orderId)) throw orderError('Invalid order ID.');
    const patch = parseDeliveryPatch(body);
    if (!Object.keys(patch).length) throw orderError('Nothing to update.');
    const order = await this.OnlineOrder.findOne({ _id: orderId, shopId });
    if (!order) throw orderError('Order not found.', 'ORDER_NOT_FOUND', 404);
    if (['Delivered', 'Cancelled', 'Returned'].includes(order.status)) throw orderError(`This order is ${order.status.toLowerCase()}; delivery details can no longer be changed.`, 'INVALID_TRANSITION');
    order.delivery = Object.assign(order.delivery || {}, patch);
    await order.save();
    return order;
  }
}
