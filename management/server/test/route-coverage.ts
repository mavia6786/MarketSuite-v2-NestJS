// Lists every HTTP route of the Nest app and FAILS if a route that is not on the public / any-signed-in-user allow-list
// lacks an explicit @RequirePermissions / @RequireAnyPermission (or the automation service-token guard).
// No server or database needed:  npm run test:routes   (LIST=1 prints every route)
import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, MODULE_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AppModule } from '../src/app.module';
import { ANY_PERMISSIONS_KEY, PERMISSIONS_KEY } from '../src/common/decorators/auth.decorators';
import { AutomationTokenGuard } from '../src/modules/automation/automation-token.guard';

const ALLOW = new Set([
  'GET /health', 'GET /api/health',
  'POST /api/auth/login', 'POST /api/auth/register', // public (rate limited)
  'POST /api/auth/register-shop', 'GET /api/auth/me', 'POST /api/auth/refresh', 'POST /api/auth/logout', 'POST /api/auth/change-password', // any signed-in user, own account only
  'GET /api/public/shops', 'GET /api/public/shops/:slug', 'GET /api/public/shops/:slug/products', 'GET /api/public/shops/:slug/categories', 'GET /api/public/shops/:slug/products/:id', // anonymous storefront reads
  'POST /api/public/shops/:slug/orders', 'POST /api/public/orders/lookup', 'POST /api/public/orders/cancel', // guest COD checkout, tracking, cancel-own-pending-order (order number + phone)
  'GET /api/shop/current', // any member may read own shop profile
]);

const seen = new Set<any>();
const controllers: any[] = [];
function walk(mod: any) {
  const m = mod?.module || mod;
  if (!m || seen.has(m)) return;
  seen.add(m);
  (Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, m) || []).forEach((c: any) => controllers.push(c));
  (Reflect.getMetadata(MODULE_METADATA.IMPORTS, m) || []).forEach(walk);
  (mod?.imports || []).forEach(walk);
}
walk(AppModule);

const join = (...parts: string[]) => '/' + parts.map((p) => String(p || '').replace(/^\/|\/$/g, '')).filter(Boolean).join('/');
const routes: { key: string; guarded: boolean; perms: string }[] = [];
for (const C of controllers) {
  const base = Reflect.getMetadata(PATH_METADATA, C) || '';
  const classPerms = [...(Reflect.getMetadata(PERMISSIONS_KEY, C) || []), ...(Reflect.getMetadata(ANY_PERMISSIONS_KEY, C) || [])];
  const classGuards = Reflect.getMetadata(GUARDS_METADATA, C) || [];
  const names = new Set<string>();
  for (let proto = C.prototype; proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) Object.getOwnPropertyNames(proto).forEach((n) => names.add(n));
  for (const name of names) {
    const h = C.prototype[name];
    if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
    const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, h)];
    const paths = [].concat(Reflect.getMetadata(PATH_METADATA, h) ?? '');
    const perms = [...classPerms, ...(Reflect.getMetadata(PERMISSIONS_KEY, h) || []), ...(Reflect.getMetadata(ANY_PERMISSIONS_KEY, h) || [])];
    const tokenGuard = [...classGuards, ...(Reflect.getMetadata(GUARDS_METADATA, h) || [])].includes(AutomationTokenGuard);
    for (const p of paths) for (const b of [].concat(base)) routes.push({ key: `${method} ${join(b, p)}`, guarded: perms.length > 0 || tokenGuard, perms: tokenGuard ? 'automation-token' : perms.join('|') });
  }
}

const bad = routes.filter((r) => !r.guarded && !ALLOW.has(r.key));
const stale = [...ALLOW].filter((k) => !routes.some((r) => r.key === k));
console.log(`${routes.length} routes found; ${routes.filter((r) => r.guarded).length} guarded by a permission / service token, ${routes.filter((r) => ALLOW.has(r.key)).length} on the documented allow-list.`);
if (process.env.LIST) routes.forEach((r) => console.log(`${r.guarded ? 'PERM ' : 'ALLOW'}  ${r.key}  ${r.perms}`));
if (stale.length) console.warn('note: allow-list entries with no route: ' + stale.join(', '));
if (bad.length) {
  console.error('\nFAIL - routes without an explicit permission:\n' + bad.map((r) => '  ' + r.key).join('\n'));
  process.exit(1);
}
console.log('PASS  every API route has an explicit permission or is on the allow-list');
process.exit(0);
