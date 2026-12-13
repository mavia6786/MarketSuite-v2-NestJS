# MarketSuite API (NestJS + MongoDB Atlas)

The management backend, rewritten from Express to **NestJS 11** with **Mongoose 8** on **MongoDB Atlas**.
All 127 old Express routes are kept with the same URLs and the same JSON, so the portal, the Store and the
automation clients work without changes. Four routes are new (delivery and customer cancel, see below).

> Database: the lab guideline mentions PostgreSQL; this project uses **MongoDB Atlas** instead, by choice.

## Run it

```bash
cd management/server
cp .env.example .env        # then fill in MONGO_URI (Atlas) and JWT_SECRET
npm install
npm run seed                # demo shops, users and products (with colour variants)
npm run start:dev           # http://localhost:5000  (watch mode)
```

Production: `npm run build && npm start`.

### MongoDB Atlas
1. Atlas → create a free cluster → **Database Access**: add a user and password.
2. **Network Access**: add your IP (or `0.0.0.0/0` for a quick lab demo).
3. **Connect → Drivers**: copy the `mongodb+srv://...` string, put a database name after the host:
   `MONGO_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/marketsuite?retryWrites=true&w=majority`
4. Put it only in `management/server/.env`. The `.env` file is git-ignored and is never committed.

Seeded logins are printed by `npm run seed`.

## Structure

```
src/
  main.ts, app.factory.ts, app.module.ts   bootstrap, helmet, CORS, body limit, global pipes/filters/guards
  common/        guards (JWT, shop type, permissions, rate limit), audit interceptor, error filter, helpers
  config/        roles and permissions (RBAC)
  database/      Mongoose schemas, shop-scope plugin (multi-tenant isolation), counters
  modules/
    auth, users, audit, shop          login, users, audit log, shop settings (incl. delivery settings)
    shoes, clothes                    products, POS sales, returns, bills
    inventory                         colour variants + atomic per-colour stock (StockService)
    staff, suppliers, finance         salesmen, payroll, purchase orders, expenses, reports
    online-orders                     shop-side order + delivery workflow
    public                            /api/public/* used by the Store (no login)
    ai-inventory, automation, health  AI forecast proxy, automation API, health check
  scripts/       seed, seed-demo, create-owner, backfill-shop-slugs, migrate-cost-prices
test/            unit.ts, route-coverage.ts, http/*.js (run against a live server)
```

## Colour variants (new)

A product can have colours, each with its **own picture and own stock**:
`variants: [{ color: 'Yellow', imageUrl, stockQuantity: 5 }, { color: 'Blue', ..., 4 }, { color: 'Red', ..., 3 }]`.
The product's `stockQuantity` is always the sum. When a product has colours:
- a POS sale / bill **must** name the colour (`COLOR_REQUIRED`), and only that colour's stock goes down;
- returns, stock adjustments, restock and supplier purchase orders also work per colour;
- the bill shows a Colour column; the Store shows the colour's picture when the customer picks it.
Stock changes are single atomic MongoDB updates, so two cashiers can't sell the same last pair.

## Home delivery (new / completed)

*This design is my best reading of "set up the delivery part" — change it if your teacher wants something else.*

- **Shop delivery settings** (portal → Online Orders → Delivery settings): on/off, fee, free above Rs X,
  delivery time (min–max days), cities served (empty = everywhere), note for customers.
- **Order flow:** Pending → Confirmed → Shipped (dispatched: rider name/phone or courier + tracking no.,
  expected date) → Out for delivery → Delivered. Delivered creates the COD sale automatically.
- **Cancel** is allowed only before dispatch (Pending/Confirmed); **Returned** only after dispatch. Both put the
  stock (per colour) back. The customer can cancel from the Store while the order is still Pending.
- Delivery fee and city check are enforced on the server, not only in the browser.

New routes: `PATCH /api/shop/current/delivery`, `PATCH /api/online-orders/:id/delivery`,
`POST /api/public/orders/cancel`, `GET /health`.

## Tests

```bash
npm run typecheck
npm test                     # unit tests + route-coverage (every route guarded or allow-listed)
# against a running server on a freshly seeded database (default http://localhost:5000, or BASE=http://host:port):
npm run test:probe:real      # POS, stock, returns
npm run test:authz           # roles and shop isolation (use AUTH_RATE_MAX=100 on the server)
npm run test:public          # Store API
npm run test:delivery        # colour variants + delivery flow
npm run test:validation      # DTO validation, shop registration, role access (75 checks)
npm run test:http            # all five suites above in order
```

For a test run, start the server with raised limits so the suites are not rate-limited:
`AUTH_RATE_MAX=1000 API_RATE_MAX=100000 PUBLIC_RATE_MAX=100000 ORDER_RATE_MAX=1000`.
Postman: `docs/api/MarketSuite.postman_collection.json` (set `baseUrl`). CI: `.github/workflows/ci.yml`.

## Production checklist

- `MONGO_URI` is **required** (MongoDB Atlas `mongodb+srv://...`); the server will not start without it. Keep it only in `.env` / Railway variables.
- `JWT_SECRET` long and random; `NODE_ENV=production`; `CORS_ORIGIN` = portal URL + store URL.
- `ALLOW_PUBLIC_SIGNUP=true` so new shop owners can sign up and register their shop.
- Portal: `VITE_API_URL`, `VITE_STORE_URL`. Store: `VITE_API_URL`, `VITE_PORTAL_URL`.
- Do not set the raised test rate limits in production.
