import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { badRequest } from '../../common/http-error';
import { normalizeVariants, safeImage, variantTotal, findVariant } from '../inventory/variants';

const EDITABLE = ['name', 'brand', 'category', 'subCategory', 'costPrice', 'price', 'originalPrice', 'stockQuantity',
  'lowStockThreshold', 'sizesJson', 'colorsJson', 'imageUrl', 'description', 'isActive'];
const isLow = (p: any) => p.stockQuantity <= p.lowStockThreshold;

/** Shoe catalogue. Every by-id operation is scoped to the shop, so one shop can never touch another shop's data. */
@Injectable()
export class ShoeProductService {
  constructor(@InjectModel(M.ShoeProduct) private readonly products: Model<any>) {}

  /** Applies colour variants: total stock = sum of colours, colour list + main picture derived from them. */
  private applyVariants(set: any, raw: unknown) {
    const variants = normalizeVariants(raw);
    if (variants === null) return;
    set.variants = variants;
    if (variants.length) {
      set.stockQuantity = variantTotal(variants);
      set.colorsJson = variants.map((v) => v.color).join(',');
      if (!set.imageUrl) set.imageUrl = variants.find((v) => v.imageUrl)?.imageUrl || '';
    }
  }

  getAll(shopId: any) {
    return this.products.find({ shopId, isActive: true }).sort({ createdAt: -1 });
  }

  async getLowStock(shopId: any) {
    return (await this.products.find({ shopId, isActive: true })).filter(isLow).sort((a, b) => a.stockQuantity - b.stockQuantity);
  }

  getById(id: string, shopId: any) {
    return this.products.findOne({ _id: id, shopId });
  }

  /** Products default to isPublished=true so they appear on the storefront immediately. */
  create(data: any, shopId: any) {
    const set: any = {};
    EDITABLE.forEach((k) => {
      if (data[k] !== undefined) set[k] = data[k];
    });
    if (set.imageUrl !== undefined) set.imageUrl = safeImage(set.imageUrl);
    this.applyVariants(set, data.variants);
    return this.products.create({ ...set, shopId, isPublished: data.isPublished !== undefined ? data.isPublished : true });
  }

  setPublished(id: string, isPublished: boolean, shopId: any) {
    return this.products.findOneAndUpdate({ _id: id, shopId, isActive: true }, { isPublished, updatedAt: new Date() }, { new: true });
  }

  async update(id: string, data: any, shopId: any) {
    const set: any = { updatedAt: new Date() };
    EDITABLE.forEach((k) => {
      if (data[k] !== undefined) set[k] = data[k];
    });
    if (set.imageUrl !== undefined) set.imageUrl = safeImage(set.imageUrl);
    this.applyVariants(set, data.variants);
    if (data.variants === undefined && (set.stockQuantity !== undefined || set.colorsJson !== undefined)) {
      // with colours, the total stock and colour list always come from the variants
      const cur = await this.products.findOne({ _id: id, shopId }).select('variants').lean<any>();
      if (cur?.variants?.length) {
        delete set.stockQuantity;
        delete set.colorsJson;
      }
    }
    return this.products.findOneAndUpdate({ _id: id, shopId }, set, { new: true, runValidators: true });
  }

  remove(id: string, shopId: any) {
    return this.products.findOneAndUpdate({ _id: id, shopId }, { isActive: false });
  }

  /** Stock count correction. For a product with colours, `color` says which colour's stock is being set. */
  async updateStock(id: string, newQuantity: unknown, shopId: any, color?: string) {
    const qty = Math.max(0, Math.trunc(Number(newQuantity) || 0));
    const p = await this.products.findOne({ _id: id, shopId });
    if (!p) return null;
    if (p.variants && p.variants.length) {
      const v = findVariant(p, color || '');
      if (!v) throw badRequest(`This product has colours (${p.variants.map((x: any) => x.color).join(', ')}). Choose which colour's stock to set.`, 'COLOR_REQUIRED');
      v.stockQuantity = qty;
      p.stockQuantity = variantTotal(p.variants);
      p.updatedAt = new Date();
      await p.save();
      return p;
    }
    return this.products.findOneAndUpdate({ _id: id, shopId }, { stockQuantity: qty, updatedAt: new Date() }, { new: true });
  }

  async getBrands(shopId: any) {
    return (await this.products.distinct('brand', { shopId, isActive: true })).sort();
  }

  async getStats(shopId: any) {
    const [total, all, outOfStock] = await Promise.all([
      this.products.countDocuments({ shopId, isActive: true }),
      this.products.find({ shopId, isActive: true }, 'stockQuantity lowStockThreshold'),
      this.products.countDocuments({ shopId, isActive: true, stockQuantity: 0 }),
    ]);
    return { total, lowStock: all.filter(isLow).length, outOfStock };
  }
}
