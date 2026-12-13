/**
 * Public API contract (`/api/public/*`, served by the management backend).
 * The shops list, shop and product endpoints were checked against a real backend + MongoDB (see docs/API_INTEGRATION.md).
 * Only fields that are safe to show publicly appear here (never cost price, exact stock, staff, finance data).
 */
export type ShopType = 'Shoes' | 'Clothes';

export interface PublicShop {
  id: string;
  slug: string;
  name: string;
  type: ShopType;
  city: string;
  address?: string;
  phone?: string;
  /** Home-delivery settings the shop owner sets in the management portal. */
  delivery?: ShopDelivery;
}

export interface ShopDelivery {
  enabled: boolean;
  /** Flat delivery charge in Rs. */
  fee: number;
  /** Orders at or above this subtotal ship free (0 = never free). */
  freeAbove: number;
  etaMinDays: number;
  etaMaxDays: number;
  /** Cities the shop delivers to; empty = all cities. */
  cities: string[];
  note: string;
  paymentMethods?: string[];
}

/** One colour option of a product: its own picture and stock flag. */
export interface ProductVariant {
  color: string;
  imageUrl: string;
  inStock: boolean;
  /** Only shown when 5 or fewer are left, else null. */
  stockLeft: number | null;
}

export interface PublicShopList {
  items: PublicShop[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PublicProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  subCategory: string;
  price: number;
  originalPrice: number | null;
  sizes: string[];
  colors: string[];
  imageUrl: string;
  description: string;
  inStock: boolean;
  stockLeft?: number | null;
  /** Colour options; empty for products without per-colour stock. */
  variants?: ProductVariant[];
}

/** `GET /api/public/shops/:slug/products` — paginated like the shops list. */
export interface PublicProductList {
  items: PublicProduct[];
  total: number;
  page: number;
  pageSize: number;
}

/** Cart item stored in browser localStorage. */
export interface CartItem {
  productId: string;
  name: string;
  brand: string;
  price: number;
  originalPrice: number | null;
  imageUrl: string;
  size: string;
  color: string;
  quantity: number;
  shopSlug: string;
  shopName: string;
}

export interface OrderCustomer {
  name: string;
  phone: string;
  address: string;
  city?: string;
  notes?: string;
}

export interface CreateOrderPayload {
  customer: OrderCustomer;
  items: {
    productId: string;
    quantity: number;
    size?: string;
    color?: string;
  }[];
}

export interface PlacedOrderItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  originalPrice: number | null;
  size?: string;
  color?: string;
  lineTotal: number;
}

export interface PlacedOrder {
  orderNumber: string;
  shopName: string;
  shopSlug: string;
  customer: OrderCustomer;
  itemsCount: number;
  items?: PlacedOrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: string;
  status: string;
  estimatedDelivery?: { minDays: number; maxDays: number };
  createdAt: string;
}

export type OrderStatus = 'Pending' | 'Confirmed' | 'Shipped' | 'OutForDelivery' | 'Delivered' | 'Cancelled' | 'Returned';

export interface TrackedDelivery {
  riderName: string;
  riderPhone: string;
  courier: string;
  trackingNumber: string;
  expectedDeliveryDate: string | null;
  dispatchedAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  etaMinDays: number;
  etaMaxDays: number;
}

export interface OrderStatusHistoryItem {
  status: OrderStatus;
  changedAt: string;
  note?: string;
}

export interface TrackedOrderItem {
  name: string;
  brand: string;
  price: number;
  originalPrice: number | null;
  quantity: number;
  size: string;
  color: string;
  imageUrl: string;
  lineTotal: number;
}

export interface TrackedOrder {
  orderNumber: string;
  shopName: string;
  shopSlug: string;
  shopType: ShopType;
  shopPhone?: string;
  status: OrderStatus;
  statusHistory: OrderStatusHistoryItem[];
  customer: OrderCustomer;
  items: TrackedOrderItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: string;
  cancelReason?: string;
  cancelledBy?: string;
  /** True while the shop has not confirmed the order yet. */
  canCancel?: boolean;
  delivery?: TrackedDelivery;
  createdAt: string;
  updatedAt: string;
}
