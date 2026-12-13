/** Pure helpers that shape shop data for the Python ML forecasting service (unit-tested). */
import { AppError } from '../../common/http-error';

export function normalizeProduct(product: any, vertical: 'Shoes' | 'Clothes') {
  const isClothes = vertical === 'Clothes';
  const unitPrice = isClothes
    ? Number(product.effectivePrice ?? (product.discountedPrice && product.discountedPrice > 0 && product.discountedPrice < product.sellingPrice ? product.discountedPrice : product.sellingPrice) ?? 0)
    : Number(product.price ?? 0);
  const originalPrice = isClothes
    ? (product.discountedPrice && product.discountedPrice > 0 ? Number(product.sellingPrice ?? 0) : null)
    : (product.originalPrice != null ? Number(product.originalPrice) : null);
  return {
    id: String(product._id),
    name: product.name,
    brand: product.brand || '',
    category: product.category || 'General',
    subCategory: product.subCategory || '',
    vertical,
    unitPrice: Math.max(0, unitPrice),
    originalPrice,
    costPrice: Math.max(0, Number(product.costPrice || 0)),
    stockQuantity: Math.max(0, Math.trunc(Number(product.stockQuantity || 0))),
    lowStockThreshold: Math.max(0, Math.trunc(Number(product.lowStockThreshold ?? 5))),
    createdAt: product.createdAt ? new Date(product.createdAt).toISOString() : null,
    season: product.season || null,
    gender: product.gender || null,
  };
}

export function normalizeSale(sale: any) {
  const items = (sale.items || [])
    .filter((it: any) => it.productId && Number(it.quantity) > 0)
    .map((it: any) => ({ productId: String(it.productId), quantity: Math.trunc(Number(it.quantity)), unitPrice: Math.max(0, Number(it.unitPrice || 0)) }));
  if (!items.length) return null;
  return { saleDate: new Date(sale.saleDate || sale.createdAt || Date.now()).toISOString(), items };
}

export function buildMlPayload(shop: any, products: any[], sales: any[], supplierOrders: any[], { horizonDays, leadTimeDays }: { horizonDays: number; leadTimeDays: number }) {
  const vertical = shop.type === 'Clothes' ? 'Clothes' : 'Shoes';
  const activeProductIds = new Set(products.map((p) => String(p._id)));
  const incomingOrders: { productId: string; quantity: number }[] = [];
  for (const order of supplierOrders || []) {
    for (const item of order.items || []) {
      if (item.productId && activeProductIds.has(String(item.productId)) && Number(item.quantity) > 0) {
        incomingOrders.push({ productId: String(item.productId), quantity: Math.trunc(Number(item.quantity)) });
      }
    }
  }
  return {
    shopId: String(shop._id),
    shopName: shop.name || '',
    shopType: vertical,
    horizonDays,
    leadTimeDays,
    products: products.map((p) => normalizeProduct(p, vertical)),
    sales: sales.map(normalizeSale).filter(Boolean),
    incomingOrders,
  };
}

export function resolveRequestedVertical(shop: any, requestedVertical?: string): 'Shoes' | 'Clothes' {
  const shopVertical = shop.type === 'Clothes' ? 'Clothes' : 'Shoes';
  const req = String(requestedVertical || '').trim().toLowerCase();
  if (!req || req === 'all' || req === shopVertical.toLowerCase()) return shopVertical;
  throw new AppError(403, `Shop-scoped isolation: your shop is a ${shopVertical} store and cannot access ${requestedVertical} store data.`, 'SHOP_TYPE_MISMATCH');
}
