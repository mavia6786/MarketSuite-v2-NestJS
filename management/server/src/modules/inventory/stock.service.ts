import { Injectable } from '@nestjs/common';
import { Model } from 'mongoose';
import { badRequest } from '../../common/http-error';
import { findVariant } from './variants';

export interface StockLine {
  productId: string;
  quantity: number;
  color?: string;
}
export interface AppliedStock {
  productId: string;
  quantity: number;
  /** canonical colour name when the stock came from a colour variant, '' otherwise */
  color: string;
}

/**
 * Atomic, colour-aware stock engine used by POS sales, online orders, refunds and cancellations.
 *  - A product WITHOUT colour variants: its stockQuantity is decremented.
 *  - A product WITH colour variants: the chosen colour's stock AND the product total are decremented together.
 * Every decrement is a conditional update (stock >= qty at the moment of the write), so two simultaneous sales
 * can never oversell. If any line fails, the lines already taken are put back (compensating rollback).
 */
@Injectable()
export class StockService {
  /** Groups lines by product + colour so one cart can hold the same shoe in two colours. */
  private group(lines: StockLine[]): StockLine[] {
    const map = new Map<string, StockLine>();
    for (const l of lines) {
      const color = String(l.color || '').trim();
      const k = `${l.productId}|${color.toLowerCase()}`;
      const cur = map.get(k);
      if (cur) cur.quantity += l.quantity;
      else map.set(k, { productId: String(l.productId), quantity: l.quantity, color });
    }
    return [...map.values()];
  }

  async deduct(model: Model<any>, shopId: any, lines: StockLine[], { requirePublished = false } = {}): Promise<AppliedStock[]> {
    const done: AppliedStock[] = [];
    try {
      for (const line of this.group(lines)) {
        const base: any = { _id: line.productId, shopId, isActive: true };
        if (requirePublished) base.isPublished = true;
        const p = await model.findOne({ _id: line.productId, shopId });
        if (!p || !p.isActive || (requirePublished && !p.isPublished)) throw badRequest(`Product not available: ${p ? p.name : 'unknown product'}.`, 'PRODUCT_NOT_AVAILABLE');

        if (p.variants && p.variants.length) {
          let v = findVariant(p, line.color);
          if (!v && !line.color && p.variants.length === 1) v = p.variants[0];
          if (!v) {
            throw badRequest(
              line.color ? `Colour "${line.color}" is not available for ${p.name}.` : `Please choose a colour for ${p.name} (${p.variants.map((x: any) => x.color).join(', ')}).`,
              'COLOR_REQUIRED',
            );
          }
          const r = await model.updateOne(
            { ...base, variants: { $elemMatch: { color: v.color, stockQuantity: { $gte: line.quantity } } } },
            { $inc: { 'variants.$.stockQuantity': -line.quantity, stockQuantity: -line.quantity }, $set: { updatedAt: new Date() } },
          );
          if (r.modifiedCount !== 1) {
            const fresh = await model.findOne({ _id: line.productId, shopId });
            const fv = findVariant(fresh, v.color);
            throw badRequest(`Insufficient stock for ${p.name} (${v.color}). Available: ${Math.max(0, fv ? fv.stockQuantity : 0)}`, 'INSUFFICIENT_STOCK');
          }
          done.push({ productId: line.productId, quantity: line.quantity, color: v.color });
        } else {
          const r = await model.updateOne(
            { ...base, stockQuantity: { $gte: line.quantity } },
            { $inc: { stockQuantity: -line.quantity }, $set: { updatedAt: new Date() } },
          );
          if (r.modifiedCount !== 1) {
            const fresh = await model.findOne({ _id: line.productId, shopId });
            throw badRequest(`Insufficient stock for ${p.name}. Available: ${Math.max(0, fresh ? fresh.stockQuantity : 0)}`, 'INSUFFICIENT_STOCK');
          }
          done.push({ productId: line.productId, quantity: line.quantity, color: '' });
        }
      }
    } catch (err) {
      await this.restore(model, shopId, done);
      throw err;
    }
    return done;
  }

  /** Puts stock back (refund, cancelled/returned order, failed save). Uses the colour variant when it still exists. */
  async restore(model: Model<any>, shopId: any, entries: { productId: any; quantity: number; color?: string }[]): Promise<void> {
    for (const e of entries) {
      if (!e.productId || !(e.quantity > 0)) continue;
      if (e.color) {
        const p = await model.findOne({ _id: e.productId, shopId }).select('variants').lean<any>();
        const v = findVariant(p, e.color);
        if (v) {
          const r = await model.updateOne(
            { _id: e.productId, shopId, 'variants.color': v.color },
            { $inc: { 'variants.$.stockQuantity': e.quantity, stockQuantity: e.quantity }, $set: { updatedAt: new Date() } },
          );
          if (r.modifiedCount === 1) continue;
        }
      }
      await model.updateOne({ _id: e.productId, shopId }, { $inc: { stockQuantity: e.quantity }, $set: { updatedAt: new Date() } });
    }
  }

  /** Adds received stock (supplier delivery). Goes to the named colour, else the first colour when the product has variants. */
  async receive(model: Model<any>, shopId: any, productId: any, quantity: number, color: string, extraSet: Record<string, unknown> = {}) {
    const p = await model.findOne({ _id: productId, shopId }).select('variants').lean<any>();
    const v = findVariant(p, color) || (p?.variants?.length ? p.variants[0] : null);
    if (v) {
      await model.updateOne(
        { _id: productId, shopId, 'variants.color': v.color },
        { $inc: { 'variants.$.stockQuantity': quantity, stockQuantity: quantity }, $set: { updatedAt: new Date(), ...extraSet } },
      );
      return v.color;
    }
    await model.updateOne({ _id: productId, shopId }, { $inc: { stockQuantity: quantity }, $set: { updatedAt: new Date(), ...extraSet } });
    return '';
  }
}
