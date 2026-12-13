# MarketSuite — Complete System Documentation & Technical Report

**Platform:** MarketSuite (Multi-Vertical Retail Management, Customer Storefront & AI Smart Inventory Forecasting)  
**Architecture:** MERN + Vite/TypeScript Storefront + Python FastAPI / Scikit-learn ML Microservice  

---

## 1. Executive Summary

MarketSuite is a multi-tenant, multi-vertical retail management platform built for **Shoe Stores** and **Clothing Stores**. It unifies back-office store operations, a public customer-facing e-commerce storefront, and a Machine Learning demand forecasting service under one shared MongoDB database and strict tenant isolation.

The workspace consists of four coordinated components:

| Component | Path | Purpose | Runtime / Port |
| --- | --- | --- | --- |
| **Management Backend API** | `management/server/` | Central REST API, JWT auth, RBAC, MongoDB data layer, public storefront API, and AI proxy | Node.js + Express (`http://localhost:5000`) |
| **Management Portal** | `management/client/` | Owner & staff operations portal (POS, inventory, suppliers, staff, finance, online orders, AI Forecast) | React 18 + Vite (`http://localhost:5173`) |
| **Customer Storefront** | `store/` | Public online store for browsing shops/products, cart management, guest COD checkout, and order tracking | React 19 + TypeScript + Vite + Tailwind (`http://localhost:5174`) |
| **AI Forecasting ML Service** | `ai-service/` | Internal Python ML service for feature engineering, model selection, demand prediction, and stock recommendations | Python + FastAPI + Scikit-learn (`http://127.0.0.1:8001`) |

---

## 2. Technology Stack

### Management Backend (`management/server`)
- **Runtime & Framework:** Node.js (v20+), Express 4 (`express-async-errors`)
- **Database:** MongoDB Atlas + Mongoose 8 with global `shopScope` tenant-isolation plugin
- **Security & Auth:** JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, custom IP rate limiting (`middleware/rateLimit.js`), and audit logging (`AuditLog`)

### Management Portal (`management/client`)
- **Framework:** React 18.3, Vite 5, React Router DOM 6, Axios
- **Styling & Visualization:** Tailwind CSS, Chart.js (interactive revenue, historical vs ML forecast, and stock comparison charts)

### Customer Storefront (`store`)
- **Framework:** React 19, TypeScript, Vite 8, React Router DOM 7
- **Styling & Testing:** Tailwind CSS 4 (`@tailwindcss/vite`), Lucide React, Vitest + React Testing Library + JSDOM, ESLint

### AI Forecasting Service (`ai-service`)
- **API & Validation:** FastAPI, Uvicorn, Pydantic v2
- **Data & ML:** Pandas, NumPy, Scikit-learn (`HistGradientBoostingRegressor`, `RandomForestRegressor`, `Ridge`)
- **Testing:** Pytest + FastAPI `TestClient` (`httpx`)

---

## 3. System Architecture

```mermaid
flowchart LR
    Customer["Customer Browser"] -->|"/api/public/*"| Express["Node.js / Express API (:5000)"]
    Staff["Owner / Staff Portal (:5173)"] -->|"JWT + /api/*"| Express
    StoreUI["Customer Storefront (:5174)"] -->|"/api/public/*"| Express
    Express -->|"Shop-Scoped Queries (shopId)"| Mongo[("MongoDB Atlas")]
    Express -->|"X-Internal-API-Key (127.0.0.1:8001)"| FastAPI["Python FastAPI ML Service"]
    FastAPI -->|"Pandas + Scikit-learn"| FastAPI
```

### Key Architectural Principles
1. **Single Source of Truth:** Both the Management Portal and Customer Storefront read/write through the Express backend to one MongoDB database (`shoestoredb`).
2. **Vertical Separation with Unified Shared Engines:** Shoes (`ShoeProduct`, `ShoeSale`, `ShoeSalesman`) and Clothes (`ClothingProduct`, `ClothingSale`, `ClothingSalesman`) use separate vertical collections while sharing staff payroll, suppliers, finance, online orders, and AI forecasting pipelines via clean adapters.
3. **Zero Direct Browser Access to ML Service:** React never communicates directly with Python. All requests flow `React → Node/Express (JWT + RBAC + Shop Isolation) → Python FastAPI (127.0.0.1:8001) → Prediction Results`.

---

## 4. Security, Authentication & RBAC

### Authentication & Token Revocation
- Passwords are hashed with `bcryptjs` and validated against strength rules (`utils/password.js`).
- JWT tokens embed `userId` and `tv` (`tokenVersion`). Password changes, resets, or logouts increment `User.tokenVersion` to immediately revoke prior tokens across devices.
- Newly created staff accounts carry `mustChangePassword: true` and are restricted to `/api/auth/*` until updated.

### Role-Based Access Control (RBAC)
Defined in `management/server/config/permissions.js` across **5 roles** and **24 permissions**:

| Role | Access Summary |
| --- | --- |
| **Owner** | Full access (`*`), including user management (`users.manage`) and shop profile/storefront settings (`shop.edit`) |
| **Manager** | Day-to-day operations: products, stock, POS, refunds, reports, finance, expenses, suppliers, staff, AI forecast |
| **Cashier** | Point of Sale only (`products.view`, `sales.view`, `sales.create`) — blocked from refunds, stock edits, finance, and AI forecast |
| **StockManager** | Inventory & supply chain (`products.view/create/edit`, `stock.adjust`, `suppliers.*`, `purchases.receive`, AI forecast) |
| **Accountant** | Financial oversight (`reports.view`, `finance.view`, `expenses.*`, `supplier.pay`, `payroll.*`, `audit.view`, AI forecast) |

### Multi-Tenant Shop Isolation (`shopScope` Plugin)
- `management/server/plugins/shopScope.js` attaches globally to Mongoose schemas containing `shopId`.
- Any `find`, `findOne`, `update*`, `delete*`, `countDocuments`, `distinct`, or `aggregate` lacking `shopId` in its filter throws an error (when `ENFORCE_SHOP_SCOPE=1`), preventing accidental cross-tenant data leakage.
- Vertical isolation middleware (`requireShopType('Shoes' | 'Clothes')`) ensures Shoes shops cannot invoke Clothes endpoints and vice versa.

---

## 5. Core Platform Features

### Management Portal (`management/client`)
- **Point of Sale (POS):** Barcode/item search, cart management, discounts, multiple payment methods (`Cash`, `Card`, `Digital`), atomic stock deduction, and printable invoices (`printInvoice` / `clothingBillPrint`).
- **Product & Inventory Management:** Vertical-specific attributes (sizes/colors for Shoes; SKU/gender/season/material/discounts for Clothes), low-stock alerts, bulk restocking, and `Online` storefront publish toggles.
- **Online Orders Management:** Searchable/filterable order queue (`Pending → Confirmed → Shipped → Delivered / Cancelled`), automatic stock restoration on cancellation, and automatic `ShoeSale`/`ClothingSale` invoice generation upon delivery.
- **Suppliers & Purchase Orders:** Supplier directory, purchase order creation, receiving shipments (incrementing stock once via `stockApplied` guard), and partial/full supplier payment tracking.
- **Staff & Payroll:** Attendance tracking, salary advances, bonuses, and monthly payroll records.
- **Finance & Profit/Loss:** 12-month revenue, COGS, gross profit, salaries, operating expenses, net profit/loss, and monthly drill-down.

### Customer Storefront (`store`)
- Public shop directory (`/shops`), shop storefront pages (`/shop/:slug`) with URL-synced search, category filter, and pagination, and product detail views (`/shop/:slug/product/:id`).
- Persistent localStorage shopping cart with cross-shop mixing protection, guest Cash-on-Delivery (COD) checkout, atomic server-side re-pricing and stock deduction, and order tracking (`/track`).

---

## 6. AI Smart Inventory & Demand Forecasting

### Architecture & Data Flow
1. Authenticated users with `reports.view` or `stock.adjust` request `GET /api/ai-inventory/forecast?horizon=7|30&leadTimeDays=7`.
2. `aiInventoryService.js` validates shop type, queries strictly by `shopId: req.shop._id` for active products, up to 365 days of `Completed` sales, and open incoming `SupplierOrder` quantities (`Pending`/`Confirmed`, `stockApplied: false`), normalizes Shoes & Clothes schemas, and posts to `http://127.0.0.1:8001/api/ml/forecast` with `X-Internal-API-Key`.
3. Results are cached in memory per `(shopId, vertical, horizonDays, leadTimeDays)` for 60 seconds (bypassable via `refresh=1`).

### Machine Learning Pipeline (`ai-service/app/`)
- **Dense Time-Series Panel (`features.py`):** Builds a daily `(product_id, date)` matrix from earliest recorded activity to today, respecting each product's `createdAt` so newly added products are not penalized with pre-existence zeros.
- **25 Engineered Features:**
  - *Calendar & Seasonality:* `dow_sin`, `dow_cos`, `is_weekend` (Fri–Sun retail pattern), `day_of_month`, `month`, `is_month_start`, `is_month_end`
  - *Causal Autoregressive Lags & Rolling Stats:* `lag_1`, `lag_7`, `lag_14`, `rolling_mean_7/14/30`, `rolling_std_7/30`, `ewma_7`, `velocity_ratio` (`rolling_mean_7 / (rolling_mean_30 + 0.05)`), `zero_ratio_14`, `days_since_last_sale`, `expanding_avg_rate`
  - *Product & Pricing:* `unit_price`, `cost_price`, `margin_pct`, `discount_pct`, `category_code`
- **Model Training, Evaluation & Selection (`forecaster.py`):**
  - When a shop has $\ge 21$ history days and $\ge 12$ non-zero sale events/units, a chronological holdout split (last 5–14 days) trains and evaluates three Scikit-learn models:
    1. `HistGradientBoostingRegressor`
    2. `RandomForestRegressor`
    3. `RidgeRegression` (`StandardScaler` + `Ridge`)
  - The model with the lowest validation MAE (tie-breaking on RMSE) is selected, retrained on 100% of available history, and executed recursively for days `t+1 .. t+30` while dynamically updating lag/rolling/EWMA buffers.
  - **Graceful Cold-Start Handling:** Shops below the minimum history threshold automatically use `Adaptive EWMA Fallback (Insufficient History)` with explicit disclosure, and sparse/zero-sale products are labeled `Limited History` or `No Sales History` with `Low` confidence.

### Smart Stock Recommendations & Insights (`recommendations.py`)
- **Per-Product Metrics:** `currentStock`, `incomingStock`, `predictedDemand7d`, `predictedDemand30d`, `daysUntilStockout`, lead-time `safetyStock` ($\lceil 1.65 \cdot \sigma \cdot \sqrt{\text{leadTimeDays}} \rceil$, floored at `lowStockThreshold`), `suggestedReorderQty`, `estimatedReorderCost`, `stockRiskLevel` (`Critical`, `High`, `Medium`, `Low`), and `demandTrend` (`Increasing`, `Stable`, `Declining`, `Insufficient Data`).
- **Grounded AI Insights:** Automatically surfaces `urgent_restock`, `stockout_soon`, `rising_demand` ($\ge +20\%$ 14d velocity), `declining_demand` ($\le -20\%$ 14d velocity), `excess_stock` (> 90 days cover / stagnant stock), and `data_notice` alerts.

### Forecast Dashboard (`AiInventoryPage.jsx`)
- Available in both sidebars at `/dashboard/ai-forecast` (Shoes) and `/clothes/ai-forecast` (Clothes).
- Includes KPI summary cards, 7-day / 30-day horizon toggle, supplier lead-time selector, Store Vertical filter (enforcing shop-scoped isolation), Chart.js historical vs ML forecast timeline and stock-vs-demand bar charts, clickable AI insights, ML model evaluation table (MAE, RMSE, R²), filterable stock recommendation table, and a per-product daily projection modal.

---

## 7. API Endpoints Summary

| Prefix | Auth / Guard | Key Endpoints |
| --- | --- | --- |
| `/api/auth` | Public (rate-limited) / JWT | `POST /login`, `POST /register`, `POST /register-shop`, `GET /me`, `POST /refresh`, `POST /logout`, `POST /change-password` |
| `/api/shoes/*` | JWT + `Shoes` shop + RBAC | Products CRUD/publish/stock, Sales CRUD/refund/stats, Salesmen/attendance/salary |
| `/api/clothes/*` | JWT + `Clothes` shop + RBAC | Clothing Products CRUD/search/publish/stock, Sales CRUD/print/refund/stats, Staff/salary |
| `/api/suppliers` | JWT + Shop + RBAC | Suppliers CRUD, Purchase Orders create/receive/pay/cancel |
| `/api/finance` | JWT + Shop + RBAC | `GET /monthly`, `GET /month-detail`, `GET /forecast`, Expenses CRUD |
| `/api/online-orders` | JWT + Shop + RBAC | `GET /`, `GET /:id`, `PATCH /:id/status` |
| `/api/ai-inventory` | JWT + Shop + `reports.view \| stock.adjust` | `GET /health`, `GET /forecast?horizon=7\|30&leadTimeDays=7&refresh=1` |
| `/api/public/*` | Public (whitelisted + rate-limited) | `GET /shops`, `GET /shops/:slug`, `GET /shops/:slug/products`, `POST /shops/:slug/orders`, `POST /orders/lookup` |
| `/api/ml/*` (FastAPI) | Internal `127.0.0.1:8001` + `X-Internal-API-Key` | `GET /health`, `POST /api/ml/forecast` |

---

## 8. Setup & Running Locally

### Prerequisites
- **Node.js** 20+
- **Python** 3.10+
- **MongoDB** 4.2+ (Atlas or local)

### Installation
```powershell
cd MarketSuite_Store
npm run install:all

# Python AI Service setup (one-time)
cd ai-service
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
```

### Environment Files
- **`management/server/.env`:** Configure `MONGO_URI`, `JWT_SECRET` (32+ chars in production), `PORT=5000`, `CORS_ORIGIN=http://localhost:5173,http://localhost:5174`, `AI_SERVICE_URL=http://127.0.0.1:8001`, and `AI_SERVICE_API_KEY=dev-internal-ai-key`.
- **`store/.env`:** Configure `VITE_API_URL=` (empty in dev to use Vite proxy) and `VITE_PORTAL_URL=http://localhost:5173`.
- **`ai-service/.env`:** Configure `AI_SERVICE_HOST=127.0.0.1`, `AI_SERVICE_PORT=8001`, and `AI_SERVICE_API_KEY=dev-internal-ai-key`.

### Running All 4 Services
```powershell
npm run dev:api      # Backend API        -> http://localhost:5000
npm run dev:ai       # Python ML Service  -> http://127.0.0.1:8001
npm run dev:portal   # Management Portal  -> http://localhost:5173
npm run dev:store    # Customer Store     -> http://localhost:5174
```

*(Optional demo seed: `npm --prefix management/server run seed` followed by `npm --prefix management/server run seed:demo -- --yes`)*

---

## 9. Verification & Test Suite Status

| Suite | Command | Result | Coverage |
| --- | --- | --- | --- |
| Backend Unit Tests | `npm --prefix management/server run test:unit` | **32 / 32 passed** | Money math, password policy, RBAC permissions, slug rules, AI schema normalization & vertical isolation |
| AI Proxy & RBAC Tests | `npm --prefix management/server run test:ai` | **4 / 4 passed** | Cashier 403 block, cross-vertical 403 block, `shopId` scoping + `X-Internal-API-Key` header, 503 offline handling |
| Route Coverage Audit | `npm --prefix management/server run test:routes` | **120 / 120 routes verified** | 104 permission-guarded routes + 16 documented allow-listed routes |
| Python ML Pytest Suite | `ai-service\.venv\Scripts\python.exe -m pytest -v` | **4 / 4 passed** | `/health`, Shoes ML training & model selection, Clothes cold-start fallback, internal API key enforcement |
| Customer Store Tests | `npm --prefix store run test` | **38 / 38 passed** | Storefront pages, search/filters, cart, checkout, order tracking |
| Production Builds & Lint | `npm run check` | **Passed (Exit 0)** | `management/client` Vite build, `store` ESLint, TypeScript `tsc --noEmit`, and Vite build |
