import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { onlineOrdersApi } from '../../services/onlineOrdersApi';
import { shopApi } from '../../services/miscApi';
import { n0, fmtDateTime, fmtDate, toInputDate } from '../../utils/format';
import { swatchOf } from '../../utils/colors';

// Home delivery (Cash on Delivery) workflow:
//   Pending -> Confirmed -> Shipped (rider / courier) -> Out for delivery -> Delivered (sale is recorded)
//   Pending / Confirmed -> Cancelled      Shipped / Out for delivery -> Returned (parcel came back)
// Cancelled and Returned orders put their stock back automatically.
const FILTERS = ['Active', 'Pending', 'Confirmed', 'Shipped', 'OutForDelivery', 'Delivered', 'Returned', 'Cancelled', 'All'];
const LABEL = { OutForDelivery: 'Out for delivery' };
const label = (s) => LABEL[s] || s;
const BADGE = {
  Pending: 'bg-amber-100 text-amber-800',
  Confirmed: 'bg-blue-100 text-blue-700',
  Shipped: 'bg-indigo-100 text-indigo-700',
  OutForDelivery: 'bg-violet-100 text-violet-700',
  Delivered: 'bg-green-100 text-green-700',
  Cancelled: 'bg-red-100 text-red-700',
  Returned: 'bg-orange-100 text-orange-700',
};
const STEPS = ['Pending', 'Confirmed', 'Shipped', 'OutForDelivery', 'Delivered'];
const COURIERS = ['Own rider', 'TCS', 'Leopards', 'M&P', 'PostEx', 'Trax', 'BlueEx', 'Pakistan Post', 'Other'];

const fld = 'w-full px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:ring-2 focus:ring-indigo-300 bg-white';
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-50';

function StatusBadge({ status }) {
  return <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-md ${BADGE[status] || 'bg-slate-100 text-slate-600'}`}>{label(status)}</span>;
}

// ───────────────────────── delivery settings (owner) ─────────────────────────
function DeliverySettingsCard() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    shopApi.getCurrent().then(({ data }) => {
      const d = data.delivery || {};
      setForm({
        enabled: d.enabled !== false, fee: d.fee ?? 0, freeAbove: d.freeAbove ?? 0, etaMinDays: d.etaMinDays ?? 2, etaMaxDays: d.etaMaxDays ?? 5,
        cities: (d.cities || []).join(', '), note: d.note || '', storefrontEnabled: !!data.storefrontEnabled,
      });
    }).catch(() => {});
  }, []);

  if (!form) return null;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      await shopApi.updateDelivery({
        enabled: form.enabled, fee: Number(form.fee) || 0, freeAbove: Number(form.freeAbove) || 0,
        etaMinDays: Number(form.etaMinDays) || 0, etaMaxDays: Number(form.etaMaxDays) || 0,
        cities: form.cities.split(',').map((c) => c.trim()).filter(Boolean), note: form.note,
      });
      setMsg('Saved. Customers see these settings at checkout.');
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not save.');
    }
    setBusy(false);
  };

  const summary = form.enabled
    ? `Rs ${n0(form.fee)} delivery${Number(form.freeAbove) > 0 ? `, free above Rs ${n0(form.freeAbove)}` : ''} • ${form.etaMinDays}-${form.etaMaxDays} days • ${form.cities.trim() ? form.cities : 'all cities'}`
    : 'Home delivery is OFF (the store does not accept online orders)';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between gap-3 p-4 text-left">
        <div>
          <p className="text-sm font-black text-slate-900">🚚 Delivery settings</p>
          <p className="text-xs text-slate-500 mt-0.5">{summary}{!form.storefrontEnabled && ' • online store is OFF (turn it on from Products)'}</p>
        </div>
        <span className="text-xs font-bold text-indigo-600">{open ? 'Close' : 'Edit'}</span>
      </button>
      {open && (
        <div className="border-t border-slate-100 p-4 grid grid-cols-2 md:grid-cols-6 gap-3">
          <label className="col-span-2 md:col-span-6 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={form.enabled} onChange={set('enabled')} className="w-4 h-4" /> Accept home-delivery (Cash on Delivery) orders
          </label>
          <label className="text-xs font-bold text-slate-600">Delivery fee (Rs)<input type="number" min="0" value={form.fee} onChange={set('fee')} className={fld} /></label>
          <label className="text-xs font-bold text-slate-600">Free delivery above (Rs)<input type="number" min="0" value={form.freeAbove} onChange={set('freeAbove')} className={fld} placeholder="0 = never" /></label>
          <label className="text-xs font-bold text-slate-600">Delivery time from (days)<input type="number" min="0" max="60" value={form.etaMinDays} onChange={set('etaMinDays')} className={fld} /></label>
          <label className="text-xs font-bold text-slate-600">to (days)<input type="number" min="0" max="60" value={form.etaMaxDays} onChange={set('etaMaxDays')} className={fld} /></label>
          <label className="col-span-2 text-xs font-bold text-slate-600">Cities you deliver to <span className="font-normal text-slate-400">(comma separated, empty = all)</span>
            <input value={form.cities} onChange={set('cities')} className={fld} placeholder="Lahore, Karachi, Islamabad" />
          </label>
          <label className="col-span-2 md:col-span-5 text-xs font-bold text-slate-600">Note shown to customers at checkout
            <input value={form.note} onChange={set('note')} maxLength={300} className={fld} placeholder="e.g. Delivery Monday to Saturday. Check the parcel before paying." />
          </label>
          <div className="col-span-2 md:col-span-1 flex items-end">
            <button onClick={save} disabled={busy} className={`${btn} w-full py-2.5 bg-indigo-600 hover:bg-indigo-700`}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
          {msg && <p className="col-span-2 md:col-span-6 text-xs font-semibold text-slate-600">{msg}</p>}
        </div>
      )}
    </div>
  );
}

// ───────────────────────── delivery slip (printable) ─────────────────────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function printSlip(o, shop) {
  const d = o.delivery || {};
  const rows = o.items.map((it) => `<tr><td>${esc(it.name)}</td><td>${esc(it.size || '-')}</td><td>${esc(it.color || '-')}</td><td style="text-align:center">${it.quantity}</td><td style="text-align:right">${n0(it.lineTotal)}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Delivery slip ${esc(o.orderNumber)}</title>
  <style>body{font-family:Arial,sans-serif;font-size:13px;margin:24px;color:#111}h1{font-size:18px;margin:0}table{width:100%;border-collapse:collapse;margin-top:10px}td,th{border:1px solid #ccc;padding:6px;text-align:left}.box{border:2px solid #111;padding:10px;margin-top:12px}.cod{font-size:20px;font-weight:bold}.row{display:flex;justify-content:space-between;gap:16px}</style></head><body>
  <div class="row"><div><h1>${esc(shop?.name || o.shopName)}</h1><div>${esc(shop?.address || '')} ${esc(shop?.city || '')}</div><div>${esc(shop?.phone || '')}</div></div>
  <div style="text-align:right"><b>Order ${esc(o.orderNumber)}</b><div>${esc(fmtDate(o.createdAt))}</div>${d.trackingNumber ? `<div>Tracking: ${esc(d.trackingNumber)}</div>` : ''}</div></div>
  <div class="box"><b>Deliver to:</b> ${esc(o.customer?.name)}<br>${esc(o.customer?.phone)}<br>${esc(o.customer?.address)}${o.customer?.city ? ', ' + esc(o.customer.city) : ''}${o.customer?.notes ? `<br><i>Note: ${esc(o.customer.notes)}</i>` : ''}</div>
  ${d.riderName || d.courier ? `<div style="margin-top:8px"><b>Rider / courier:</b> ${esc([d.courier, d.riderName, d.riderPhone].filter(Boolean).join(' - '))}</div>` : ''}
  <table><thead><tr><th>Item</th><th>Size</th><th>Colour</th><th>Qty</th><th style="text-align:right">Rs</th></tr></thead><tbody>${rows}</tbody></table>
  <div style="text-align:right;margin-top:8px">Subtotal: Rs ${n0(o.subtotal)}<br>Delivery: Rs ${n0(o.shippingFee)}</div>
  <div class="box cod">Collect cash (COD): Rs ${n0(o.total)}</div>
  <p style="margin-top:30px">Received by: ____________________ &nbsp; Signature: ____________________</p>
  <script>window.onload=function(){window.print()}</script></body></html>`;
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) return window.alert('Allow pop-ups to print the delivery slip.');
  w.document.write(html);
  w.document.close();
}

// ───────────────────────── page ─────────────────────────
export default function OnlineOrdersPage() {
  const { can, currentShop } = useAuth();
  const canAct = can('sales.create');
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({});
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind: 'ship'|'edit'|'cancel'|'return'|'deliver', order, form }
  const [dialogErr, setDialogErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const params = { page, pageSize };
      if (statusFilter !== 'All') params.status = statusFilter;
      if (search.trim()) params.q = search.trim();
      const { data } = await onlineOrdersApi.getOrders(params);
      setOrders(data.data?.items || []);
      setTotal(data.data?.total || 0);
      setCounts(data.data?.counts || {});
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = 'Online Orders';
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); load(); }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const refreshView = async (id) => {
    const { data } = await onlineOrdersApi.getOrder(id);
    setView(data.data);
  };

  const move = async (o, status, note, delivery) => {
    setBusy(true);
    setDialogErr('');
    try {
      await onlineOrdersApi.updateStatus(o._id, status, note, delivery);
      setDialog(null);
      await load();
      if (view && view._id === o._id) await refreshView(o._id);
    } catch (err) {
      const m = err.response?.data?.message || err.message || 'Failed to update';
      if (dialog) setDialogErr(m);
      else window.alert(m);
    }
    setBusy(false);
  };

  const saveDeliveryEdit = async () => {
    setBusy(true);
    setDialogErr('');
    try {
      const f = dialog.form;
      await onlineOrdersApi.updateDelivery(dialog.order._id, { ...f, expectedDeliveryDate: f.expectedDeliveryDate || null });
      setDialog(null);
      await load();
      if (view) await refreshView(view._id);
    } catch (err) {
      setDialogErr(err.response?.data?.message || err.message);
    }
    setBusy(false);
  };

  const openShip = (o, kind = 'ship') => {
    const d = o.delivery || {};
    setDialogErr('');
    setDialog({
      kind, order: o,
      form: {
        courier: d.courier || 'Own rider', riderName: d.riderName || '', riderPhone: d.riderPhone || '', trackingNumber: d.trackingNumber || '',
        expectedDeliveryDate: d.expectedDeliveryDate ? toInputDate(d.expectedDeliveryDate) : '',
      },
    });
  };
  const openNote = (o, kind) => { setDialogErr(''); setDialog({ kind, order: o, form: { note: '' } }); };
  const setForm = (k) => (e) => setDialog((d) => ({ ...d, form: { ...d.form, [k]: e.target.value } }));

  // the one main button for each status
  const primary = (o) => {
    if (!canAct) return null;
    switch (o.status) {
      case 'Pending': return { text: 'Confirm', cls: 'bg-blue-600 hover:bg-blue-700', run: () => move(o, 'Confirmed') };
      case 'Confirmed': return { text: 'Dispatch', cls: 'bg-indigo-600 hover:bg-indigo-700', run: () => openShip(o) };
      case 'Shipped': return { text: 'Out for delivery', cls: 'bg-violet-600 hover:bg-violet-700', run: () => move(o, 'OutForDelivery') };
      case 'OutForDelivery': return { text: 'Delivered', cls: 'bg-green-600 hover:bg-green-700', run: () => openNote(o, 'deliver') };
      default: return null;
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const activeCount = ['Pending', 'Confirmed', 'Shipped', 'OutForDelivery'].reduce((s, k) => s + (counts[k] || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">📦 Online Orders & Delivery</h1>
          <p className="text-sm text-slate-500">Orders from your online store. Confirm, dispatch with a rider or courier, and track until the cash is collected.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {['Pending', 'Confirmed', 'Shipped', 'OutForDelivery'].map((s) => (
            <span key={s} className={`text-xs font-bold px-2.5 py-1 rounded-lg ${BADGE[s]}`}>{counts[s] || 0} {label(s)}</span>
          ))}
        </div>
      </div>

      {can('shop.edit') && <DeliverySettingsCard />}

      <div className="flex flex-wrap gap-2 items-center">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order #, name, phone, tracking…" className={`${fld} max-w-xs`} />
        {FILTERS.map((s) => (
          <button key={s} onClick={() => { setStatusFilter(s); setPage(1); }}
            className={`text-xs px-3 py-1.5 rounded-lg border font-semibold ${statusFilter === s ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
            {s === 'Active' ? `Active (${activeCount})` : s === 'All' ? 'All' : `${label(s)} (${counts[s] || 0})`}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-slate-400">Loading orders…</div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center text-slate-400">
            <p className="font-bold">No orders here</p>
            <p className="text-sm mt-1">Orders placed on your online store appear here.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>{['Order #', 'Customer', 'City', 'Items', 'Total (COD)', 'Status', 'Rider / courier', 'Placed', ''].map((h) => <th key={h} className="px-3 py-3 text-left font-bold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => {
                const p = primary(o);
                const d = o.delivery || {};
                return (
                  <tr key={o._id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setView(o)}>
                    <td className="px-3 py-3 font-mono font-bold text-indigo-700">{o.orderNumber}</td>
                    <td className="px-3 py-3"><p className="font-semibold">{o.customer?.name}</p><p className="text-xs text-slate-500">{o.customer?.phone}</p></td>
                    <td className="px-3 py-3 text-slate-600">{o.customer?.city || '-'}</td>
                    <td className="px-3 py-3 text-center">{o.items?.reduce((a, i) => a + i.quantity, 0)}</td>
                    <td className="px-3 py-3 font-bold">Rs {n0(o.total)}{o.shippingFee > 0 && <p className="text-[10px] font-normal text-slate-400">incl. Rs {n0(o.shippingFee)} delivery</p>}</td>
                    <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                    <td className="px-3 py-3 text-xs text-slate-600">{[d.courier, d.riderName].filter(Boolean).join(' • ') || '-'}{d.trackingNumber && <p className="text-[10px] text-slate-400">#{d.trackingNumber}</p>}</td>
                    <td className="px-3 py-3 text-xs text-slate-400">{fmtDateTime(o.createdAt)}</td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      {p && <button disabled={busy} onClick={p.run} className={`${btn} ${p.cls}`}>{p.text}</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-3 text-sm">
          <button disabled={page <= 1} onClick={() => setPage((x) => x - 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40">← Previous</button>
          <span className="text-slate-500">Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((x) => x + 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40">Next →</button>
        </div>
      )}

      {/* ── order detail ── */}
      {view && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setView(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Order {view.orderNumber}</h3>
                <p className="text-xs text-slate-400">{fmtDateTime(view.createdAt)} • Cash on Delivery</p>
              </div>
              <div className="flex items-center gap-2"><StatusBadge status={view.status} /><button onClick={() => setView(null)} className="text-2xl text-slate-400 leading-none">×</button></div>
            </div>

            {!['Cancelled', 'Returned'].includes(view.status) ? (
              <div className="flex items-center gap-1 mt-4">
                {STEPS.map((s, i) => {
                  const done = STEPS.indexOf(view.status) >= i;
                  return (
                    <div key={s} className="flex-1">
                      <div className={`h-1.5 rounded-full ${done ? 'bg-green-500' : 'bg-slate-200'}`} />
                      <p className={`text-[10px] mt-1 font-semibold ${done ? 'text-green-700' : 'text-slate-400'}`}>{label(s)}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className={`mt-4 rounded-xl p-3 text-sm ${view.status === 'Cancelled' ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-700'}`}>
                <b>{view.status === 'Cancelled' ? `Cancelled${view.cancelledBy ? ` by ${view.cancelledBy === 'Customer' ? 'the customer' : 'the shop'}` : ''}` : 'Returned to shop'}</b>
                {' — '}{view.status === 'Cancelled' ? view.cancelReason : view.delivery?.failedReason}. Stock was put back.
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-3 mt-4">
              <div className="bg-slate-50 rounded-xl p-3 text-sm">
                <p className="text-[11px] font-bold uppercase text-slate-400 mb-1">Deliver to</p>
                <p className="font-bold">{view.customer?.name}</p>
                <p className="text-slate-600">📞 <a className="underline" href={`tel:${view.customer?.phone}`}>{view.customer?.phone}</a></p>
                <p className="text-slate-600">📍 {view.customer?.address}{view.customer?.city ? `, ${view.customer.city}` : ''}</p>
                {view.customer?.notes && <p className="text-xs italic text-slate-500 mt-1">Note: {view.customer.notes}</p>}
              </div>
              <div className="bg-slate-50 rounded-xl p-3 text-sm">
                <p className="text-[11px] font-bold uppercase text-slate-400 mb-1">Delivery</p>
                {(() => {
                  const d = view.delivery || {};
                  return (
                    <>
                      <p>Rider / courier: <b>{[d.courier, d.riderName].filter(Boolean).join(' • ') || 'not assigned'}</b></p>
                      {d.riderPhone && <p>Rider phone: <a className="underline" href={`tel:${d.riderPhone}`}>{d.riderPhone}</a></p>}
                      {d.trackingNumber && <p>Tracking #: <b>{d.trackingNumber}</b></p>}
                      {d.expectedDeliveryDate && <p>Expected by: <b>{fmtDate(d.expectedDeliveryDate)}</b></p>}
                      {d.dispatchedAt && <p className="text-xs text-slate-500">Dispatched {fmtDateTime(d.dispatchedAt)}</p>}
                      {d.attempts > 0 && <p className="text-xs text-slate-500">Delivery attempts: {d.attempts}</p>}
                      {d.deliveredAt && <p className="text-xs text-green-700 font-semibold">Delivered {fmtDateTime(d.deliveredAt)} • cash Rs {n0(d.codAmount)} collected</p>}
                      {canAct && ['Shipped', 'OutForDelivery'].includes(view.status) && (
                        <button onClick={() => openShip(view, 'edit')} className="mt-2 text-xs font-bold text-indigo-600">Change rider / tracking</button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase text-slate-400 mb-1">Items</p>
              {(view.items || []).map((it, i) => (
                <div key={i} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
                  {it.imageUrl ? <img src={it.imageUrl} alt="" className="w-11 h-11 rounded-lg object-cover bg-slate-100" /> : <div className="w-11 h-11 rounded-lg bg-slate-100" />}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{it.name}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      Qty {it.quantity}{it.size && ` • Size ${it.size}`}
                      {it.color && <> • <span className="w-3 h-3 rounded-full border border-slate-300 inline-block" style={{ background: swatchOf(it.color) }} />{it.color}</>}
                    </p>
                  </div>
                  <p className="font-bold text-sm">Rs {n0(it.lineTotal)}</p>
                </div>
              ))}
              <div className="bg-slate-50 rounded-xl p-3 mt-2 text-sm space-y-1">
                <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>Rs {n0(view.subtotal)}</span></div>
                <div className="flex justify-between text-slate-600"><span>Delivery</span><span>{view.shippingFee > 0 ? `Rs ${n0(view.shippingFee)}` : <span className="text-green-600 font-semibold">FREE</span>}</span></div>
                <div className="flex justify-between font-black text-base border-t border-slate-200 pt-1"><span>Cash to collect</span><span>Rs {n0(view.total)}</span></div>
              </div>
            </div>

            {view.status === 'Delivered' && view.invoiceNumber && (
              <p className="mt-3 text-sm bg-green-50 text-green-800 rounded-xl p-3">✅ Recorded in Sales History as invoice <b>{view.invoiceNumber}</b>.</p>
            )}

            {view.statusHistory?.length > 0 && (
              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase text-slate-400 mb-1">Activity</p>
                {[...view.statusHistory].reverse().map((h, i) => (
                  <p key={i} className="text-xs text-slate-600 py-0.5">
                    <b className="text-indigo-700">{label(h.status)}</b> • {fmtDateTime(h.changedAt)}{h.changedBy && ` • ${h.changedBy}`}{h.note && <span className="text-slate-400"> — {h.note}</span>}
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-slate-100">
              {(() => { const p = primary(view); return p && <button disabled={busy} onClick={p.run} className={`${btn} ${p.cls} px-4 py-2`}>{p.text}</button>; })()}
              {canAct && view.status === 'Shipped' && <button onClick={() => openNote(view, 'deliver')} className={`${btn} bg-green-600 hover:bg-green-700 px-4 py-2`}>Delivered</button>}
              {canAct && ['Shipped', 'OutForDelivery'].includes(view.status) && (
                <button onClick={() => openNote(view, 'return')} className={`${btn} bg-orange-500 hover:bg-orange-600 px-4 py-2`}>Returned / failed</button>
              )}
              {canAct && ['Pending', 'Confirmed'].includes(view.status) && (
                <button onClick={() => openNote(view, 'cancel')} className={`${btn} bg-red-500 hover:bg-red-600 px-4 py-2`}>Cancel order</button>
              )}
              {view.status !== 'Cancelled' && (
                <button onClick={() => printSlip(view, currentShop)} className="ml-auto px-4 py-2 rounded-lg text-xs font-bold border border-slate-300 text-slate-700 hover:bg-slate-50">🖨 Delivery slip</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── action dialogs ── */}
      {dialog && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setDialog(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {(dialog.kind === 'ship' || dialog.kind === 'edit') && (
              <>
                <h3 className="text-lg font-black">{dialog.kind === 'ship' ? `Dispatch ${dialog.order.orderNumber}` : 'Change rider / tracking'}</h3>
                <p className="text-xs text-slate-500 mb-3">The customer sees the rider name, phone and tracking number on the Track Order page.</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="col-span-2 text-xs font-bold text-slate-600">Sent with
                    <select value={dialog.form.courier} onChange={setForm('courier')} className={fld}>{COURIERS.map((c) => <option key={c}>{c}</option>)}</select>
                  </label>
                  <label className="text-xs font-bold text-slate-600">Rider name<input value={dialog.form.riderName} onChange={setForm('riderName')} className={fld} maxLength={100} /></label>
                  <label className="text-xs font-bold text-slate-600">Rider phone<input value={dialog.form.riderPhone} onChange={setForm('riderPhone')} className={fld} placeholder="03XX-XXXXXXX" maxLength={30} /></label>
                  <label className="text-xs font-bold text-slate-600">Tracking / CN number<input value={dialog.form.trackingNumber} onChange={setForm('trackingNumber')} className={fld} maxLength={100} /></label>
                  <label className="text-xs font-bold text-slate-600">Expected delivery<input type="date" value={dialog.form.expectedDeliveryDate} onChange={setForm('expectedDeliveryDate')} className={fld} /></label>
                </div>
              </>
            )}
            {dialog.kind === 'deliver' && (
              <>
                <h3 className="text-lg font-black">Mark {dialog.order.orderNumber} delivered?</h3>
                <p className="text-sm text-slate-600 mt-2">Confirm the rider collected <b>Rs {n0(dialog.order.total)}</b> cash. The order will be added to Sales History.</p>
              </>
            )}
            {(dialog.kind === 'cancel' || dialog.kind === 'return') && (
              <>
                <h3 className="text-lg font-black">{dialog.kind === 'cancel' ? `Cancel ${dialog.order.orderNumber}?` : `Parcel ${dialog.order.orderNumber} came back?`}</h3>
                <p className="text-sm text-slate-600 mt-1 mb-3">The items go back into stock (same colours).</p>
                <label className="text-xs font-bold text-slate-600">Reason
                  <input value={dialog.form.note} onChange={setForm('note')} className={fld} maxLength={300}
                    placeholder={dialog.kind === 'cancel' ? 'e.g. Customer not answering calls' : 'e.g. Customer refused / wrong address'} />
                </label>
              </>
            )}
            {dialogErr && <p className="mt-3 text-sm text-red-600 bg-red-50 rounded-lg p-2">{dialogErr}</p>}
            <div className="flex gap-2 mt-5">
              <button onClick={() => setDialog(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-sm text-slate-600">Back</button>
              <button disabled={busy} className={`flex-1 py-2.5 rounded-xl font-bold text-sm text-white disabled:opacity-50 ${dialog.kind === 'cancel' ? 'bg-red-500' : dialog.kind === 'return' ? 'bg-orange-500' : dialog.kind === 'deliver' ? 'bg-green-600' : 'bg-indigo-600'}`}
                onClick={() => {
                  const f = dialog.form;
                  if (dialog.kind === 'ship') return move(dialog.order, 'Shipped', '', { ...f, expectedDeliveryDate: f.expectedDeliveryDate || null });
                  if (dialog.kind === 'edit') return saveDeliveryEdit();
                  if (dialog.kind === 'deliver') return move(dialog.order, 'Delivered');
                  if (dialog.kind === 'cancel') return move(dialog.order, 'Cancelled', f.note || 'Cancelled by shop');
                  return move(dialog.order, 'Returned', f.note || 'Delivery failed');
                }}>
                {busy ? 'Saving…' : dialog.kind === 'ship' ? 'Dispatch' : dialog.kind === 'edit' ? 'Save' : dialog.kind === 'deliver' ? 'Yes, delivered' : dialog.kind === 'cancel' ? 'Cancel order' : 'Mark returned'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
