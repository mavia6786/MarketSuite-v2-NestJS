// Home delivery rules shared by the public checkout, order tracking and the portal's Online Orders page.
import { badRequest } from '../../common/http-error';

export interface DeliverySettings {
  enabled: boolean;
  fee: number;
  freeAbove: number;
  etaMinDays: number;
  etaMaxDays: number;
  cities: string[];
  note: string;
}

export const DEFAULT_DELIVERY: DeliverySettings = { enabled: true, fee: 0, freeAbove: 0, etaMinDays: 2, etaMaxDays: 5, cities: [], note: '' };

/** Shop's delivery settings with defaults filled in (older shops have none saved). */
export function deliveryOf(shop: any): DeliverySettings {
  const d = shop?.delivery ? (shop.delivery.toObject ? shop.delivery.toObject() : shop.delivery) : {};
  return { ...DEFAULT_DELIVERY, ...d, cities: Array.isArray(d.cities) ? d.cities : [] };
}

/** Flat fee, free when the subtotal reaches freeAbove (if set). */
export function shippingFeeFor(d: DeliverySettings, subtotal: number): number {
  if (d.freeAbove > 0 && subtotal >= d.freeAbove) return 0;
  return Math.max(0, d.fee || 0);
}

/** Empty city list = delivers everywhere. Comparison ignores case and extra spaces. */
export function citiesServed(d: DeliverySettings, city: string): boolean {
  if (!d.cities.length) return true;
  const k = String(city || '').trim().toLowerCase();
  return d.cities.some((c) => c.trim().toLowerCase() === k);
}

/** Main delivery chain. Cancel is allowed before dispatch, Return after dispatch. */
export const FLOW = ['Pending', 'Confirmed', 'Shipped', 'OutForDelivery', 'Delivered'];
export const TERMINAL = ['Delivered', 'Cancelled', 'Returned'];

export function assertTransition(from: string, to: string) {
  if (TERMINAL.includes(from)) throw badRequest(`This order is already ${from === 'OutForDelivery' ? 'out for delivery' : from.toLowerCase()} and cannot be changed.`, 'INVALID_TRANSITION');
  if (to === 'Cancelled') {
    if (!['Pending', 'Confirmed'].includes(from)) throw badRequest('An order that has been dispatched cannot be cancelled. Mark it as Returned instead.', 'INVALID_TRANSITION');
    return;
  }
  if (to === 'Returned') {
    if (!['Shipped', 'OutForDelivery'].includes(from)) throw badRequest('Only a dispatched order can be marked as Returned. Cancel it instead.', 'INVALID_TRANSITION');
    return;
  }
  if (FLOW.indexOf(to) <= FLOW.indexOf(from)) throw badRequest(`An order cannot move back from ${from} to ${to}.`, 'INVALID_TRANSITION');
}

const DELIVERY_TEXT: Record<string, number> = { riderName: 100, riderPhone: 30, courier: 100, trackingNumber: 100, failedReason: 500 };

/** Validates the rider / courier fields the shop may edit. Returns only the fields that were sent. */
export function parseDeliveryPatch(raw: any): Record<string, any> {
  if (raw == null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw badRequest('delivery must be an object.', 'VALIDATION');
  const out: Record<string, any> = {};
  for (const [k, max] of Object.entries(DELIVERY_TEXT)) {
    if (raw[k] === undefined) continue;
    if (raw[k] !== null && typeof raw[k] !== 'string') throw badRequest(`${k} must be text.`, 'VALIDATION');
    const v = String(raw[k] || '').trim();
    if (v.length > max) throw badRequest(`${k} is too long (max ${max} characters).`, 'VALIDATION');
    out[k] = v;
  }
  if (out.riderPhone && !/^\+?[\d\s\-()]{7,20}$/.test(out.riderPhone)) throw badRequest('Rider phone number is not valid.', 'VALIDATION');
  if (raw.expectedDeliveryDate !== undefined) {
    if (raw.expectedDeliveryDate === null || raw.expectedDeliveryDate === '') out.expectedDeliveryDate = null;
    else {
      const d = new Date(raw.expectedDeliveryDate);
      if (Number.isNaN(d.getTime())) throw badRequest('expectedDeliveryDate must be a valid date.', 'VALIDATION');
      out.expectedDeliveryDate = d;
    }
  }
  if (raw.attempts !== undefined) {
    const n = Number(raw.attempts);
    if (!Number.isInteger(n) || n < 0 || n > 20) throw badRequest('attempts must be a whole number between 0 and 20.', 'VALIDATION');
    out.attempts = n;
  }
  return out;
}

export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86400000);
