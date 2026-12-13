/* Ported from the Express automationService.js. Functions stay plain (as before); models are handed in by AutomationService. */
import mongoose, { Model } from 'mongoose';
import type { AiInventoryService } from '../ai-inventory/ai-inventory.service';

export interface AutomationDb {
  Shop: Model<any>; User: Model<any>; ShoeProduct: Model<any>; ShoeSale: Model<any>;
  ClothingProduct: Model<any>; ClothingSale: Model<any>; SupplierOrder: Model<any>;
  AutomationNotification: Model<any>; AutomationRun: Model<any>; ai: AiInventoryService;
}
const db = {} as AutomationDb;
export function bindAutomationDb(models: AutomationDb) { Object.assign(db, models); }


const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const VALID_SEVERITIES = new Set(['critical', 'high', 'medium', 'low']);
const DEFAULT_AUTOMATION_FLAGS = {
  inventoryAlerts: true,
  lowStock: true,
  highDemand: true,
  weeklyReport: true,
  cooldownDays: 3,
  highDemandThresholdPct: 30,
};

export class AutomationError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function assertValidObjectId(id, label = 'shopId') {
  if (!mongoose.Types.ObjectId.isValid(String(id || ''))) {
    throw new AutomationError(400, `INVALID_${label.toUpperCase()}`, `Invalid ${label}.`);
  }
}

async function resolveShopAndOwner(shopId) {
  assertValidObjectId(shopId, 'shopId');
  const shop = await db.Shop.findById(shopId).lean<any>();
  if (!shop) {
    throw new AutomationError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
  }
  const owner = await db.User.findOne({ shopId: shop._id, role: 'Owner', isActive: true })
    .select('fullName email')
    .lean<any>();

  const ownerEmail = (owner?.email || shop.email || '').trim().toLowerCase() || null;
  const ownerName = shop.ownerName || owner?.fullName || '';
  return { shop, ownerEmail, ownerName };
}

function mapStoreType(shopType) {
  return shopType === 'Clothes' ? 'cloth' : 'shoe';
}

function verticalModels(shop) {
  const isClothes = shop.type === 'Clothes';
  return {
    isClothes,
    Product: isClothes ? db.ClothingProduct : db.ShoeProduct,
    Sale: isClothes ? db.ClothingSale : db.ShoeSale,
    saleTotal: (s) => Number(isClothes ? s.totalAmount : s.total) || 0,
  };
}

async function getProductSkuAndSupplierMaps(shop) {
  const { isClothes, Product } = verticalModels(shop);
  const [products, orders] = await Promise.all([
    Product.find({ shopId: shop._id, isActive: true })
      .select(isClothes ? '_id sku lowStockThreshold' : '_id lowStockThreshold')
      .lean<any>(),
    db.SupplierOrder.find({ shopId: shop._id, status: { $ne: 'Cancelled' } })
      .sort({ orderDate: -1 })
      .select('supplierId items.productId')
      .populate({ path: 'supplierId', select: 'companyName', match: { shopId: shop._id } })
      .lean<any>(),
  ]);

  const skuMap = new Map();
  const thresholdMap = new Map();
  for (const p of products) {
    skuMap.set(String(p._id), isClothes && p.sku ? p.sku : null);
    thresholdMap.set(String(p._id), Number(p.lowStockThreshold ?? 5));
  }

  const supplierMap = new Map();
  for (const order of orders) {
    const companyName = order.supplierId?.companyName || null;
    if (!companyName) continue;
    for (const item of order.items || []) {
      const pid = item.productId ? String(item.productId) : null;
      if (pid && !supplierMap.has(pid)) {
        supplierMap.set(pid, companyName);
      }
    }
  }

  return { skuMap, thresholdMap, supplierMap };
}

function sumForecastWindow(dailyForecast, days) {
  const slice = (dailyForecast || []).slice(0, days);
  return round1(slice.reduce((sum, pt) => sum + (Number(pt.predictedUnits) || 0), 0));
}

function mapConfidenceScore(mlProduct, fallbackUsed) {
  const base = { High: 0.85, Medium: 0.65, Low: 0.35 }[mlProduct?.confidence] ?? 0.5;
  return fallbackUsed ? round2(Math.min(base, 0.45)) : base;
}

function classifySeverity(currentStock, predictedDemand, daysOfStockLeft, lowStockThreshold) {
  if (currentStock <= 0 && predictedDemand > 0) return 'critical';
  if ((daysOfStockLeft !== null && daysOfStockLeft <= 3) || (predictedDemand > 0 && currentStock < predictedDemand * 0.35)) {
    return 'critical';
  }
  if ((daysOfStockLeft !== null && daysOfStockLeft <= 7) || (predictedDemand > 0 && currentStock < predictedDemand) || currentStock <= lowStockThreshold) {
    return 'high';
  }
  if ((daysOfStockLeft !== null && daysOfStockLeft <= 21) || currentStock < predictedDemand * 1.5) {
    return 'medium';
  }
  return 'low';
}

function buildAlertReason(currentStock, predictedDemand, daysOfStockLeft, lowStockThreshold) {
  if (currentStock <= 0) {
    return predictedDemand > 0
      ? `Out of stock with ${predictedDemand} units predicted demand`
      : 'Product is currently out of stock';
  }
  if (predictedDemand > currentStock) {
    return `Predicted demand ${predictedDemand} vs stock ${currentStock}`;
  }
  if (daysOfStockLeft !== null && daysOfStockLeft <= 14) {
    return `Estimated ${daysOfStockLeft} days of stock remaining`;
  }
  if (currentStock <= lowStockThreshold) {
    return `Stock (${currentStock}) is at or below threshold (${lowStockThreshold})`;
  }
  return '';
}

async function computeBaselineSalesByProduct(shop, horizonDays) {
  const { Sale } = verticalModels(shop);
  const end = new Date();
  const start = new Date(end.getTime() - horizonDays * 86400000);
  const sales = await Sale.find({
    shopId: shop._id,
    status: 'Completed',
    saleDate: { $gte: start, $lte: end },
  })
    .select('items.productId items.quantity')
    .lean<any>();

  const totals = new Map();
  for (const sale of sales) {
    for (const item of sale.items || []) {
      if (!item.productId) continue;
      const pid = String(item.productId);
      totals.set(pid, (totals.get(pid) || 0) + (Number(item.quantity) || 0));
    }
  }
  return totals;
}

// 1. GET /api/automation/v1/shops?automationEnabled=true
async function listShops({ automationEnabled }: any = {}) {
  let enabledFilter = null;
  if (automationEnabled !== undefined && automationEnabled !== '') {
    if (automationEnabled !== 'true' && automationEnabled !== 'false') {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'automationEnabled must be "true" or "false".');
    }
    enabledFilter = automationEnabled === 'true';
  }

  const shopQuery = enabledFilter === null ? {} : { isActive: enabledFilter };
  const shops = await db.Shop.find(shopQuery).sort({ createdAt: 1 }).lean<any>();
  if (!shops.length) return { shops: [] };

  const owners = await db.User.find({
    shopId: { $in: shops.map((s) => s._id) },
    role: 'Owner',
    isActive: true,
  })
    .select('shopId fullName email')
    .lean<any>();
  const ownerByShop = new Map(owners.map((u) => [String(u.shopId), u]));

  return {
    shops: shops.map((shop) => {
      const owner: any = ownerByShop.get(String(shop._id));
      const enabled = shop.isActive !== false;
      return {
        shopId: String(shop._id),
        shopName: shop.name,
        storeType: mapStoreType(shop.type),
        ownerName: shop.ownerName || owner?.fullName || '',
        ownerEmail: (owner?.email || shop.email || '').trim().toLowerCase() || null,
        automation: {
          enabled,
          ...DEFAULT_AUTOMATION_FLAGS,
        },
      };
    }),
  };
}

// 2. GET /api/automation/v1/shops/:shopId/inventory-alerts?severity=&requiresRestock=
async function getInventoryAlerts(shopId, { severity, requiresRestock }: any = {}) {
  const { shop } = await resolveShopAndOwner(shopId);

  let severityFilter = null;
  if (severity !== undefined && severity !== '') {
    severityFilter = String(severity)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const invalid = severityFilter.filter((s) => !VALID_SEVERITIES.has(s));
    if (invalid.length || !severityFilter.length) {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'severity must be a comma-separated list of critical, high, medium, low.');
    }
  }

  let restockFilter = null;
  if (requiresRestock !== undefined && requiresRestock !== '') {
    if (requiresRestock !== 'true' && requiresRestock !== 'false') {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'requiresRestock must be "true" or "false".');
    }
    restockFilter = requiresRestock === 'true';
  }

  const horizonDays = 14;
  const [ml, maps] = await Promise.all([
    db.ai.getForecast(shop, { horizon: 30, leadTimeDays: 7, refresh: true }),
    getProductSkuAndSupplierMaps(shop),
  ]);

  let alerts = (ml.products || []).map((p) => {
    const pid = String(p.productId);
    const predictedDemand = sumForecastWindow(p.dailyForecast, horizonDays);
    const avgDaily = predictedDemand / horizonDays;
    const daysOfStockLeft =
      p.currentStock <= 0
        ? 0
        : avgDaily >= 0.05
        ? round1(p.currentStock / avgDaily)
        : null;
    const lowThreshold = maps.thresholdMap.get(pid) ?? p.lowStockThreshold ?? 5;
    const sev = classifySeverity(p.currentStock, predictedDemand, daysOfStockLeft, lowThreshold);
    const effectiveStock = p.currentStock + (p.incomingStock || 0);
    const safetyStock = Number(p.safetyStock || 0);
    const suggestedReorderQuantity =
      predictedDemand > 0
        ? Math.max(0, Math.ceil(predictedDemand + safetyStock - effectiveStock))
        : p.currentStock <= 0 && p.totalUnitsSold > 0
        ? Math.max(1, lowThreshold - (p.incomingStock || 0))
        : 0;
    const requiresRestockFlag = suggestedReorderQuantity > 0 || sev === 'critical' || sev === 'high';

    return {
      shopId: String(shop._id),
      horizonDays,
      productId: pid,
      productName: p.name,
      sku: maps.skuMap.get(pid) ?? null,
      severity: sev,
      currentStock: p.currentStock,
      predictedDemand,
      daysOfStockLeft,
      requiresRestock: requiresRestockFlag,
      suggestedReorderQuantity,
      supplierName: maps.supplierMap.get(pid) ?? null,
      leadTimeDays: null, // Not stored on Shop/Supplier/Product schemas yet
      reason: buildAlertReason(p.currentStock, predictedDemand, daysOfStockLeft, lowThreshold),
    };
  });

  if (severityFilter) {
    alerts = alerts.filter((a) => severityFilter.includes(a.severity));
  }
  if (restockFilter !== null) {
    alerts = alerts.filter((a) => a.requiresRestock === restockFilter);
  }

  return {
    shopId: String(shop._id),
    generatedAt: ml.modelInfo?.trainedAt || new Date().toISOString(),
    modelVersion: ml.modelInfo?.modelName || 'unknown',
    alerts,
  };
}

// 3. GET /api/automation/v1/shops/:shopId/demand-forecasts?horizonDays=
async function getDemandForecasts(shopId, { horizonDays }: any = {}) {
  const { shop } = await resolveShopAndOwner(shopId);

  let horizon = 14;
  if (horizonDays !== undefined && horizonDays !== '') {
    horizon = Number(horizonDays);
    if (!Number.isInteger(horizon) || horizon < 1 || horizon > 30) {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'horizonDays must be an integer between 1 and 30.');
    }
  }

  const [ml, baselineMap] = await Promise.all([
    db.ai.getForecast(shop, { horizon: 30, leadTimeDays: 7, refresh: true }),
    computeBaselineSalesByProduct(shop, horizon),
  ]);

  const fallbackUsed = Boolean(ml.modelInfo?.fallbackUsed);
  const defaultStart = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const defaultEnd = new Date(Date.now() + horizon * 86400000).toISOString().slice(0, 10);

  const forecasts = (ml.products || []).map((p) => {
    const pid = String(p.productId);
    const slice = (p.dailyForecast || []).slice(0, horizon);
    const forecastPeriodStart = slice[0]?.date || defaultStart;
    const forecastPeriodEnd = slice[slice.length - 1]?.date || defaultEnd;
    const predictedDemand = sumForecastWindow(p.dailyForecast, horizon);
    const baselineDemand = baselineMap.get(pid) || 0;
    const demandChangePct =
      baselineDemand > 0
        ? round1(((predictedDemand - baselineDemand) / baselineDemand) * 100)
        : predictedDemand > 0
        ? 100
        : 0;

    return {
      shopId: String(shop._id),
      horizonDays: horizon,
      forecastPeriodStart,
      forecastPeriodEnd,
      productId: pid,
      productName: p.name,
      currentStock: p.currentStock,
      incomingStock: Number(p.incomingStock || 0),
      baselineDemand,
      predictedDemand,
      demandChangePct,
      confidence: mapConfidenceScore(p, fallbackUsed),
    };
  });

  return {
    shopId: String(shop._id),
    generatedAt: ml.modelInfo?.trainedAt || new Date().toISOString(),
    modelVersion: ml.modelInfo?.modelName || 'unknown',
    forecasts,
  };
}

function parseWeekPeriod(weekEnding) {
  let endStr;
  if (weekEnding !== undefined && weekEnding !== '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(weekEnding))) {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'weekEnding must be in YYYY-MM-DD format.');
    }
    const check = new Date(`${weekEnding}T00:00:00.000Z`);
    if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== weekEnding) {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'weekEnding is not a valid calendar date.');
    }
    endStr = weekEnding;
  } else {
    endStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  }

  const endDate = new Date(`${endStr}T23:59:59.999Z`);
  const startDate = new Date(new Date(`${endStr}T00:00:00.000Z`).getTime() - 6 * 86400000);
  const prevEndDate = new Date(startDate.getTime() - 1);
  const prevStartDate = new Date(startDate.getTime() - 7 * 86400000);

  return {
    start: startDate.toISOString().slice(0, 10),
    end: endStr,
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
  };
}

// 4. GET /api/automation/v1/shops/:shopId/weekly-report?weekEnding=YYYY-MM-DD
async function getWeeklyReport(shopId, { weekEnding }: any = {}) {
  const { shop } = await resolveShopAndOwner(shopId);
  const period = parseWeekPeriod(weekEnding);
  const { Sale, saleTotal } = verticalModels(shop);

  const [currentSales, prevSales, ml] = await Promise.all([
    Sale.find({
      shopId: shop._id,
      status: 'Completed',
      saleDate: { $gte: period.startDate, $lte: period.endDate },
    })
      .select('total totalAmount items.quantity')
      .lean<any>(),
    Sale.find({
      shopId: shop._id,
      status: 'Completed',
      saleDate: { $gte: period.prevStartDate, $lte: period.prevEndDate },
    })
      .select('total totalAmount')
      .lean<any>(),
    db.ai.getForecast(shop, { horizon: 30, leadTimeDays: 7, refresh: true }),
  ]);

  const totalRevenue = round2(currentSales.reduce((sum, s) => sum + saleTotal(s), 0));
  const totalUnits = currentSales.reduce(
    (sum, s) => sum + (s.items || []).reduce((itemSum, it) => itemSum + (Number(it.quantity) || 0), 0),
    0
  );
  const orderCount = currentSales.length;
  const prevRevenue = round2(prevSales.reduce((sum, s) => sum + saleTotal(s), 0));
  const changePct =
    prevRevenue > 0
      ? round1(((totalRevenue - prevRevenue) / prevRevenue) * 100)
      : totalRevenue === 0
      ? 0
      : null;

  const baseline14 = await computeBaselineSalesByProduct(shop, 14);
  const horizonDays = 14;
  const sid = String(shop._id);
  const products = ml.products || [];

  const enriched = products.map((p) => {
    const pid = String(p.productId);
    const predicted14 = sumForecastWindow(p.dailyForecast, horizonDays);
    const base14 = baseline14.get(pid) || 0;
    const pct = base14 > 0 ? round1(((predicted14 - base14) / base14) * 100) : predicted14 > 0 ? 100 : 0;
    const effectiveStock = p.currentStock + (p.incomingStock || 0);
    const suggestedReorderQuantity =
      predicted14 > 0
        ? Math.max(0, Math.ceil(predicted14 + (p.safetyStock || 0) - effectiveStock))
        : p.currentStock <= 0 && p.totalUnitsSold > 0
        ? Math.max(1, (p.lowStockThreshold ?? 5) - (p.incomingStock || 0))
        : 0;
    return { p, pid, predicted14, pct, suggestedReorderQuantity };
  });

  const highDemandProducts = enriched
    .filter((x) => x.predicted14 > 0 && (x.pct >= DEFAULT_AUTOMATION_FLAGS.highDemandThresholdPct || x.p.demandTrend === 'Increasing'))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 10)
    .map((x) => ({
      shopId: sid,
      productId: x.pid,
      productName: x.p.name,
      predictedDemand: x.predicted14,
      demandChangePct: x.pct,
    }));

  const lowStockProducts = enriched
    .filter((x) => x.p.currentStock <= (x.p.lowStockThreshold ?? 5) || x.p.stockRiskLevel === 'Critical' || x.p.stockRiskLevel === 'High')
    .sort((a, b) => a.p.currentStock - b.p.currentStock)
    .slice(0, 10)
    .map((x) => ({
      shopId: sid,
      productId: x.pid,
      productName: x.p.name,
      currentStock: x.p.currentStock,
    }));

  const restockRecommendations = enriched
    .filter((x) => x.suggestedReorderQuantity > 0)
    .sort((a, b) => b.suggestedReorderQuantity - a.suggestedReorderQuantity)
    .slice(0, 10)
    .map((x) => ({
      shopId: sid,
      productId: x.pid,
      productName: x.p.name,
      currentStock: x.p.currentStock,
      predictedDemand: x.predicted14,
      suggestedReorderQuantity: x.suggestedReorderQuantity,
    }));

  const totalPredictedUnits = round1(enriched.reduce((sum, x) => sum + x.predicted14, 0));
  const increasingCount = products.filter((p) => p.demandTrend === 'Increasing').length;
  const decreasingCount = products.filter((p) => p.demandTrend === 'Declining').length;
  const stableCount = products.filter((p) => p.demandTrend === 'Stable').length;

  const insights = (ml.insights || []).slice(0, 10).map((ins) => ({
    severity: ins.severity,
    message: ins.description ? `${ins.title}: ${ins.description}` : ins.title,
  }));

  const notes = [];
  if (currentSales.length === 0) notes.push('No completed sales recorded during this 7-day period.');
  if (ml.modelInfo?.fallbackUsed) {
    notes.push(`Forecast using ${ml.modelInfo.modelName} due to limited sales history (${ml.modelInfo.historyDays} days).`);
  } else {
    notes.push(`Forecast generated by ${ml.modelInfo?.modelName || 'Scikit-learn'} over ${ml.modelInfo?.historyDays || 0} days of history.`);
  }

  return {
    shopId: sid,
    period: { start: period.start, end: period.end },
    sales: {
      totalRevenue,
      currency: 'PKR',
      totalUnits,
      orderCount,
      changePct,
    },
    highDemandProducts,
    lowStockProducts,
    restockRecommendations,
    demandForecastSummary: {
      horizonDays,
      totalPredictedUnits,
      increasingCount,
      decreasingCount,
      stableCount,
    },
    insights,
    dataQuality: {
      salesDataAvailable: currentSales.length > 0,
      forecastAvailable: !ml.modelInfo?.fallbackUsed,
      notes,
    },
  };
}

// 5. POST /api/automation/v1/shops/:shopId/notifications
async function reserveNotification(shopId, body: any = {}) {
  const { shop, ownerEmail } = await resolveShopAndOwner(shopId);
  const sid = String(shop._id);

  if (!body || typeof body !== 'object') {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object.');
  }

  const recipient = String(body.recipient || '').trim().toLowerCase();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'A valid recipient email is required.');
  }
  if (!ownerEmail || recipient !== ownerEmail) {
    throw new AutomationError(422, 'INVALID_RECIPIENT', 'Recipient email must match the shop owner email.');
  }

  const items = Array.isArray(body.items) ? body.items : null;
  if (!items || !items.length || items.length > 100) {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'items must be a non-empty array (max 100 items).');
  }

  const normalizedItems = [];
  const seenInRequest = new Set();
  for (const raw of items) {
    const dedupeKey = String(raw?.dedupeKey || '').trim();
    if (!dedupeKey || dedupeKey.length > 256) {
      throw new AutomationError(400, 'VALIDATION_ERROR', 'Every notification item requires a non-empty dedupeKey (max 256 chars).');
    }
    if (seenInRequest.has(dedupeKey)) continue;
    seenInRequest.add(dedupeKey);
    normalizedItems.push({
      dedupeKey,
      productId: raw?.productId ? String(raw.productId).slice(0, 100) : null,
      type: raw?.type ? String(raw.type).slice(0, 80) : '',
      severity: raw?.severity ? String(raw.severity).slice(0, 30) : '',
      message: raw?.message ? String(raw.message).slice(0, 1000) : '',
    });
  }

  const idempotencyKey = body.idempotencyKey !== undefined && body.idempotencyKey !== null && String(body.idempotencyKey).trim()
    ? String(body.idempotencyKey).trim().slice(0, 200)
    : undefined;

  if (idempotencyKey) {
    const existing = await db.AutomationNotification.findOne({ shopId: shop._id, idempotencyKey }).lean<any>();
    if (existing?.cachedResponse) {
      return existing.cachedResponse;
    }
  }

  const cutoff24h = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);

  // Transition expired pending notifications so the partial unique index frees their keys
  await db.AutomationNotification.updateMany(
    { shopId: shop._id, status: 'pending', createdAt: { $lte: cutoff24h } },
    { $set: { status: 'expired' } }
  );

  const requestedKeys = normalizedItems.map((i) => i.dedupeKey);
  const activeRecords = await db.AutomationNotification.find({
    shopId: shop._id,
    dedupeKeys: { $in: requestedKeys },
    $or: [{ status: 'sent' }, { status: 'pending', createdAt: { $gt: cutoff24h } }],
  })
    .select('dedupeKeys')
    .lean<any>();

  const blockedSet = new Set();
  for (const rec of activeRecords) {
    for (const k of rec.dedupeKeys || []) blockedSet.add(k);
  }

  const acceptedDedupeKeys = [];
  const duplicateDedupeKeys = [];
  const acceptedItems = [];
  for (const item of normalizedItems) {
    if (blockedSet.has(item.dedupeKey)) {
      duplicateDedupeKeys.push(item.dedupeKey);
    } else {
      acceptedDedupeKeys.push(item.dedupeKey);
      acceptedItems.push(item);
    }
  }

  const channel = body.channel ? String(body.channel).trim().toLowerCase() : 'email';
  if (channel !== 'email') {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'Only channel "email" is supported.');
  }

  const type = body.type ? String(body.type).trim().slice(0, 80) : 'inventory_alert';
  const subject = body.subject ? String(body.subject).trim().slice(0, 300) : '';

  if (acceptedDedupeKeys.length === 0) {
    const resp = {
      shopId: sid,
      notificationId: null,
      acceptedDedupeKeys: [],
      duplicateDedupeKeys,
    };
    if (idempotencyKey) {
      try {
        await db.AutomationNotification.create({
          shopId: shop._id,
          recipient,
          channel,
          type,
          subject,
          idempotencyKey,
          status: 'noop',
          items: [],
          dedupeKeys: [],
          cachedResponse: resp,
        });
      } catch (err) {
        if (err.code === 11000) {
          const replay = await db.AutomationNotification.findOne({ shopId: shop._id, idempotencyKey }).lean<any>();
          if (replay?.cachedResponse) return replay.cachedResponse;
        }
        throw err;
      }
    }
    return resp;
  }

  const docId = new mongoose.Types.ObjectId();
  const resp = {
    shopId: sid,
    notificationId: String(docId),
    acceptedDedupeKeys,
    duplicateDedupeKeys,
  };

  try {
    await db.AutomationNotification.create({
      _id: docId,
      shopId: shop._id,
      recipient,
      channel,
      type,
      subject,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      status: 'pending',
      items: acceptedItems,
      dedupeKeys: acceptedDedupeKeys,
      cachedResponse: resp,
    });
  } catch (err) {
    if (err.code === 11000) {
      if (idempotencyKey) {
        const replay = await db.AutomationNotification.findOne({ shopId: shop._id, idempotencyKey }).lean<any>();
        if (replay?.cachedResponse) return replay.cachedResponse;
      }
      throw new AutomationError(409, 'DUPLICATE_RESERVATION', 'One or more dedupeKeys were reserved concurrently.');
    }
    throw err;
  }

  return resp;
}

// 6. PATCH /api/automation/v1/shops/:shopId/notifications/:notificationId
async function updateNotificationStatus(shopId, notificationId, body: any = {}) {
  const { shop } = await resolveShopAndOwner(shopId);
  assertValidObjectId(notificationId, 'notificationId');

  const status = String(body?.status || '').trim().toLowerCase();
  if (status !== 'sent' && status !== 'failed') {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'status must be "sent" or "failed".');
  }

  const update = {
    status,
    errorMessage: body.errorMessage ? String(body.errorMessage).slice(0, 1000) : null,
    providerMessageId: body.providerMessageId ? String(body.providerMessageId).slice(0, 200) : null,
    sentAt: status === 'sent' ? (body.sentAt ? new Date(body.sentAt) : new Date()) : null,
  };

  const doc = await db.AutomationNotification.findOneAndUpdate(
    { _id: notificationId, shopId: shop._id },
    { $set: update },
    { new: true }
  ).lean<any>();

  if (!doc) {
    throw new AutomationError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found for this shop.');
  }

  return {
    shopId: String(shop._id),
    notificationId: String(doc._id),
    status: doc.status,
  };
}

// 7. POST /api/automation/v1/shops/:shopId/workflow-runs
async function createWorkflowRun(shopId, body: any = {}) {
  const { shop } = await resolveShopAndOwner(shopId);

  if (!body || typeof body !== 'object') {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object.');
  }

  const workflowName = String(body.workflowName || body.workflow || '').trim();
  if (!workflowName || workflowName.length > 150) {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'workflowName is required (max 150 chars).');
  }

  const status = String(body.status || '').trim().toLowerCase();
  if (!['success', 'partial', 'failed', 'skipped'].includes(status)) {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'status must be one of: success, partial, failed, skipped.');
  }

  const startedAt = body.startedAt ? new Date(body.startedAt) : new Date();
  const finishedAt = body.finishedAt ? new Date(body.finishedAt) : new Date();
  if (Number.isNaN(startedAt.getTime()) || Number.isNaN(finishedAt.getTime())) {
    throw new AutomationError(400, 'VALIDATION_ERROR', 'startedAt and finishedAt must be valid ISO dates.');
  }

  const run = await db.AutomationRun.create({
    shopId: shop._id,
    workflowName,
    executionId: body.executionId ? String(body.executionId).slice(0, 150) : null,
    status,
    startedAt,
    finishedAt,
    summary: body.summary && typeof body.summary === 'object' ? body.summary : {},
    errorMessage: body.errorMessage ? String(body.errorMessage).slice(0, 1000) : null,
  });

  return {
    id: String(run._id),
    shopId: String(shop._id),
    workflowName: run.workflowName,
    status: run.status,
    createdAt: run.createdAt,
  };
}


export { listShops, getInventoryAlerts, getDemandForecasts, getWeeklyReport, reserveNotification, updateNotificationStatus, createWorkflowRun };
