# Changelog

## Session 5 — 2026-12-13 (production hardening, validation, docs)
- **Atlas only:** `MONGO_URI` required, prefix checked, warning in production if not `mongodb+srv`.
- **Validation:** DTOs for staff, attendance, salary, suppliers, purchase orders, supplier payments, expenses, users, shop, storefront and delivery settings; shop registration requires owner name, phone, address, city.
- **Portal:** per-field form validation (`utils/validate.js`, `FieldError`), role-based buttons on Staff, Suppliers, Finance, Sales history (refund), Inventory (adjust), Users; dashboard redirect guard; lazy-loaded pages (first bundle 614 kB → 292 kB); store link on the Online Store card; 7 vitest tests.
- **Store:** footer links to register a shop / sign in to the portal.
- **Fix:** AI forecast rejected lower-case shop type (`shoes`).
- **Tests:** new `test:validation` (75 checks), Postman collection (58 requests, 75 assertions), GitHub Actions CI. All suites pass: unit 46, routes 131/113/18, probe 38/0, authz 42, public 88/0, delivery 62, validation 75, store 41, portal 7, AI 4.
- **Docs:** `docs/PROJECT_REPORT.md` (all guideline sections, Mermaid diagrams), evidence in `docs/evidence/2026-12-13/`.

## Session 4 — 2026-12-13 (NestJS + MongoDB Atlas, colours, delivery)
- **Backend rewritten in NestJS 11** (Mongoose 8, MongoDB Atlas via `MONGO_URI` in `.env`). All 127 Express routes kept with the same JSON; 4 new: `GET /health`, `PATCH /api/shop/current/delivery`, `PATCH /api/online-orders/:id/delivery`, `POST /api/public/orders/cancel`. Route coverage: 131 routes, 113 guarded, 18 allow-listed.
- **Colour variants:** `variants[{color,imageUrl,stockQuantity}]` on shoe and clothing products; total stock = sum; sales, returns, adjustments, restock and purchase orders per colour with atomic updates; bills show the colour.
- **Delivery:** shop delivery settings; flow Pending → Confirmed → Shipped → OutForDelivery → Delivered (auto COD sale); Cancel before dispatch / Returned after, stock restored per colour; rider/courier/tracking/expected date; customer cancel while Pending.
- **Portal:** colour editor (photo upload or URL + stock per colour), colour picker in both POS screens, per-colour stock/restock, PO colour, new Online Orders page (delivery settings, dispatch dialog, status actions, delivery slip).
- **Store:** colour picker swaps the photo and shows that colour's stock, colour dots on cards, delivery fee / free-above / cities / ETA in cart, 5-step tracking with rider info, Returned state and self-cancel. Tests 41 (was 38).
- Test results on a seeded MongoDB: unit 46/46, probe 37/0 (2 known deferred), authz 42/42, public API 86/0, delivery+variants 62/0.

## Session 3 — 2026-10-22
- Baseline confirmed (`npm run check`: 29 unit, 112/99/13 routes, Store 20/20, both builds) before any change.
- **Backend (additive):** `GET /api/public/shops/:slug/categories` (distinct categories of published products) with tests and an allow-list entry; routes now 113 / 99 guarded / 14 allow-listed; `test:public` has 89 checks.
- **Store:** shop page shows products with debounced search, category chips, Previous/Next pages and loading/empty/error states, all in the URL; new product detail page `/shop/:slug/product/:id` (photo, price and discount, stock, sizes/colors display, contact the shop); components `ProductCard`, `ProductImage`, `Price`, `Pagination`, `ProductBrowser`; `getShopCategories`; `page` is sent only when 2 or more.
- **Fixes found while verifying in a browser:** the shop page jumped down to "Products" on first load (effect ran twice under StrictMode) — now it scrolls only when the page number changes, with a regression test; stale "added in Session 2" text in the backend-missing notice replaced.
- Store tests: 38 (was 20). Browser checks: 27 desktop + 27 mobile.

## Session 2 — 2026-10-21
- Baseline confirmed (`install:all`, `check`), then set up a real standalone MongoDB 8.3.7 and ran the existing probe/authz suites on it for the first time (37/0/2 and 42/42).
- **Backend:** `Shop.slug` (partial unique index) and `Shop.storefrontEnabled`; `isPublished` on `ShoeProduct` and `ClothingProduct`; `utils/slug.js`; `services/storefrontService.js`; `scripts/backfillShopSlugs.js` (`npm run migrate:slugs`); `PATCH /api/shop/current/storefront`; `PATCH /api/{shoes,clothes}/products/:id/publish`; `routes/publicRoutes.js` + `services/publicService.js` mounted at `/api/public`; `PUBLIC_RATE_MAX`; create/update bodies can no longer set `isPublished`.
- **Fix:** clothes product edit / stock update / delete returned 400 "Unscoped query" (shop-scope guard vs `findById`); now shop-scoped.
- **Portal:** `OnlineStoreCard`, `PublishToggle`, three small API methods; wired into the two Products pages.
- **Store:** `PublicProductList` type, paginated `getShopProducts(slug, query)`, `getProduct`; 2 tests (20 total).
- **Tests/docs:** `tests/publicApi.js` (`test:public`), slug unit tests, route allow-list; docs rewritten from what was run; evidence logs in `docs/evidence/`.
- Contract change vs the Session 1 draft: products list is paginated `{ items, total, page, pageSize }`.
- `.env.example`: CORS wording for a separately deployed Store, `PUBLIC_RATE_MAX`.

## Session 1 — 2026-10-21
- Audited the uploaded management project and the earlier "MarketSuite Session 1" ZIP (a marketing site plus an empty Express skeleton for a different, single-repo plan). The earlier backend skeleton was **not** carried over; its design-shell ideas were reused.
- Created workspace: `management/` (existing project, secrets removed, `.env.example` added), `store/` (new), `docs/`.
- Store shell: routes, layout, design tokens, API client tolerant of the existing `{message, code}` error style, shop list/shop/cart/track/404 pages, state components, 18 tests.
- Wrote API gap analysis and the proposed public API contract.
