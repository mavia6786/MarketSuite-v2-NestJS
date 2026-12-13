/* Shop registration, form validation (DTOs) and role-based access, end to end over HTTP.
 * Usage: BASE=http://localhost:5000 node test/http/validation.js   (running, SEEDED server, throw-away database,
 *        public sign-up allowed, AUTH_RATE_MAX raised for test runs e.g. 200)
 * Every check prints PASS/FAIL; the exit code is the number of failures. */
const BASE = process.env.BASE || 'http://localhost:5000';
let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && !ok ? `  -> ${detail}` : ''}`); };
async function call(method, path, token, body, headers = {}) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  let data = null; try { data = await r.json(); } catch { /* empty */ }
  return { status: r.status, data };
}
const login = async (email, password) => (await call('POST', '/api/auth/login', null, { email, password })).data?.token;
const stamp = Date.now().toString(36);
const TEMP = 'TempPass-2026a';
const NEW = 'MyOwnPass-2026b';
const is400 = (r) => r.status === 400 && r.data && typeof r.data.message === 'string';

/** Owner creates a staff login with a role; it logs in and sets its own password (first-login rule). */
async function makeRoleUser(ownerToken, role) {
  const email = `${role.toLowerCase()}.${stamp}@stepup.pk`;
  const c = await call('POST', '/api/users', ownerToken, { fullName: `${role} User`, email, role, password: TEMP, phone: '0300 1112223' });
  if (c.status !== 201 && c.status !== 200) throw new Error(`create ${role}: ${c.status} ${JSON.stringify(c.data)}`);
  const t = await login(email, TEMP);
  const ch = await call('POST', '/api/auth/change-password', t, { currentPassword: TEMP, newPassword: NEW });
  return ch.data.token;
}

(async () => {
  // ───────────── 1. A new shop owner signs up and registers a shop ─────────────
  const email = `owner.${stamp}@newshop.pk`;
  check('sign-up: invalid email -> 400', is400(await call('POST', '/api/auth/register', null, { fullName: 'New Owner', email: 'not-an-email', password: NEW })));
  check('sign-up: weak password -> 400', is400(await call('POST', '/api/auth/register', null, { fullName: 'New Owner', email, password: 'abc' })));
  check('sign-up: missing name -> 400', is400(await call('POST', '/api/auth/register', null, { email, password: NEW })));
  check('sign-up: bad phone -> 400', is400(await call('POST', '/api/auth/register', null, { fullName: 'New Owner', email, password: NEW, phone: 'call me' })));
  const reg = await call('POST', '/api/auth/register', null, { fullName: 'New Owner', email, password: NEW, phone: '0301 2345678' });
  check('sign-up: valid -> token, Owner, no shop yet', reg.status === 200 && !!reg.data.token && reg.data.user.role === 'Owner' && reg.data.shop === null, JSON.stringify(reg.data));
  const T = reg.data.token;
  check('sign-up: same email again -> 409', (await call('POST', '/api/auth/register', null, { fullName: 'X', email, password: NEW })).status === 409);
  check('no shop yet -> shop pages refused (400 "set up a shop first")', (await call('GET', '/api/shoes/products', T)).status === 400);

  const shopBody = { name: `Test Kicks ${stamp}`, type: 'Shoes', ownerName: 'New Owner', phone: '0301 2345678', city: 'Rawalpindi', address: 'Shop 4, Saddar Bazaar', email: `shop.${stamp}@newshop.pk` };
  check('register-shop: wrong type -> 400', is400(await call('POST', '/api/auth/register-shop', T, { ...shopBody, type: 'Bags' })));
  check('register-shop: missing phone -> 400', is400(await call('POST', '/api/auth/register-shop', T, { ...shopBody, phone: undefined })));
  check('register-shop: invalid phone -> 400', is400(await call('POST', '/api/auth/register-shop', T, { ...shopBody, phone: '12' })));
  check('register-shop: missing city -> 400', is400(await call('POST', '/api/auth/register-shop', T, { ...shopBody, city: '' })));
  check('register-shop: invalid email -> 400', is400(await call('POST', '/api/auth/register-shop', T, { ...shopBody, email: 'shop@' })));
  check('register-shop: not signed in -> 401', (await call('POST', '/api/auth/register-shop', null, shopBody)).status === 401);
  const rs = await call('POST', '/api/auth/register-shop', T, shopBody);
  check('register-shop: valid -> shop with slug + store on', rs.status === 200 && rs.data.shop?.type === 'Shoes' && !!rs.data.shop?.slug, JSON.stringify(rs.data));
  check('register-shop: second shop for same owner -> 400', (await call('POST', '/api/auth/register-shop', T, shopBody)).status === 400);
  const slug = rs.data.shop?.slug;
  const pubRes = await call('GET', `/api/public/shops/${slug}`);
  const pub = { status: pubRes.status, data: pubRes.data?.data ?? pubRes.data };
  check('new shop is visible in the public Store', pub.status === 200 && pub.data?.name === shopBody.name, JSON.stringify(pub.data));
  check('new shop gets default delivery settings', pub.data?.delivery?.enabled === true && typeof pub.data?.delivery?.fee === 'number');
  check('new owner can open own products (empty)', (await call('GET', '/api/shoes/products', T)).status === 200);
  check('Shoes owner cannot use Clothes API (403)', (await call('GET', '/api/clothes/products', T)).status === 403);

  // ───────────── 2. DTO validation on the portal forms ─────────────
  const O = await login('admin@stepup.pk', 'Admin@123');
  check('seeded owner logs in', !!O);

  // shop profile
  check('shop profile: empty name -> 400', is400(await call('PUT', '/api/shop/current', O, { name: '   ' })));
  check('shop profile: invalid phone -> 400', is400(await call('PUT', '/api/shop/current', O, { phone: 'abc' })));
  const sp = await call('PUT', '/api/shop/current', O, { city: 'Rawalpindi', type: 'Clothes', isActive: false });
  check('shop profile: type / isActive are ignored (whitelist)', sp.status === 200 && sp.data.type === 'Shoes' && sp.data.isActive !== false, JSON.stringify(sp.data));
  check('delivery: negative fee -> 400', is400(await call('PATCH', '/api/shop/current/delivery', O, { fee: -10 })));
  check('delivery: enabled must be boolean -> 400', is400(await call('PATCH', '/api/shop/current/delivery', O, { enabled: 'yes' })));
  check('delivery: max days < min days -> 400', is400(await call('PATCH', '/api/shop/current/delivery', O, { etaMinDays: 5, etaMaxDays: 2 })));
  check('storefront: non-boolean -> 400', is400(await call('PATCH', '/api/shop/current/storefront', O, { storefrontEnabled: 'on' })));

  // staff
  check('staff: missing name -> 400', is400(await call('POST', '/api/shoes/salesmen', O, { phone: '0300 1234567' })));
  check('staff: invalid email -> 400', is400(await call('POST', '/api/shoes/salesmen', O, { name: 'Ali', email: 'ali@', salary: 30000 })));
  check('staff: negative salary -> 400', is400(await call('POST', '/api/shoes/salesmen', O, { name: 'Ali', salary: -5 })));
  check('staff: bad joining date -> 400', is400(await call('POST', '/api/shoes/salesmen', O, { name: 'Ali', joiningDate: 'yesterday-ish' })));
  const st = await call('POST', '/api/shoes/salesmen', O, { name: 'Valid Salesman', phone: '0300 1234567', email: 'vs@stepup.pk', salary: 30000, joiningDate: '2026-01-15' });
  check('staff: valid -> 201', st.status === 201, JSON.stringify(st.data));
  const sid = st.data?._id;
  check('salary pay: month 13 -> 400', is400(await call('POST', `/api/shoes/salesmen/${sid}/salary/pay`, O, { month: 13, year: 2026, amountPaid: 1000 })));
  check('salary pay: missing amount -> 400', is400(await call('POST', `/api/shoes/salesmen/${sid}/salary/pay`, O, { month: 1, year: 2026 })));
  check('advance: zero amount -> 400', is400(await call('POST', `/api/shoes/salesmen/${sid}/advances`, O, { amount: 0 })));
  check('attendance: missing date -> 400', is400(await call('POST', `/api/shoes/salesmen/${sid}/attendance`, O, { isPresent: true })));
  check('attendance: valid -> 200', (await call('POST', `/api/shoes/salesmen/${sid}/attendance`, O, { date: '2026-12-01', isPresent: true })).status === 200);

  // suppliers
  check('supplier: missing company -> 400', is400(await call('POST', '/api/suppliers', O, { phone: '0300 1234567' })));
  check('supplier: invalid phone -> 400', is400(await call('POST', '/api/suppliers', O, { companyName: 'X Traders', phone: 'x' })));
  const sup = await call('POST', '/api/suppliers', O, { companyName: `Val Traders ${stamp}`, phone: '042 1234567', email: 'val@traders.pk' });
  check('supplier: valid -> 201', sup.status === 201, JSON.stringify(sup.data));
  check('purchase order: no supplier -> 400', is400(await call('POST', '/api/suppliers/orders', O, { items: [{ productName: 'Box', quantity: 1, unitCost: 10 }] })));
  check('purchase order: negative quantity -> 400', is400(await call('POST', '/api/suppliers/orders', O, { supplierId: sup.data?._id, items: [{ productName: 'Box', quantity: -1, unitCost: 10 }] })));
  const po = await call('POST', '/api/suppliers/orders', O, { supplierId: sup.data?._id, items: [{ productName: 'Box', quantity: 2, unitCost: 100 }] });
  check('purchase order: valid -> 201', po.status === 201, JSON.stringify(po.data));
  check('supplier payment: 0 -> 400', is400(await call('POST', `/api/suppliers/orders/${po.data?._id}/payments`, O, { amount: 0 })));
  check('supplier payment: more than pending -> 400', (await call('POST', `/api/suppliers/orders/${po.data?._id}/payments`, O, { amount: 999 })).status === 400);
  check('purchase order: status other than Confirmed -> 400', is400(await call('PUT', `/api/suppliers/orders/${po.data?._id}`, O, { status: 'Received' })));

  // expenses / users
  check('expense: amount 0 -> 400', is400(await call('POST', '/api/finance/expenses', O, { category: 'Rent', amount: 0 })));
  check('expense: text amount -> 400', is400(await call('POST', '/api/finance/expenses', O, { category: 'Rent', amount: 'lots' })));
  check('expense: valid -> 201', (await call('POST', '/api/finance/expenses', O, { category: 'Rent', amount: 15000, date: '2026-12-01' })).status === 201);
  check('user: invalid email -> 400', is400(await call('POST', '/api/users', O, { fullName: 'X', email: 'x@', role: 'Cashier', password: TEMP })));
  check('user: unknown role -> 400', is400(await call('POST', '/api/users', O, { fullName: 'X', email: `x.${stamp}@stepup.pk`, role: 'Boss', password: TEMP })));
  check('user: invalid phone -> 400', is400(await call('POST', '/api/users', O, { fullName: 'X', email: `x2.${stamp}@stepup.pk`, role: 'Cashier', password: TEMP, phone: 'nope' })));
  check('product: missing name -> 400', is400(await call('POST', '/api/shoes/products', O, { price: 100 })));
  check('invalid id -> 400 (no crash)', (await call('GET', '/api/shoes/products/not-an-id', O)).status === 400);

  // ───────────── 3. Role-based access ─────────────
  const cashier = await makeRoleUser(O, 'Cashier');
  const stock = await makeRoleUser(O, 'StockManager');
  const acct = await makeRoleUser(O, 'Accountant');
  const manager = await makeRoleUser(O, 'Manager');
  check('all four role users log in', !!cashier && !!stock && !!acct && !!manager);

  const products = (await call('GET', '/api/shoes/products', O)).data || [];
  const one = Array.isArray(products) ? products.find((p) => p.stockQuantity > 0) : null;

  check('no token -> 401', (await call('GET', '/api/shoes/products')).status === 401);
  check('garbage token -> 401', (await call('GET', '/api/shoes/products', 'abc.def.ghi')).status === 401);
  check('Cashier can list products', (await call('GET', '/api/shoes/products', cashier)).status === 200);
  check('Cashier cannot create a product (403)', (await call('POST', '/api/shoes/products', cashier, { name: 'X', price: 1 })).status === 403);
  check('Cashier cannot add staff (403)', (await call('POST', '/api/shoes/salesmen', cashier, { name: 'X' })).status === 403);
  check('Cashier cannot see finance (403)', (await call('GET', '/api/finance/monthly', cashier)).status === 403);
  check('Cashier cannot manage users (403)', (await call('GET', '/api/users', cashier)).status === 403);
  check('Cashier cannot change delivery settings (403)', (await call('PATCH', '/api/shop/current/delivery', cashier, { fee: 0 })).status === 403);
  check('StockManager can set stock', one ? (await call('PATCH', `/api/shoes/products/${one._id}/stock`, stock, one.variants?.length ? { quantity: one.variants[0].stockQuantity, color: one.variants[0].color } : { quantity: one.stockQuantity })).status === 200 : true);
  check('StockManager cannot sell (403)', (await call('POST', '/api/shoes/sales', stock, { items: [] })).status === 403);
  check('StockManager cannot pay suppliers (403)', (await call('POST', `/api/suppliers/orders/${po.data?._id}/payments`, stock, { amount: 10 })).status === 403);
  check('Accountant can add an expense', (await call('POST', '/api/finance/expenses', acct, { category: 'Utilities', amount: 3000 })).status === 201);
  check('Accountant can pay a supplier', (await call('POST', `/api/suppliers/orders/${po.data?._id}/payments`, acct, { amount: 50 })).status === 201);
  check('Accountant cannot change stock (403)', one ? (await call('PATCH', `/api/shoes/products/${one._id}/stock`, acct, { quantity: 1 })).status === 403 : true);
  check('Accountant cannot create a supplier (403)', (await call('POST', '/api/suppliers', acct, { companyName: 'Nope' })).status === 403);
  check('Manager can add staff', (await call('POST', '/api/shoes/salesmen', manager, { name: 'Manager Hire', salary: 20000 })).status === 201);
  check('Manager cannot pay salaries (403)', (await call('POST', `/api/shoes/salesmen/${sid}/salary/pay`, manager, { month: 1, year: 2026, amountPaid: 100 })).status === 403);
  check('Manager cannot manage users (403)', (await call('POST', '/api/users', manager, { fullName: 'X', email: `m.${stamp}@x.pk`, role: 'Cashier', password: TEMP })).status === 403);
  check('Manager cannot edit the shop profile (403)', (await call('PUT', '/api/shop/current', manager, { city: 'Lahore' })).status === 403);
  check('other shop\'s staff record is not reachable (404/400)', [400, 404].includes((await call('GET', `/api/shoes/salesmen/${sid}`, T)).status));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail);
})().catch((e) => { console.error(e); process.exit(99); });
