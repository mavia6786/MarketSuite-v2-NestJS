import { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle2, Circle, Clock, Phone, Search, XCircle, AlertCircle, Bike, RotateCcw } from 'lucide-react';
import { Container } from '@/components/Container';
import { Button } from '@/components/Button';
import { cancelOrder, lookupOrder } from '@/services/publicApi';
import { swatchOf } from '@/utils/colors';
import { formatPKR } from '@/utils/format';
import { usePageMeta } from '@/hooks/usePageMeta';
import type { OrderStatus, TrackedOrder } from '@/types';

const STATUS_STEPS: { status: OrderStatus; label: string; desc: string }[] = [
  { status: 'Pending', label: 'Order Placed', desc: 'Received by merchant' },
  { status: 'Confirmed', label: 'Confirmed', desc: 'Preparing package' },
  { status: 'Shipped', label: 'Dispatched', desc: 'Handed to rider / courier' },
  { status: 'OutForDelivery', label: 'Out for Delivery', desc: 'Rider is on the way to you' },
  { status: 'Delivered', label: 'Delivered', desc: 'Package delivered & COD received' },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  Pending: 'Pending',
  Confirmed: 'Confirmed',
  Shipped: 'Dispatched',
  OutForDelivery: 'Out for Delivery',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
  Returned: 'Returned',
};

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';

function statusStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'Pending':
      return 0;
    case 'Confirmed':
      return 1;
    case 'Shipped':
      return 2;
    case 'OutForDelivery':
      return 3;
    case 'Delivered':
      return 4;
    case 'Cancelled':
    case 'Returned':
      return -1;
    default:
      return 0;
  }
}

export default function TrackOrderPage() {
  usePageMeta('Track your order');
  const [searchParams] = useSearchParams();

  const [orderNumber, setOrderNumber] = useState(searchParams.get('number') || '');
  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    setCancelError(null);
    try {
      // The phone typed in the form (or link) proves the order is theirs, same as the lookup.
      const res = await cancelOrder(order.orderNumber, phone.trim() || order.customer.phone, cancelReason.trim() || undefined);
      setOrder(res);
      setCancelOpen(false);
      setCancelReason('');
    } catch (err: unknown) {
      setCancelError(err && typeof err === 'object' && 'message' in err ? String(err.message) : 'Could not cancel the order.');
    } finally {
      setCancelling(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!orderNumber.trim() || !phone.trim()) {
      setError('Please enter both your Order Number and Phone Number.');
      return;
    }

    setError(null);
    setLoading(true);
    setOrder(null);

    try {
      const res = await lookupOrder(orderNumber.trim(), phone.trim());
      setOrder(res);
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String(err.message)
          : 'Could not find an order matching that number and phone. Please verify and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialNum = searchParams.get('number')?.trim();
    const initialPhone = searchParams.get('phone')?.trim();
    if (!initialNum || !initialPhone) return;

    let cancelled = false;
    lookupOrder(initialNum, initialPhone)
      .then((res) => {
        if (!cancelled) {
          setOrder(res);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg =
            err && typeof err === 'object' && 'message' in err
              ? String(err.message)
              : 'Could not find an order matching that number and phone. Please verify and try again.';
          setError(msg);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const currentIndex = order ? statusStepIndex(order.status) : 0;
  const isCancelled = order?.status === 'Cancelled';
  const isReturned = order?.status === 'Returned';
  const del = order?.delivery;
  const expected = order && !isCancelled && !isReturned && order.status !== 'Delivered' ? fmtDate(del?.expectedDeliveryDate) : '';

  return (
    <Container className="py-8 sm:py-10 max-w-4xl">
      <div className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Track your order</h1>
        <p className="mt-2 text-muted">
          Check live delivery status and details for your online purchase.
        </p>
      </div>

      {/* Search Form */}
      <div className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-7 shadow-sm">
        <form onSubmit={handleSearch} className="grid gap-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-5">
            <label htmlFor="track-number" className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Order Number
            </label>
            <input
              id="track-number"
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="e.g. ORD-00001"
              className="mt-1 w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand font-mono uppercase"
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="track-phone" className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Phone Number
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 0300 1234567"
              className="mt-1 w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          <div className="sm:col-span-3">
            <Button
              type="submit"
              disabled={loading}
              className="w-full justify-center py-2.5 font-semibold"
            >
              {loading ? (
                'Looking up...'
              ) : (
                <>
                  <Search size={16} className="mr-2" aria-hidden="true" />
                  Track Order
                </>
              )}
            </Button>
          </div>
        </form>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-sm text-danger">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Order Status Display */}
      {order && (
        <div className="mt-8 space-y-6">
          {/* Order Header Card */}
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-muted font-semibold">Order Number</span>
                <h2 className="font-mono text-2xl font-bold text-ink">{order.orderNumber}</h2>
                <p className="mt-1 text-sm text-muted">
                  Purchased from{' '}
                  <Link to={`/shop/${order.shopSlug}`} className="font-semibold text-brand hover:underline">
                    {order.shopName}
                  </Link>{' '}
                  on {new Date(order.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-ink">
                  {order.paymentMethod} (Pay on delivery)
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    isCancelled || isReturned
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : order.status === 'Delivered'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-brand/10 text-brand'
                  }`}
                >
                  {STATUS_LABEL[order.status] ?? order.status}
                </span>
              </div>
            </div>

            {/* Tracking Progress Stepper */}
            {isCancelled ? (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
                <XCircle size={22} className="shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <h3 className="font-semibold">Order Cancelled{order.cancelledBy === 'Customer' ? ' by you' : ''}</h3>
                  <p className="mt-1 text-sm">
                    {order.cancelReason || 'This order was cancelled by the merchant.'}
                  </p>
                </div>
              </div>
            ) : isReturned ? (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                <RotateCcw size={22} className="mt-0.5 shrink-0 text-amber-600" />
                <div>
                  <h3 className="font-semibold">Order Returned to the shop</h3>
                  <p className="mt-1 text-sm">
                    {order.cancelReason || 'The parcel could not be delivered and went back to the shop.'}
                    {order.shopPhone ? ` Call the shop on ${order.shopPhone} to arrange it again.` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-8">
                {expected && (
                  <p className="mb-5 text-center text-sm text-muted">
                    Expected delivery: <strong className="text-ink">{expected}</strong>
                  </p>
                )}
                <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-5">
                  {STATUS_STEPS.map((step, idx) => {
                    const isDone = currentIndex >= idx;
                    const isCurrent = currentIndex === idx;

                    return (
                      <div key={step.status} className="flex flex-col items-center text-center">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${
                            isDone
                              ? 'border-brand bg-brand text-white'
                              : 'border-line bg-surface-2 text-muted'
                          } ${isCurrent ? 'ring-4 ring-brand/20' : ''}`}
                        >
                          {isDone ? <CheckCircle2 size={20} /> : <Circle size={16} />}
                        </div>
                        <h4 className={`mt-2 text-sm font-semibold ${isDone ? 'text-ink' : 'text-muted'}`}>
                          {step.label}
                        </h4>
                        <p className="text-xs text-muted max-w-[120px]">{step.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {order.canCancel && (
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
              {!cancelOpen ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted">Changed your mind? You can cancel until the shop confirms your order.</p>
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger hover:bg-danger/10"
                  >
                    Cancel order
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <label htmlFor="cancel-reason" className="block text-sm font-semibold text-ink">Why are you cancelling? (optional)</label>
                  <input
                    id="cancel-reason"
                    type="text"
                    maxLength={300}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Ordered the wrong size"
                    className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                  />
                  {cancelError && <p className="text-sm text-danger">{cancelError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCancel}
                      disabled={cancelling}
                      className="rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {cancelling ? 'Cancelling…' : 'Yes, cancel my order'}
                    </button>
                    <button type="button" onClick={() => setCancelOpen(false)} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold">
                      Keep order
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Details Grid */}
          <div className="grid gap-6 md:grid-cols-12">
            {/* Items */}
            <div className="md:col-span-7 rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-sm">
              <h3 className="font-bold text-lg border-b border-line pb-3">Items in Order</h3>
              <ul className="divide-y divide-line mt-3">
                {order.items.map((it, idx) => (
                  <li key={idx} className="py-3 flex justify-between gap-3 text-sm">
                    {it.imageUrl && (
                      <img src={it.imageUrl} alt="" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-lg border border-line object-cover" />
                    )}
                    <div className="flex-1">
                      <p className="font-semibold text-ink">{it.name}</p>
                      {it.brand && <p className="text-xs text-muted">{it.brand}</p>}
                      <div className="flex gap-2 text-xs text-muted mt-0.5">
                        {it.size && <span>Size: {it.size}</span>}
                        {it.color && (
                          <span className="inline-flex items-center gap-1">
                            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-line" style={{ background: swatchOf(it.color) }} />
                            Colour: {it.color}
                          </span>
                        )}
                        <span>Qty: {it.quantity}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-ink">{formatPKR(it.lineTotal)}</p>
                      <p className="text-xs text-muted">{formatPKR(it.price)} each</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="border-t border-line mt-4 pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-muted">
                  <span>Subtotal</span>
                  <span>{formatPKR(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted">
                  <span>Delivery</span>
                  {order.shippingFee > 0 ? (
                    <span>{formatPKR(order.shippingFee)}</span>
                  ) : (
                    <span className="text-emerald-600 font-medium">FREE</span>
                  )}
                </div>
                <div className="flex justify-between font-bold text-base text-ink pt-1.5 border-t border-line">
                  <span>Total</span>
                  <span className="text-brand">{formatPKR(order.total)}</span>
                </div>
              </div>
            </div>

            {/* Delivery address & Contact */}
            <div className="md:col-span-5 rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h3 className="font-bold text-lg border-b border-line pb-3">Delivery Information</h3>
                <div className="mt-3 text-sm space-y-1">
                  <p className="font-semibold text-ink">{order.customer.name}</p>
                  <p className="text-muted flex items-center gap-1.5">
                    <Phone size={14} /> {order.customer.phone}
                  </p>
                  <p className="text-muted whitespace-pre-line mt-2">{order.customer.address}</p>
                  {order.customer.city && <p className="text-muted">{order.customer.city}</p>}
                </div>
              </div>

              {del && (del.riderName || del.courier || del.trackingNumber) && (
                <div className="border-t border-line pt-3 text-sm">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
                    <Bike size={14} /> Delivered by
                  </h4>
                  <div className="mt-2 space-y-1">
                    {del.courier && <p className="text-ink">{del.courier}</p>}
                    {del.riderName && <p className="font-semibold text-ink">{del.riderName}</p>}
                    {del.riderPhone && (
                      <a href={`tel:${del.riderPhone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1.5 font-semibold text-brand hover:underline">
                        <Phone size={14} /> {del.riderPhone}
                      </a>
                    )}
                    {del.trackingNumber && <p className="text-muted">Tracking #: <span className="font-mono text-ink">{del.trackingNumber}</span></p>}
                  </div>
                </div>
              )}

              {order.shopPhone && (
                <div className="border-t border-line pt-3 text-sm">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">Questions? Call the shop</h4>
                  <a href={`tel:${order.shopPhone.replace(/[^\d+]/g, '')}`} className="mt-1 flex items-center gap-1.5 font-semibold text-brand hover:underline">
                    <Phone size={14} /> {order.shopPhone}
                  </a>
                </div>
              )}

              {order.statusHistory && order.statusHistory.length > 0 && (
                <div className="border-t border-line pt-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">Activity History</h4>
                  <ul className="mt-2 space-y-2 text-xs">
                    {order.statusHistory.map((h, i) => (
                      <li key={i} className="flex items-start gap-2 text-muted">
                        <Clock size={13} className="shrink-0 mt-0.5 text-brand" />
                        <div>
                          <span className="font-semibold text-ink">{STATUS_LABEL[h.status] ?? h.status}</span> —{' '}
                          {new Date(h.changedAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                          {h.note && <p className="text-muted italic mt-0.5">{h.note}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Container>
  );
}
