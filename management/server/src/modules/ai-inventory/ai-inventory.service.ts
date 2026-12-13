import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { M } from '../../database/schemas';
import { AppError } from '../../common/http-error';
import { buildMlPayload, resolveRequestedVertical } from './ai-payload';

const CACHE_TTL_MS = 60 * 1000;

function aiServiceUrl() {
  const configured = (process.env.AI_SERVICE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return process.env.NODE_ENV === 'production' ? '' : 'http://127.0.0.1:8001';
}
const aiKey = () => process.env.AI_SERVICE_API_KEY || (process.env.NODE_ENV !== 'production' ? 'dev-internal-ai-key' : '');
const unavailable = (message: string) => new AppError(503, message, 'AI_SERVICE_UNAVAILABLE');

/** Talks to the Python FastAPI forecasting service; shop-scoped payload, 60s in-memory cache. */
@Injectable()
export class AiInventoryService {
  private readonly cache = new Map<string, { ts: number; data: any }>();

  constructor(
    @InjectModel(M.ShoeProduct) private readonly ShoeProduct: Model<any>,
    @InjectModel(M.ShoeSale) private readonly ShoeSale: Model<any>,
    @InjectModel(M.ClothingProduct) private readonly ClothingProduct: Model<any>,
    @InjectModel(M.ClothingSale) private readonly ClothingSale: Model<any>,
    @InjectModel(M.SupplierOrder) private readonly SupplierOrder: Model<any>,
  ) {}

  async getHealth() {
    const baseUrl = aiServiceUrl();
    if (!baseUrl) return { online: false, reason: 'AI_SERVICE_URL not configured' };
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { online: false, status: res.status };
      const data = await res.json();
      return { online: true, ...(data as any) };
    } catch (err: any) {
      return { online: false, reason: err?.name === 'TimeoutError' ? 'timeout' : 'unreachable' };
    }
  }

  async getForecast(shop: any, opts: { horizon?: any; vertical?: string; leadTimeDays?: any; refresh?: any } = {}) {
    const horizonDays = Number(opts.horizon) === 7 ? 7 : 30;
    const leadTimeDays = Math.min(60, Math.max(1, Math.trunc(Number(opts.leadTimeDays) || 7)));
    const refresh = opts.refresh === true || opts.refresh === '1' || opts.refresh === 'true';
    const vertical = resolveRequestedVertical(shop, opts.vertical);
    const cacheKey = `${String(shop._id)}:${vertical}:${horizonDays}:${leadTimeDays}`;
    if (!refresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return { ...cached.data, cached: true };
    }

    const Product = vertical === 'Clothes' ? this.ClothingProduct : this.ShoeProduct;
    const Sale = vertical === 'Clothes' ? this.ClothingSale : this.ShoeSale;
    const since = new Date(Date.now() - 365 * 86400000);
    const [products, sales, supplierOrders] = await Promise.all([
      Product.find({ shopId: shop._id, isActive: true }).lean<any[]>(),
      Sale.find({ shopId: shop._id, status: 'Completed', saleDate: { $gte: since } }).select('saleDate items.productId items.quantity items.unitPrice').sort({ saleDate: 1 }).lean<any[]>(),
      this.SupplierOrder.find({ shopId: shop._id, status: { $in: ['Pending', 'Confirmed'] }, stockApplied: false }).select('items.productId items.quantity').lean<any[]>(),
    ]);
    const payload = buildMlPayload(shop, products, sales, supplierOrders, { horizonDays, leadTimeDays });
    const baseUrl = aiServiceUrl();
    if (!baseUrl) throw unavailable('AI_SERVICE_URL is not configured on the server.');

    let response: Response;
    try {
      const key = aiKey();
      response = await fetch(`${baseUrl}/api/ml/forecast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Internal-API-Key': key } : {}) },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(Number(process.env.AI_SERVICE_TIMEOUT_MS || 25000)),
      });
    } catch {
      throw unavailable('AI Forecasting ML service is currently offline. Start the Python FastAPI service on port 8001 to generate live ML forecasts.');
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw unavailable(`AI Forecasting ML service returned HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
    }
    const mlResult: any = await response.json();
    const enriched = { ...mlResult, shopName: shop.name || '', cached: false };
    this.cache.set(cacheKey, { ts: Date.now(), data: enriched });
    return enriched;
  }
}
