// Builds the printable HTML invoice for a clothing sale. Every value is HTML-escaped.
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const money = (n: unknown) => Math.round(Number(n) || 0).toLocaleString('en-US');
const fmtDate = (d: unknown) => new Date(d as any).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtTime = (d: unknown) => new Date(d as any).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

export function buildBillHtml(sale: any, shop: { name?: string; address?: string; city?: string; phone?: string } = {}): string {
  const shopName = shop.name || 'Clothing Store';
  const shopAddress = [shop.address, shop.city].filter(Boolean).join(', ');
  let h = "<!DOCTYPE html><html><head><meta charset='utf-8'>";
  h += `<title>Invoice ${esc(sale.invoiceNumber)}</title><style>`;
  h += 'body{font-family:Arial,sans-serif;margin:0;padding:24px;color:#1e293b;font-size:13px}';
  h += '.header{text-align:center;margin-bottom:24px;border-bottom:2px solid #f43f5e;padding-bottom:16px}';
  h += '.header h1{color:#f43f5e;margin:0 0 4px 0;font-size:22px}.header p{margin:2px 0;color:#64748b;font-size:12px}';
  h += '.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px}';
  h += '.info-box{background:#f8fafc;border-radius:8px;padding:10px 14px}';
  h += '.info-box label{font-size:10px;text-transform:uppercase;color:#94a3b8;font-weight:bold}.info-box p{margin:2px 0 0 0;font-weight:bold}';
  h += 'table{width:100%;border-collapse:collapse;margin-bottom:12px}thead tr{background:#f43f5e;color:white}';
  h += 'thead th{padding:8px;text-align:left;font-size:11px}td{padding:6px 8px;border-bottom:1px solid #f1f5f9}';
  h += '.total-row td{font-size:16px;font-weight:bold;color:#f43f5e;border-bottom:none}';
  h += '.footer{text-align:center;margin-top:24px;color:#94a3b8;font-size:11px;border-top:1px solid #e2e8f0;padding-top:12px}';
  h += '@media print{body{padding:12px}}</style></head><body>';
  h += `<div class='header'><h1>&#128085; ${esc(shopName)}</h1>`;
  if (shopAddress) h += `<p>${esc(shopAddress)}</p>`;
  if (shop.phone) h += `<p>${esc(shop.phone)}</p>`;
  h += `<p style='font-size:18px;font-weight:bold;color:#1e293b;margin:8px 0 0 0'>Invoice: ${esc(sale.invoiceNumber)}</p></div>`;
  h += `<div class='info-grid'><div class='info-box'><label>Customer</label><p>${esc(sale.customerName || 'Walk-in Customer')}</p>`;
  if (sale.customerPhone) h += `<p style='font-weight:normal;color:#64748b;font-size:12px'>${esc(sale.customerPhone)}</p>`;
  h += `</div><div class='info-box'><label>Date &amp; Time</label><p>${fmtDate(sale.saleDate)}</p>`;
  h += `<p style='font-weight:normal;color:#64748b;font-size:12px'>${fmtTime(sale.saleDate)}</p></div>`;
  h += `<div class='info-box'><label>Payment Method</label><p>${esc(sale.paymentMethod)}</p></div>`;
  h += `<div class='info-box'><label>Status</label><p>${esc(sale.status)}</p>`;
  if (sale.salesmanName) h += `<p style='font-weight:normal;color:#64748b;font-size:12px'>By: ${esc(sale.salesmanName)}</p>`;
  h += '</div></div>';
  h += "<table><thead><tr><th>Item</th><th>Colour</th><th>Size</th><th>Qty</th><th style='text-align:right'>Unit Price</th><th style='text-align:right'>Total</th></tr></thead><tbody>";
  for (const item of sale.items || []) {
    h += `<tr><td>${esc(item.productName)}</td><td>${esc(item.color || '-')}</td><td>${esc(item.size || '-')}</td>`;
    h += `<td style='text-align:center'>${esc(item.quantity)}</td><td style='text-align:right'>Rs. ${money(item.unitPrice)}</td>`;
    h += `<td style='text-align:right;font-weight:bold'>Rs. ${money(item.lineTotal)}</td></tr>`;
  }
  h += `<tr><td colspan='5' style='text-align:right;color:#64748b'>Subtotal</td><td style='text-align:right'>Rs. ${money(sale.subTotal)}</td></tr>`;
  if (sale.discountAmount > 0) {
    h += `<tr><td colspan='5' style='text-align:right;color:#16a34a'>Discount</td><td style='text-align:right;color:#16a34a'>-Rs. ${money(sale.discountAmount)}</td></tr>`;
  }
  h += `<tr class='total-row'><td colspan='5' style='text-align:right;padding:10px 8px'>TOTAL</td><td style='text-align:right;padding:10px 8px'>Rs. ${money(sale.totalAmount)}</td></tr>`;
  h += "</tbody></table><div class='footer'>Thank you for shopping with us! &#128591;</div>";
  h += '<script>window.onload=function(){window.print();}</script></body></html>';
  return h;
}
