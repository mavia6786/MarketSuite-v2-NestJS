// Pure unit tests (no server / DB needed): npm run test:unit
import assert = require('assert');
import * as money from '../src/common/utils/money';
import { validatePassword } from '../src/common/utils/password';
import * as P from '../src/config/permissions';
import { slugify, isValidSlug, uniqueSlug } from '../src/common/utils/slug';
import * as aiSvc from '../src/modules/ai-inventory/ai-payload';
import { normalizeVariants, safeImage, variantTotal, findVariant } from '../src/modules/inventory/variants';
import { assertTransition, citiesServed, deliveryOf, parseDeliveryPatch, shippingFeeFor } from '../src/modules/online-orders/delivery';
import { toPublicProduct, toPublicShop } from '../src/modules/public/public.service';

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('PASS  ' + name); };
const status = (fn: () => unknown) => { try { fn(); return 0; } catch (e: any) { return e.getStatus ? e.getStatus() : -1; } };

t('money.add avoids float drift (0.1 + 0.2 = 0.3)', () => assert.strictEqual(money.add(0.1, 0.2), 0.3));
t('money.sum of 10 x 0.1 = 1', () => assert.strictEqual(money.sum(Array(10).fill(0.1)), 1));
t('money.mul(19.99, 3) = 59.97', () => assert.strictEqual(money.mul(19.99, 3), 59.97));
t('money.pct(1000, 17) = 170', () => assert.strictEqual(money.pct(1000, 17), 170));
t('money.pct rounds half-up to paisa: pct(0.05, 50) = 0.03', () => assert.strictEqual(money.pct(0.05, 50), 0.03));
t('money.round2(1.005) = 1.01 (epsilon-safe)', () => assert.strictEqual(money.round2(1.005), 1.01));
t('money.sub(10, 9.99) = 0.01', () => assert.strictEqual(money.sub(10, 9.99), 0.01));
t('money.isMoney rejects 3 decimals / NaN', () => { assert(!money.isMoney(1.234)); assert(!money.isMoney(NaN)); assert(money.isMoney(1.23)); });

t('password: too short rejected', () => assert(validatePassword('Ab1')));
t('password: no digit rejected', () => assert(validatePassword('abcdefghij')));
t('password: no letter rejected', () => assert(validatePassword('1234567890')));
t('password: common rejected', () => assert(validatePassword('Password123')));
t('password: contains email name rejected', () => assert(validatePassword('ahmedkhan99x', { email: 'ahmedkhan@x.pk' })));
t('password: good one accepted', () => assert.strictEqual(validatePassword('Gul-Bahar-2026'), null));

t('permissions: every role permission exists in PERMISSIONS', () => P.ROLES.forEach((r) => P.ROLE_PERMISSIONS[r].forEach((p) => assert(P.PERMISSIONS.includes(p), `${r}:${p}`))));
t('permissions: Owner has everything', () => assert.deepStrictEqual([...P.ROLE_PERMISSIONS.Owner].sort(), [...P.PERMISSIONS].sort()));
t('permissions: only Owner can manage users / edit shop', () => P.ROLES.filter((r) => r !== 'Owner').forEach((r) => { assert(!P.hasPermission(r, 'users.manage')); assert(!P.hasPermission(r, 'shop.edit')); }));
t('permissions: Cashier cannot refund / delete / see payroll / finance', () => ['sales.refund', 'products.delete', 'payroll.view', 'finance.view', 'stock.adjust'].forEach((p) => assert(!P.hasPermission('Cashier', p), p)));
t('permissions: unknown/legacy role gets least privilege (Cashier)', () => { assert.strictEqual(P.normalizeRole('Staff'), 'Cashier'); assert(!P.hasPermission('Staff', 'sales.refund')); });
t('permissions: Owner is not assignable via API', () => assert(!P.ASSIGNABLE_ROLES.includes('Owner')));
// ---- shop slugs (public Store URLs) ----
t('slug: "StepUp Shoe Store" -> stepup-shoe-store', () => assert.strictEqual(slugify('StepUp Shoe Store'), 'stepup-shoe-store'));
t('slug: accents, symbols and & are normalised', () => assert.strictEqual(slugify('  Café  Zoë & Sons!! '), 'cafe-zoe-and-sons'));
t('slug: name with no latin letters falls back to "shop"', () => assert.strictEqual(slugify('جوتے'), 'shop'));
t('slug: capped at 60 characters, no trailing hyphen', () => { const s = slugify('a'.repeat(59) + ' b'.repeat(10)); assert(s.length <= 60 && !s.endsWith('-')); });
t('slug: result always passes isValidSlug', () => ['x', 'A--B', '../etc/passwd', '<script>', '123', 'Shop #5, Main Market'].forEach((x: any) => assert(isValidSlug(slugify(x)), x)));
t('slug: isValidSlug rejects unsafe / non-canonical input', () => ['', 'UPPER', 'a b', 'a/b', '-a', 'a-', 'a--b', '..', 'x'.repeat(81), null, undefined, 5, {}, ['a']].forEach((x: any) => assert(!isValidSlug(x), String(x))));
const asyncTests: [string, () => Promise<void>][] = [
  ['slug: uniqueSlug returns the base when free', async () => assert.strictEqual(await uniqueSlug('My Shop', async () => false), 'my-shop')],
  ['slug: uniqueSlug appends -2, -3 on collisions', async () => { const taken = new Set(['my-shop', 'my-shop-2']); assert.strictEqual(await uniqueSlug('My Shop', async (x: string) => taken.has(x)), 'my-shop-3'); }],
  ['slug: uniqueSlug keeps the suffixed slug within the length cap', async () => { const base = slugify('a'.repeat(100)); const r = await uniqueSlug('a'.repeat(100), async (x: string) => x === base); assert(r.length <= 60 && isValidSlug(r)); }],
];
// ---- AI Smart Inventory normalization & shop-type isolation ----
t('aiInventory: normalizes Shoe and Clothing products to unified ML schema', () => {
  const shoe = aiSvc.normalizeProduct({ _id: 's1', name: 'Runner', price: 4500, originalPrice: 5000, costPrice: 2800, stockQuantity: 9, lowStockThreshold: 4 }, 'Shoes');
  assert.strictEqual(shoe.unitPrice, 4500);
  assert.strictEqual(shoe.originalPrice, 5000);
  assert.strictEqual(shoe.vertical, 'Shoes');

  const cloth = aiSvc.normalizeProduct({ _id: 'c1', name: 'Kurta', sellingPrice: 3000, discountedPrice: 2400, costPrice: 1500, stockQuantity: 12, lowStockThreshold: 5 }, 'Clothes');
  assert.strictEqual(cloth.unitPrice, 2400);
  assert.strictEqual(cloth.originalPrice, 3000);
  assert.strictEqual(cloth.vertical, 'Clothes');
});
t('aiInventory: resolveRequestedVertical enforces shop-type isolation', () => {
  assert.strictEqual(aiSvc.resolveRequestedVertical({ type: 'Shoes' }, 'all'), 'Shoes');
  assert.strictEqual(aiSvc.resolveRequestedVertical({ type: 'Clothes' }, 'Clothes'), 'Clothes');
  assert.throws(() => aiSvc.resolveRequestedVertical({ type: 'Shoes' }, 'Clothes'), (err: any) => err.getStatus() === 403);
  assert.throws(() => aiSvc.resolveRequestedVertical({ type: 'Clothes' }, 'Shoes'), (err: any) => err.getStatus() === 403);
});
t('aiInventory: buildMlPayload strips invalid sale lines and matches active incoming orders', () => {
  const payload = aiSvc.buildMlPayload(
    { _id: 'shop1', name: 'StepUp', type: 'Shoes' },
    [{ _id: 'p1', name: 'Nike', price: 5000, costPrice: 3000, stockQuantity: 3 }],
    [{ saleDate: '2026-01-01T10:00:00Z', items: [{ productId: 'p1', quantity: 2, unitPrice: 5000 }, { productId: null, quantity: 1, unitPrice: 100 }] }],
    [{ items: [{ productId: 'p1', quantity: 10 }, { productId: 'other', quantity: 5 }] }],
    { horizonDays: 7, leadTimeDays: 5 }
  );
  assert.strictEqual(payload.sales[0].items.length, 1);
  assert.strictEqual(payload.incomingOrders.length, 1);
  assert.strictEqual(payload.incomingOrders[0].quantity, 10);
});

// ---- colour variants ----
t('variants: not sent -> null (keep existing), null -> [] (remove colours)', () => { assert.strictEqual(normalizeVariants(undefined), null); assert.deepStrictEqual(normalizeVariants(null), []); });
t('variants: trims names, keeps stock, total = sum', () => { const v = normalizeVariants([{ color: ' Yellow ', stockQuantity: 5 }, { color: 'Blue', stockQuantity: '4' }, { color: 'Red', stockQuantity: 3 }])!; assert.strictEqual(v[0].color, 'Yellow'); assert.strictEqual(variantTotal(v), 12); });
t('variants: duplicate (case-insensitive), empty, comma and negative stock rejected', () => [
  [{ color: 'Red', stockQuantity: 1 }, { color: 'RED', stockQuantity: 1 }], [{ color: '', stockQuantity: 1 }], [{ color: 'Red,Blue', stockQuantity: 1 }], [{ color: 'Red', stockQuantity: -1 }], [{ color: 'Red', stockQuantity: 1.5 }],
].forEach((bad) => assert.strictEqual(status(() => normalizeVariants(bad)), 400, JSON.stringify(bad))));
t('variants: at most 20 colours', () => assert.strictEqual(status(() => normalizeVariants(Array.from({ length: 21 }, (_, i) => ({ color: `C${i}`, stockQuantity: 1 })))), 400));
t('safeImage: http(s) and small data:image allowed; javascript:/svg/file dropped', () => {
  assert.strictEqual(safeImage('https://x.pk/a.jpg'), 'https://x.pk/a.jpg');
  assert(safeImage('data:image/jpeg;base64,AAAA').startsWith('data:image/jpeg'));
  ['javascript:alert(1)', 'data:image/svg+xml;base64,AAAA', 'file:///etc/passwd', 'data:text/html;base64,AAAA', 42].forEach((u) => assert.strictEqual(safeImage(u), '', String(u)));
});
t('findVariant is case-insensitive', () => assert.strictEqual(findVariant({ variants: [{ color: 'Blue' }] }, 'blue').color, 'Blue'));
// ---- home delivery ----
t('delivery: defaults for shops without settings', () => { const d = deliveryOf({}); assert.strictEqual(d.enabled, true); assert.strictEqual(d.fee, 0); });
t('delivery: fee, free at/above freeAbove (0 = never free)', () => {
  assert.strictEqual(shippingFeeFor({ ...deliveryOf({}), fee: 250, freeAbove: 5000 }, 4999), 250);
  assert.strictEqual(shippingFeeFor({ ...deliveryOf({}), fee: 250, freeAbove: 5000 }, 5000), 0);
  assert.strictEqual(shippingFeeFor({ ...deliveryOf({}), fee: 250, freeAbove: 0 }, 999999), 250);
});
t('delivery: empty city list = everywhere; otherwise case-insensitive match', () => {
  assert(citiesServed(deliveryOf({}), 'Anywhere'));
  assert(citiesServed({ ...deliveryOf({}), cities: ['Lahore'] }, ' lahore '));
  assert(!citiesServed({ ...deliveryOf({}), cities: ['Lahore'] }, 'Karachi'));
});
t('delivery: allowed status moves', () => [['Pending', 'Confirmed'], ['Confirmed', 'Shipped'], ['Shipped', 'OutForDelivery'], ['OutForDelivery', 'Delivered'], ['Pending', 'Cancelled'], ['Confirmed', 'Cancelled'], ['Shipped', 'Returned'], ['OutForDelivery', 'Returned'], ['Pending', 'Shipped']]
  .forEach(([a, b]) => assert.strictEqual(status(() => assertTransition(a, b)), 0, `${a}->${b}`)));
t('delivery: refused status moves', () => [['Shipped', 'Cancelled'], ['Pending', 'Returned'], ['Delivered', 'Returned'], ['Cancelled', 'Pending'], ['Returned', 'Shipped'], ['Shipped', 'Confirmed']]
  .forEach(([a, b]) => assert.strictEqual(status(() => assertTransition(a, b)), 400, `${a}->${b}`)));
t('delivery: rider fields validated', () => {
  assert.deepStrictEqual(parseDeliveryPatch({ riderName: ' Bilal ', riderPhone: '0300-1234567' }), { riderName: 'Bilal', riderPhone: '0300-1234567' });
  [{ riderPhone: 'abc' }, { riderName: { $ne: 1 } }, { expectedDeliveryDate: 'not a date' }, { attempts: -1 }, 'x'].forEach((b) => assert.strictEqual(status(() => parseDeliveryPatch(b)), 400, JSON.stringify(b)));
});
// ---- public whitelist ----
t('public product: colours with picture + inStock, never raw stock / cost', () => {
  const p = toPublicProduct('Shoes', { _id: 'a', name: 'X', price: 100, costPrice: 50, stockQuantity: 3, variants: [{ color: 'Red', imageUrl: 'https://x/r.jpg', stockQuantity: 3 }, { color: 'Blue', imageUrl: 'javascript:x', stockQuantity: 0 }] });
  assert.deepStrictEqual(p.colors, ['Red', 'Blue']);
  assert.strictEqual(p.variants[1].imageUrl, '');
  assert.strictEqual(p.variants[1].inStock, false);
  assert.strictEqual(p.imageUrl, 'https://x/r.jpg');
  assert(!JSON.stringify(p).includes('costPrice') && !JSON.stringify(p).includes('stockQuantity'));
});
t('public shop: delivery info, no owner / email', () => { const s = toPublicShop({ _id: 'a', slug: 's', name: 'N', type: 'Shoes', email: 'x@y.pk', ownerName: 'O', delivery: { fee: 100 } }); assert.strictEqual(s.delivery.fee, 100); assert(!JSON.stringify(s).includes('x@y.pk')); });
(async () => {
  for (const [name, fn] of asyncTests) { await fn(); n++; console.log('PASS  ' + name); }
  console.log(`\n${n} unit checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
