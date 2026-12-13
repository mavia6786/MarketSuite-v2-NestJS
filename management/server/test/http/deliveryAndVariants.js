/* Colour variants + home-delivery workflow, end to end over HTTP.
 * Usage: BASE=http://localhost:5000 node test/http/deliveryAndVariants.js   (running, SEEDED server, throw-away database)
 * Covers: per-colour stock & picture on products, POS bill asks the colour and takes that colour's stock, refunds put it
 * back, Store shows colours with their own picture, checkout takes the chosen colour, delivery fee / free-above / cities,
 * order workflow Pending -> Confirmed -> Shipped (rider) -> OutForDelivery -> Delivered (sale created), customer cancel,
 * Returned puts stock back, illegal moves are refused, supplier delivery goes into a colour. */
const BASE = process.env.BASE || 'http://localhost:5000';
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `  -> ${detail}` : ''}`); };
async function call(method, path, token, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch { /* empty */ }
  return { status: r.status, data };
}
const login = async (email, password) => (await call('POST', '/api/auth/login', null, { email, password })).data?.token;
const IMG = (c) => `https://example.com/${c}.jpg`;
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const variantOf = (p, color) => (p.variants || []).find((v) => v.color === color);

(async () => {
  const O = await login('admin@stepup.pk', 'Admin@123');
  const CO = await login('admin@stylehub.pk', 'Admin@123');
  check('owners log in', !!O && !!CO);

  // ---------- product with colours ----------
  const bad1 = await call('POST', '/api/shoes/products', O, { name: 'Bad', price: 100, variants: [{ color: 'Red', stockQuantity: 1 }, { color: 'red', stockQuantity: 1 }] });
  check('duplicate colour names rejected (400)', bad1.status === 400, bad1.data?.message);
  const bad2 = await call('POST', '/api/shoes/products', O, { name: 'Bad', price: 100, variants: [{ color: 'Red', stockQuantity: -2 }] });
  check('negative colour stock rejected (400)', bad2.status === 400);
  const bad3 = await call('POST', '/api/shoes/products', O, { name: 'Bad', price: 100, variants: [{ color: 'Red', imageUrl: 'javascript:alert(1)', stockQuantity: 1 }] });
  check('unsafe colour picture rejected (400)', bad3.status === 400);

  const created = await call('POST', '/api/shoes/products', O, {
    name: 'Colour Runner', brand: 'Test', category: 'Men', price: 5000, costPrice: 3000, sizesJson: '40,41,42',
    variants: [{ color: 'Yellow', imageUrl: IMG('yellow'), stockQuantity: 5 }, { color: 'Blue', imageUrl: PIXEL, stockQuantity: 4 }, { color: 'Red', imageUrl: IMG('red'), stockQuantity: 3 }],
  });
  const P = created.data;
  check('create with 3 colours -> 201', created.status === 201, JSON.stringify(created.data));
  check('total stock = sum of colours (5+4+3=12)', P.stockQuantity === 12);
  check('colour list + main picture derived from colours', P.colorsJson === 'Yellow,Blue,Red' && P.imageUrl === IMG('yellow'));
  check('uploaded (data:) picture kept for a colour', variantOf(P, 'Blue')?.imageUrl === PIXEL);

  // ---------- POS bill asks which colour ----------
  const noColour = await call('POST', '/api/shoes/sales', O, { cartItems: [{ productId: P._id, quantity: 1, unitPrice: 5000, size: '41' }] });
  check('POS sale without colour -> 400 COLOR_REQUIRED', noColour.status === 400 && noColour.data?.code === 'COLOR_REQUIRED', JSON.stringify(noColour.data));
  const tooMany = await call('POST', '/api/shoes/sales', O, { cartItems: [{ productId: P._id, quantity: 4, unitPrice: 5000, color: 'Red' }] });
  check('POS sale above that colour stock -> 400 (Red has 3)', tooMany.status === 400 && tooMany.data?.code === 'INSUFFICIENT_STOCK');
  const sale = await call('POST', '/api/shoes/sales', O, { cartItems: [{ productId: P._id, quantity: 2, unitPrice: 5000, color: 'yellow', size: '41' }, { productId: P._id, quantity: 1, unitPrice: 5000, color: 'Red', size: '42' }] });
  check('POS sale with two colours of the same shoe -> 201', sale.status === 201, JSON.stringify(sale.data));
  check('bill lines keep the sold colour (canonical name)', sale.data?.items?.map((i) => i.color).join() === 'Yellow,Red');
  let p = (await call('GET', `/api/shoes/products/${P._id}`, O)).data;
  check('stock taken from those colours: Yellow 5->3, Red 3->2, Blue untouched, total 12->9', variantOf(p, 'Yellow').stockQuantity === 3 && variantOf(p, 'Red').stockQuantity === 2 && variantOf(p, 'Blue').stockQuantity === 4 && p.stockQuantity === 9);
  const ref = await call('POST', `/api/shoes/sales/${sale.data._id}/refund`, O);
  p = (await call('GET', `/api/shoes/products/${P._id}`, O)).data;
  check('refund puts stock back into the same colours', ref.status === 200 && variantOf(p, 'Yellow').stockQuantity === 5 && variantOf(p, 'Red').stockQuantity === 3 && p.stockQuantity === 12);

  // ---------- stock screen per colour ----------
  check('stock correction without colour -> 400 COLOR_REQUIRED', (await call('PATCH', `/api/shoes/products/${P._id}/stock`, O, { quantity: 9 })).data?.code === 'COLOR_REQUIRED');
  const st = await call('PATCH', `/api/shoes/products/${P._id}/stock`, O, { quantity: 6, color: 'Blue' });
  check('stock correction for Blue: 4->6, total 12->14', st.status === 200 && variantOf(st.data, 'Blue').stockQuantity === 6 && st.data.stockQuantity === 14);
  const put = await call('PUT', `/api/shoes/products/${P._id}`, O, { name: 'Colour Runner', stockQuantity: 999 });
  check('editing a coloured product cannot overwrite the total stock', put.status === 200 && put.data.stockQuantity === 14);

  // ---------- supplier delivery into a colour ----------
  const sup = await call('POST', '/api/suppliers', O, { companyName: `Colour Supplier ${Date.now()}`, phone: '04200000000' });
  const po = await call('POST', '/api/suppliers/orders', O, { supplierId: sup.data._id, items: [{ productId: P._id, productName: P.name, color: 'Red', quantity: 5, unitCost: 3000 }] });
  check('purchase order with a colour line -> 201', po.status === 201 && po.data.items?.[0]?.color === 'Red', JSON.stringify(po.data));
  const rec = await call('POST', `/api/suppliers/orders/${po.data._id}/receive`, O);
  p = (await call('GET', `/api/shoes/products/${P._id}`, O)).data;
  check('receiving it adds to Red only (3->8), total 14->19', rec.status === 200 && variantOf(p, 'Red').stockQuantity === 8 && p.stockQuantity === 19);

  // ---------- Store: colours with their own picture ----------
  const sf = await call('PATCH', '/api/shop/current/storefront', O, { storefrontEnabled: true });
  const slug = sf.data?.slug || sf.data?.shop?.slug || (await call('GET', '/api/shop/current', O)).data?.slug;
  check('storefront on, shop has a slug', !!slug, JSON.stringify(sf.data));
  const del = await call('PATCH', '/api/shop/current/delivery', O, { enabled: true, fee: 250, freeAbove: 12000, etaMinDays: 2, etaMaxDays: 4, cities: ['Lahore', 'Karachi'], note: 'COD only' });
  check('owner saves delivery settings', del.status === 200, JSON.stringify(del.data));
  check('bad delivery settings rejected (max days < min days)', (await call('PATCH', '/api/shop/current/delivery', O, { etaMinDays: 5, etaMaxDays: 2 })).status === 400);
  const shop = (await call('GET', `/api/public/shops/${slug}`)).data?.data;
  check('Store sees delivery fee / free-above / ETA / cities', shop?.delivery?.fee === 250 && shop.delivery.freeAbove === 12000 && shop.delivery.etaMaxDays === 4 && shop.delivery.cities.join() === 'Lahore,Karachi');
  const pub = (await call('GET', `/api/public/shops/${slug}/products/${P._id}`)).data?.data;
  check('Store product lists the colours, each with its own picture', pub?.colors?.join() === 'Yellow,Blue,Red' && variantOf(pub, 'Red')?.imageUrl === IMG('red') && variantOf(pub, 'Blue')?.imageUrl === PIXEL, JSON.stringify(pub?.variants));
  check('Store never shows exact stock numbers per colour (only inStock / low-stock hint)', pub.variants.every((v) => typeof v.inStock === 'boolean' && !('stockQuantity' in v)));
  check('Store search finds by colour', (await call('GET', `/api/public/shops/${slug}/products?q=yellow`)).data.data.items.some((x) => x.id === P._id));

  // ---------- checkout ----------
  const customer = { name: 'Ali Test', phone: '0300 1234567', address: 'House 1, Street 2, Model Town', city: 'Lahore' };
  const order = (items, c = customer) => call('POST', `/api/public/shops/${slug}/orders`, null, { customer: c, items });
  const oc = await order([{ productId: P._id, quantity: 1 }]);
  check('checkout without colour -> 400 COLOR_REQUIRED', oc.status === 400 && oc.data?.code === 'COLOR_REQUIRED');
  const ocity = await order([{ productId: P._id, quantity: 1, color: 'Red' }], { ...customer, city: 'Quetta' });
  check('city not delivered to -> 400 CITY_NOT_SERVED', ocity.status === 400 && ocity.data?.code === 'CITY_NOT_SERVED');
  const o1 = await order([{ productId: P._id, quantity: 2, color: 'Blue', size: '41', price: 1 }]);
  check('checkout Blue x2 -> 201, server price used (client price ignored)', o1.status === 201 && o1.data.data.subtotal === 10000, JSON.stringify(o1.data));
  check('delivery fee added below free-above (10000 < 12000 -> +250)', o1.data.data.shippingFee === 250 && o1.data.data.total === 10250);
  check('order response carries the delivery estimate', o1.data.data.estimatedDelivery?.maxDays === 4);
  const o2 = await order([{ productId: P._id, quantity: 3, color: 'Red' }]);
  check('free delivery at/above free-above (15000 -> fee 0)', o2.status === 201 && o2.data.data.shippingFee === 0 && o2.data.data.total === 15000);
  p = (await call('GET', `/api/shoes/products/${P._id}`, O)).data;
  check('checkout took the chosen colours: Blue 6->4, Red 8->5', variantOf(p, 'Blue').stockQuantity === 4 && variantOf(p, 'Red').stockQuantity === 5 && p.stockQuantity === 14);
  const oOver = await order([{ productId: P._id, quantity: 6, color: 'Red' }]);
  check('checkout above colour stock -> 400 INSUFFICIENT_STOCK', oOver.status === 400 && oOver.data?.code === 'INSUFFICIENT_STOCK');

  const n1 = o1.data.data.orderNumber, n2 = o2.data.data.orderNumber;
  const look = await call('POST', '/api/public/orders/lookup', null, { orderNumber: n1, phone: '03001234567' });
  check('customer tracks order: Pending, can cancel, ETA shown, no rider yet', look.status === 200 && look.data.data.status === 'Pending' && look.data.data.canCancel === true && look.data.data.delivery.etaMaxDays === 4 && look.data.data.delivery.riderName === '');

  // ---------- customer cancel ----------
  const wrongPhone = await call('POST', '/api/public/orders/cancel', null, { orderNumber: n1, phone: '03119999999' });
  check('cancel with wrong phone -> 404', wrongPhone.status === 404);
  const cc = await call('POST', '/api/public/orders/cancel', null, { orderNumber: n1, phone: '03001234567', reason: 'Ordered by mistake' });
  check('customer cancels a Pending order -> Cancelled by Customer', cc.status === 200 && cc.data.data.status === 'Cancelled' && cc.data.data.cancelledBy === 'Customer');
  p = (await call('GET', `/api/shoes/products/${P._id}`, O)).data;
  check('cancel puts Blue back (4->6)', variantOf(p, 'Blue').stockQuantity === 6);
  check('cancelling twice -> 400', (await call('POST', '/api/public/orders/cancel', null, { orderNumber: n1, phone: '03001234567' })).status === 400);

  // ---------- shop delivery workflow ----------
  const list = await call('GET', '/api/online-orders?status=Active', O);
  const id2 = list.data?.data?.items?.find((o) => o.orderNumber === n2)?._id;
  check('portal lists active orders with status counts', list.status === 200 && !!id2 && typeof list.data.data.counts === 'object');
  check('order detail by id works', (await call('GET', `/api/online-orders/${id2}`, O)).data?.data?.orderNumber === n2);
  const move = (id, body) => call('PATCH', `/api/online-orders/${id}/status`, O, body);
  check('cannot mark Pending order as Returned', (await move(id2, { status: 'Returned' })).data?.code === 'INVALID_TRANSITION');
  check('confirm -> 200', (await move(id2, { status: 'Confirmed' })).data?.data?.status === 'Confirmed');
  check('customer can no longer cancel once confirmed', (await call('POST', '/api/public/orders/cancel', null, { orderNumber: n2, phone: '03001234567' })).data?.code === 'CANNOT_CANCEL');
  check('bad rider phone rejected', (await move(id2, { status: 'Shipped', delivery: { riderName: 'Bilal', riderPhone: 'call me' } })).status === 400);
  const ship = await move(id2, { status: 'Shipped', delivery: { riderName: 'Bilal Rider', riderPhone: '0321-5556677', courier: 'Own rider', trackingNumber: 'TRK-1' } });
  check('ship with rider details -> Shipped, dispatchedAt + expected date set', ship.data?.data?.status === 'Shipped' && ship.data.data.delivery.riderName === 'Bilal Rider' && !!ship.data.data.delivery.dispatchedAt && !!ship.data.data.delivery.expectedDeliveryDate, JSON.stringify(ship.data));
  check('cannot cancel a dispatched order', (await move(id2, { status: 'Cancelled' })).data?.code === 'INVALID_TRANSITION');
  check('cannot move back to Confirmed', (await move(id2, { status: 'Confirmed' })).data?.code === 'INVALID_TRANSITION');
  const t2 = (await call('POST', '/api/public/orders/lookup', null, { orderNumber: n2, phone: '03001234567' })).data?.data;
  check('customer now sees rider name/phone and tracking number', t2?.delivery?.riderName === 'Bilal Rider' && t2.delivery.riderPhone === '0321-5556677' && t2.delivery.trackingNumber === 'TRK-1' && t2.canCancel === false);
  const ed = await call('PATCH', `/api/online-orders/${id2}/delivery`, O, { riderName: 'Usman Rider', riderPhone: '03001112233' });
  check('rider can be changed while on the way', ed.status === 200 && ed.data.data.delivery.riderName === 'Usman Rider');
  const ofd = await move(id2, { status: 'OutForDelivery' });
  check('out for delivery -> attempt counted', ofd.data?.data?.status === 'OutForDelivery' && ofd.data.data.delivery.attempts === 1);
  const done = await move(id2, { status: 'Delivered' });
  check('delivered -> sale created, COD collected', done.data?.data?.status === 'Delivered' && !!done.data.data.invoiceNumber && done.data.data.delivery.codCollected === true && done.data.data.delivery.codAmount === 15000);
  const sales = (await call('GET', '/api/shoes/sales', O)).data;
  const s = (sales.items || sales).find((x) => x.invoiceNumber === done.data.data.invoiceNumber);
  check('the auto sale is COD, keeps colour Red and the real unit cost', s && s.paymentMethod === 'COD' && s.items[0].color === 'Red' && s.items[0].unitCost === 3000, JSON.stringify(s?.items));
  check('a delivered order is final', (await move(id2, { status: 'Returned' })).data?.code === 'INVALID_TRANSITION');
  check('rider cannot be edited after delivery', (await call('PATCH', `/api/online-orders/${id2}/delivery`, O, { riderName: 'X' })).status === 400);

  // ---------- returned parcel ----------
  const o3 = await order([{ productId: P._id, quantity: 1, color: 'Yellow' }]);
  const id3 = (await call('GET', `/api/online-orders?q=${o3.data.data.orderNumber}`, O)).data.data.items[0]._id;
  await move(id3, { status: 'Shipped', delivery: { courier: 'TCS', trackingNumber: 'TCS-77' } });
  const before = variantOf((await call('GET', `/api/shoes/products/${P._id}`, O)).data, 'Yellow').stockQuantity;
  const ret = await move(id3, { status: 'Returned', note: 'Customer not at home' });
  const after = variantOf((await call('GET', `/api/shoes/products/${P._id}`, O)).data, 'Yellow').stockQuantity;
  check('returned parcel: status Returned, reason saved, Yellow stock back (+1)', ret.data?.data?.status === 'Returned' && ret.data.data.delivery.failedReason === 'Customer not at home' && after === before + 1);
  const dbl = await Promise.all([1, 2, 3].map(() => move(id3, { status: 'Returned' })));
  check('repeating Returned does not add stock again', variantOf((await call('GET', `/api/shoes/products/${P._id}`, O)).data, 'Yellow').stockQuantity === after && dbl.every((r) => r.status === 200 || r.status === 400));

  // ---------- isolation ----------
  check('other shop cannot see or move this order', (await call('GET', `/api/online-orders/${id2}`, CO)).status === 404 && (await call('PATCH', `/api/online-orders/${id3}/status`, CO, { status: 'Delivered' })).status === 404);

  // ---------- clothes: same colour flow ----------
  const cp = await call('POST', '/api/clothes/products', CO, { name: 'Colour Tee', category: 'T-Shirts', size: 'M', sellingPrice: 1500, costPrice: 800, variants: [{ color: 'Black', imageUrl: IMG('black'), stockQuantity: 3 }, { color: 'White', imageUrl: IMG('white'), stockQuantity: 2 }] });
  check('clothes product with colours -> 201, total 5', cp.status === 201 && cp.data.stockQuantity === 5);
  const cs = await call('POST', '/api/clothes/sales', CO, { items: [{ productId: cp.data._id, productName: 'Colour Tee', size: 'M', color: 'White', quantity: 2, unitPrice: 1500, lineTotal: 3000 }], paymentMethod: 'Cash', amountPaid: 3000 });
  check('clothes bill with colour -> 201, White 2->0', cs.status === 201 && variantOf((await call('GET', `/api/clothes/products/${cp.data._id}`, CO)).data, 'White').stockQuantity === 0, JSON.stringify(cs.data));
  const html = await fetch(`${BASE}/api/clothes/sales/${cs.data._id}/print`, { headers: { Authorization: `Bearer ${CO}` } }).then((r) => r.text());
  check('printed bill shows the colour column', /Colour/i.test(html) && html.includes('White'));
  const cn = await call('POST', '/api/clothes/sales', CO, { items: [{ productId: cp.data._id, quantity: 1, unitPrice: 1500 }], amountPaid: 1500 });
  check('clothes bill without colour -> 400 COLOR_REQUIRED', cn.status === 400 && cn.data?.code === 'COLOR_REQUIRED');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('TEST CRASHED', e); process.exit(2); });
