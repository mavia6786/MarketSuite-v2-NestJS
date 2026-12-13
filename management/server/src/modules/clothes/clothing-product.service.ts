import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { badRequest } from '../../common/http-error';
import { escapeRegex } from '../../common/utils/validate';
import { findVariant, normalizeVariants, safeImage, variantTotal } from '../inventory/variants';

const EDITABLE = ['name', 'brand', 'sku', 'category', 'gender', 'size', 'color', 'material', 'season', 'costPrice', 'sellingPrice',
  'discountedPrice', 'stockQuantity', 'lowStockThreshold', 'imageUrl', 'description', 'isActive'];

/** Clothing catalogue (with optional colour variants: one picture + one stock count per colour). */
@Injectable()
export class ClothingProductService {
  constructor(@InjectModel(M.ClothingProduct) private readonly products: Model<any>) {}

  private pick(data: any) {
    const set: any = {};
    EDITABLE.forEach((k) => {
      if (data[k] !== undefined) set[k] = data[k];
    });
    if (set.imageUrl !== undefined && set.imageUrl !== null) set.imageUrl = safeImage(set.imageUrl) || null;
    const variants = normalizeVariants(data.variants);
    if (variants !== null) {
      set.variants = variants;
      if (variants.length) {
        set.stockQuantity = variantTotal(variants);
        set.color = variants.map((v) => v.color).join(', ').slice(0, 300);
        if (!set.imageUrl) set.imageUrl = variants.find((v) => v.imageUrl)?.imageUrl || null;
      }
    }
    return set;
  }

  getAllProducts(shopId: any) {
    return this.products.find({ shopId }).sort({ createdAt: -1 });
  }

  getActiveProducts(shopId: any) {
    return this.products.find({ shopId, isActive: true }).sort({ name: 1 });
  }

  getProductById(id: string, shopId: any) {
    return this.products.findOne({ _id: id, shopId });
  }

  getProductsByCategory(category: string, shopId: any) {
    return this.products.find({ category, isActive: true, shopId });
  }

  searchProducts(q: string, shopId: any) {
    const regex = new RegExp(escapeRegex(String(q || '').slice(0, 100)), 'i'); // user text is a literal, never a pattern
    return this.products.find({ shopId, isActive: true, $or: [{ name: regex }, { brand: regex }, { category: regex }, { color: regex }, { sku: regex }] });
  }

  async getLowStockProducts(shopId: any) {
    return (await this.products.find({ shopId, isActive: true })).filter((p: any) => p.stockQuantity <= p.lowStockThreshold);
  }

  async getCategories(shopId: any) {
    return (await this.products.distinct('category', { isActive: true, shopId })).sort();
  }

  async getBrands(shopId: any) {
    return (await this.products.distinct('brand', { isActive: true, shopId })).sort();
  }

  addProduct(data: any, shopId: any) {
    return this.products.create({ ...this.pick(data), shopId, isPublished: data.isPublished !== undefined ? data.isPublished : true, isActive: true });
  }

  setPublished(id: string, isPublished: boolean, shopId: any) {
    return this.products.findOneAndUpdate({ _id: id, shopId, isActive: true }, { isPublished, updatedAt: new Date() }, { new: true });
  }

  async updateProduct(id: string, data: any, shopId: any) {
    const existing = await this.products.findOne({ _id: id, shopId });
    if (!existing) throw badRequest('Product not found');
    const set = this.pick(data);
    // with colours, the total stock and colour list always come from the variants (use the stock screen per colour)
    if (existing.variants?.length && data.variants === undefined) {
      delete set.stockQuantity;
      delete set.color;
    }
    Object.assign(existing, set, { updatedAt: new Date() });
    await existing.save();
    return existing;
  }

  /** Stock correction. For a product with colours, `color` says which colour's stock is being set. */
  async updateStock(id: string, newQuantity: unknown, shopId: any, color?: string) {
    const product = await this.products.findOne({ _id: id, shopId });
    if (!product) throw badRequest('Product not found');
    const qty = Math.max(0, Math.trunc(Number(newQuantity) || 0));
    if (product.variants && product.variants.length) {
      const v = findVariant(product, color || '');
      if (!v) throw badRequest(`This product has colours (${product.variants.map((x: any) => x.color).join(', ')}). Choose which colour's stock to set.`, 'COLOR_REQUIRED');
      v.stockQuantity = qty;
      product.stockQuantity = variantTotal(product.variants);
    } else {
      product.stockQuantity = qty;
    }
    product.updatedAt = new Date();
    await product.save();
    return product;
  }

  async deleteProduct(id: string, shopId: any) {
    const product = await this.products.findOne({ _id: id, shopId });
    if (!product) throw badRequest('Product not found');
    product.isActive = false;
    product.updatedAt = new Date();
    await product.save();
  }
}
