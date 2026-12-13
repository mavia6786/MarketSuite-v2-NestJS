// Read-only data for the public Store. EVERYTHING returned here is built field by field (whitelist), never by
// serialising a database document, so a new internal field can never leak by accident.
// Visibility rules:  shop    = storefrontEnabled === true, isActive !== false, has a slug
//                    product = belongs to that shop, isPublished, isActive
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { isValidSlug } from '../../common/utils/slug';
import { escapeRegex, isId } from '../../common/utils/validate';
import { AppError } from '../../common/http-error';
import { safeImage } from '../inventory/variants';
import { deliveryOf } from '../online-orders/delivery';

const TYPES = ['Shoes', 'Clothes'];
const contains = (s: string) => new RegExp(escapeRegex(s), 'i'); // user text is a literal, never a pattern
const VISIBLE_SHOP = { storefrontEnabled: true, isActive: { $ne: false }, type: { $in: TYPES }, slug: { $type: 'string' } };
const SHOP_FIELDS = 'slug name type city address phone delivery';
const LOW_STOCK_SHOWN = 5; // "only N left" is shown at or below this

export function toPublicShop(s: any) {
  const d = deliveryOf(s);
  return {
    id: String(s._id), slug: s.slug, name: s.name, type: s.type, city: s.city || '', address: s.address || '', phone: s.phone || '',
    delivery: { enabled: d.enabled, fee: d.fee, freeAbove: d.freeAbove, etaMinDays: d.etaMinDays, etaMaxDays: d.etaMaxDays, cities: d.cities, note: d.note, paymentMethods: ['COD'] },
  };
}

const list = (csv: unknown) => (csv ? String(csv).split(',').map((x) => x.trim()).filter(Boolean) : []);
const one = (v: unknown) => (v && String(v).trim() ? [String(v).trim()] : []);
const compareAt = (original: number | null | undefined, price: number) => (original != null && original > price ? original : null);
const stockLeft = (n: number) => (n > 0 && n <= LOW_STOCK_SHOWN ? n : null);

/** Same output shape for both shop types. `variants` = colour options, each with its own picture and stock flag. */
export function toPublicProduct(type: string, p: any) {
  const variants = (p.variants || []).map((v: any) => ({
    color: v.color,
    imageUrl: safeImage(v.imageUrl),
    inStock: (v.stockQuantity || 0) > 0,
    stockLeft: stockLeft(v.stockQuantity || 0),
  }));
  const mainImage = safeImage(p.imageUrl) || variants.find((v: any) => v.imageUrl)?.imageUrl || '';
  const common = {
    id: String(p._id), name: p.name, brand: p.brand || '', imageUrl: mainImage,
    description: String(p.description || '').slice(0, 1000), inStock: p.stockQuantity > 0, stockLeft: stockLeft(p.stockQuantity || 0), variants,
  };
  const variantColors = variants.map((v: any) => v.color);
  if (type === 'Clothes') {
    const discounted = p.discountedPrice && p.discountedPrice > 0 && p.discountedPrice < p.sellingPrice;
    const price = discounted ? p.discountedPrice : p.sellingPrice;
    return { ...common, category: p.category || '', subCategory: '', price, originalPrice: discounted ? p.sellingPrice : null, sizes: one(p.size), colors: variantColors.length ? variantColors : one(p.color) };
  }
  return { ...common, category: p.category || '', subCategory: p.subCategory || '', price: p.price, originalPrice: compareAt(p.originalPrice, p.price), sizes: list(p.sizesJson), colors: variantColors.length ? variantColors : list(p.colorsJson) };
}

const PRODUCT_FIELDS: Record<string, string> = {
  Shoes: 'name brand category subCategory price originalPrice stockQuantity sizesJson colorsJson imageUrl description variants',
  Clothes: 'name brand category sellingPrice discountedPrice stockQuantity size color imageUrl description variants',
};
// list pages never carry the (possibly large) uploaded colour pictures except for the first colour
const LIST_FIELDS: Record<string, string> = PRODUCT_FIELDS;

// ---- input parsing: every failure is a 400 VALIDATION error, never a 500 ----
const bad = (message: string) => new AppError(400, message, 'VALIDATION');
function str(v: unknown, name: string, max = 100): string {
  if (v === undefined) return '';
  if (typeof v !== 'string') throw bad(`${name} must be text.`); // blocks ?q[$ne]=x style operator objects and repeated params
  const t = v.trim();
  if (t.length > max) throw bad(`${name} is too long (max ${max} characters).`);
  return t;
}
function int(v: unknown, name: string, def: number, min: number, max: number): number {
  if (v === undefined || v === '') return def;
  if (typeof v !== 'string' || !/^\d{1,6}$/.test(v)) throw bad(`${name} must be a whole number.`);
  const n = Number(v);
  if (n < min || n > max) throw bad(`${name} must be between ${min} and ${max}.`);
  return n;
}
const paging = (query: any, defSize: number) => ({ page: int(query.page, 'page', 1, 1, 10000), pageSize: int(query.pageSize, 'pageSize', defSize, 1, 50) });

@Injectable()
export class PublicService {
  constructor(
    @InjectModel(M.Shop) private readonly Shop: Model<any>,
    @InjectModel(M.ShoeProduct) private readonly ShoeProduct: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly ClothingProduct: Model<any>,
  ) {}

  private modelFor(type: string) {
    return type === 'Clothes' ? this.ClothingProduct : this.ShoeProduct;
  }

  async listShops(query: any) {
    const q = str(query.q, 'q');
    const typeRaw = str(query.type, 'type', 20);
    const { page, pageSize } = paging(query, 12);
    const filter: any = { ...VISIBLE_SHOP };
    if (typeRaw) {
      const type = TYPES.find((t) => t.toLowerCase() === typeRaw.toLowerCase());
      if (!type) throw bad('type must be Shoes or Clothes.');
      filter.type = type;
    }
    if (q) filter.$or = [{ name: contains(q) }, { city: contains(q) }];
    const [items, total] = await Promise.all([
      this.Shop.find(filter).select(SHOP_FIELDS).sort({ name: 1, _id: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
      this.Shop.countDocuments(filter),
    ]);
    return { items: items.map(toPublicShop), total, page, pageSize };
  }

  /** Resolves a slug to a visible shop or null. Invalid slugs never reach the database. */
  private findShop(slug: string) {
    return isValidSlug(slug) ? this.Shop.findOne({ ...VISIBLE_SHOP, slug }).select(SHOP_FIELDS).lean<any>() : Promise.resolve(null);
  }

  async getShop(slug: string) {
    const shop = await this.findShop(slug);
    return shop ? toPublicShop(shop) : null;
  }

  async listProducts(slug: string, query: any) {
    const q = str(query.q, 'q');
    const category = str(query.category, 'category', 50);
    const { page, pageSize } = paging(query, 24);
    const shop = await this.findShop(slug);
    if (!shop) return null;
    const filter: any = { shopId: shop._id, isPublished: true, isActive: true };
    if (category) filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
    if (q) {
      const fields = shop.type === 'Clothes' ? ['name', 'brand', 'category', 'color', 'variants.color'] : ['name', 'brand', 'category', 'subCategory', 'variants.color'];
      filter.$or = fields.map((f) => ({ [f]: contains(q) }));
    }
    const Model = this.modelFor(shop.type);
    const [rows, total] = await Promise.all([
      Model.find(filter).select(LIST_FIELDS[shop.type]).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean<any[]>(),
      Model.countDocuments(filter),
    ]);
    return { items: rows.map((p) => toPublicProduct(shop.type, p)), total, page, pageSize };
  }

  async listCategories(slug: string) {
    const shop = await this.findShop(slug);
    if (!shop) return null;
    const all = await this.modelFor(shop.type).distinct('category', { shopId: shop._id, isPublished: true, isActive: true });
    return all
      .filter((c: unknown) => typeof c === 'string' && c.trim())
      .map((c: string) => c.trim())
      .sort((a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
      .slice(0, 50);
  }

  async getProduct(slug: string, id: string) {
    const shop = await this.findShop(slug);
    if (!shop) return { shopFound: false, product: null };
    if (!isId(id)) return { shopFound: true, product: null };
    const row = await this.modelFor(shop.type).findOne({ _id: id, shopId: shop._id, isPublished: true, isActive: true }).select(PRODUCT_FIELDS[shop.type]).lean();
    return { shopFound: true, product: row ? toPublicProduct(shop.type, row) : null };
  }
}
