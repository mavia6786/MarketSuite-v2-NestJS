import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { isValidSlug, uniqueSlug } from '../../common/utils/slug';
import { badRequest } from '../../common/http-error';

const NO_SLUG = { $or: [{ slug: { $exists: false } }, { slug: null }, { slug: '' }] };

/** Owner-side storefront settings: public slug, online store on/off, home-delivery settings. */
@Injectable()
export class StorefrontService {
  constructor(@InjectModel(M.Shop) private readonly shops: Model<any>) {}

  private isTaken = async (slug: string) => !!(await this.shops.exists({ slug }));

  /** Returns the shop with a slug, creating one when it has none (safe under concurrency, retries on collisions). */
  async ensureSlug(shop: any) {
    if (isValidSlug(shop.slug)) return shop;
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = await uniqueSlug(shop.name, this.isTaken);
      try {
        const updated = await this.shops.findOneAndUpdate({ _id: shop._id, ...NO_SLUG }, { $set: { slug } }, { new: true });
        if (updated) return updated;
        return await this.shops.findById(shop._id);
      } catch (err: any) {
        if (err.code !== 11000) throw err;
      }
    }
    throw new Error('Could not allocate a unique shop slug.');
  }

  async setStorefrontEnabled(shop: any, enabled: boolean) {
    if (enabled) await this.ensureSlug(shop);
    return this.shops.findByIdAndUpdate(shop._id, { $set: { storefrontEnabled: enabled, updatedAt: new Date() } }, { new: true });
  }

  /** Validates and saves the home-delivery settings. */
  async updateDelivery(shop: any, body: any) {
    const cur = (shop.delivery && (shop.delivery.toObject ? shop.delivery.toObject() : shop.delivery)) || {};
    const next: any = { enabled: true, fee: 0, freeAbove: 0, etaMinDays: 2, etaMaxDays: 5, cities: [], note: '', ...cur };
    const num = (v: unknown, label: string, max: number) => {
      const n = Number(v);
      if (v === '' || v === null || !Number.isFinite(n) || n < 0 || n > max) throw badRequest(`${label} must be a number between 0 and ${max}.`);
      return Math.round(n * 100) / 100;
    };
    if (body.enabled !== undefined) {
      if (typeof body.enabled !== 'boolean') throw badRequest('enabled must be true or false.', 'VALIDATION');
      next.enabled = body.enabled;
    }
    if (body.fee !== undefined) next.fee = num(body.fee, 'Delivery fee', 100000);
    if (body.freeAbove !== undefined) next.freeAbove = num(body.freeAbove, 'Free delivery above', 10000000);
    if (body.etaMinDays !== undefined) next.etaMinDays = Math.trunc(num(body.etaMinDays, 'Minimum delivery days', 60));
    if (body.etaMaxDays !== undefined) next.etaMaxDays = Math.trunc(num(body.etaMaxDays, 'Maximum delivery days', 60));
    if (next.etaMaxDays < next.etaMinDays) throw badRequest('Maximum delivery days cannot be less than minimum days.');
    if (body.cities !== undefined) {
      const list = Array.isArray(body.cities) ? body.cities : String(body.cities || '').split(',');
      next.cities = [...new Set(list.map((c: unknown) => String(c || '').trim().slice(0, 60)).filter(Boolean))].slice(0, 100);
    }
    if (body.note !== undefined) next.note = String(body.note || '').trim().slice(0, 300);
    return this.shops.findByIdAndUpdate(shop._id, { $set: { delivery: next, updatedAt: new Date() } }, { new: true });
  }
}
