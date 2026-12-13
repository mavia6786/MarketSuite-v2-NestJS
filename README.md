# MarketSuite & Storefront 🛍️👞👗

A comprehensive multi-shop retail management ecosystem featuring a NestJS + MongoDB Atlas ERP/POS portal alongside a customer-facing e-commerce storefront.

---

## 🌟 Architecture Overview

The repository is organized into a clean multi-app workspace:

```text
MarketSuite/
├── management/                 # Management & Administration Suite
│   ├── server/                 # NestJS + MongoDB Atlas API (Protected & Public API)
│   ├── client/                 # Owner, Admin & Staff ERP Portal (React + Vite)
│   └── docs/                   # Business and technical documentation
├── store/                      # Customer E-Commerce Storefront (React + Vite + TypeScript + Tailwind)
├── ai-service/                 # Python FastAPI + Scikit-learn Demand Forecasting ML Microservice
├── docs/                       # Project architecture, API specifications & session guides
├── package.json                # Root scripts to orchestrate development
└── README.md
```

| Component | Tech Stack | Description |
|---|---|---|
| **Storefront (`store/`)** | React 18, TypeScript, Vite, TailwindCSS | Public marketplace & individual shop storefronts. Customers can browse shops, filter categories, search products, manage cart, place online orders, and track order status in real time. |
| **Management API (`management/server/`)** | Node.js, NestJS 11, MongoDB Atlas, Mongoose 8, JWT | Multi-tenant ERP API powering shoes and clothing shops. Provides authenticated RBAC endpoints for POS, inventory, finance, suppliers, and staff, plus high-throughput public endpoints (`/api/public/*`). |
| **Management Portal (`management/client/`)** | React, Vite, TailwindCSS | Shop owners & staff portal with POS terminals, barcode scanning, stock ledger, sales reports, employee payroll, profit & loss, AI demand forecast dashboard, and online storefront toggle. |
| **AI Forecasting (`ai-service/`)** | Python, FastAPI, Pandas, NumPy, Scikit-learn | Internal ML microservice (`127.0.0.1:8001`) providing 7-day & 30-day demand forecasting, stockout risk scoring, reorder recommendations, and data-backed inventory insights. |

---

## ⚡ Quick start (5 steps)

1. `npm run install:all`
2. `cp management/server/.env.example management/server/.env` and set **`MONGO_URI`** (your MongoDB Atlas string) and **`JWT_SECRET`** (any long random text). Never commit `.env`.
3. `npm run seed` (demo shops, users, products with colours; logins are printed)
4. `npm run dev:api` (API on :5000), then `npm run dev:portal` (:5173) and `npm run dev:store` (:5174) in two more terminals
5. Open http://localhost:5173 (portal) and http://localhost:5174 (store)

> **Database note:** the lab guideline mentions PostgreSQL. This project deliberately uses **MongoDB Atlas** (Mongoose) instead. The backend was converted from Express to **NestJS**; see [management/server/README.md](management/server/README.md).

### What is new in this version
- **Backend in NestJS** (modules, guards, pipes, interceptors) on MongoDB Atlas; all old API routes kept.
- **Colour variants:** each colour of a product has its own picture and stock (e.g. Yellow 5, Blue 4, Red 3). The Store swaps the picture when the customer picks a colour; the POS/bill asks which colour was sold and lowers only that colour's stock; restock, returns and purchase orders work per colour.
- **Home delivery:** delivery settings per shop (fee, free above, days, cities, note), order flow Pending → Confirmed → Dispatched (rider/courier, tracking) → Out for delivery → Delivered (auto COD sale), Cancel / Returned with stock back, printable delivery slip, customer tracking and self-cancel while Pending.
- **Production hardening (v2):** `MONGO_URI` is required (Atlas only, no local fallback); every write endpoint validates its body (DTOs, 400 `VALIDATION` with field errors); shop registration needs owner name, phone, address and city; portal forms validate per field and hide buttons the user's role cannot use; Store footer has "Register your shop".

## 🚀 Key Features

### 🛒 Customer Storefront (`/store`)
- **Multi-Shop Discovery:** Browse and search all registered and active shops.
- **Dedicated Shop Pages:** Shop-specific catalogs with category tabs, search, and pagination.
- **Product Details & Colours:** Picking a colour swaps the product photo and shows that colour's stock; sizes, pricing and discounts.
- **Cart & Checkout:** Cart in local storage; checkout shows the shop's delivery fee, free-delivery threshold, delivery days and cities.
- **Order Tracking:** Pending → Confirmed → Dispatched → Out for delivery → Delivered (or Cancelled / Returned), rider or courier details, expected date, and cancel while Pending.

### 🏢 Management & ERP Portal (`/management`)
- **Point of Sale (POS):** Fast barcode scanning, custom discounts, sales returns, and receipt generation.
- **Dual-Domain Support:** Dedicated workflows tailored for **Shoe Stores** (sizes, pairs) and **Clothing Stores** (fabrics, sizes, colors).
- **Inventory & Stock Alerts:** Low-stock badges, stock adjustments, batch updates, and cost-price tracking.
- **Online Storefront Control:** Toggle your shop's online visibility and publish/unpublish products individually with a single switch.
- **Finance & Analytics:** Daily closing reports, cash drawers, profit/loss calculations, expense tracking, and supplier ledgers.
- **Staff & Payroll Management:** Attendance logging, commission tracking, salary calculations, and granular role-based permissions (Owner, Manager, Cashier, Salesman).

---

## ⚙️ Prerequisites

- **Node.js**: `v20.x` or later
- **Python**: `3.10+` (for the `ai-service/` ML microservice)
- **MongoDB Atlas** free cluster (or a local MongoDB for offline development)
- **Git**

---

## 🛠️ Installation & Setup

### 1. Clone the repository
```bash
git clone https://github.com/mavia6786/MarketSuite.git
cd MarketSuite
```

### 2. Install Dependencies
Install dependencies across all workspaces with one command:
```bash
npm run install:all
```

### 3. Environment Variables

#### Backend (`management/server/.env`)
Copy the example environment file:
```bash
cp management/server/.env.example management/server/.env
```
Configure your credentials:
```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/marketsuite?retryWrites=true&w=majority
JWT_SECRET=a_long_random_string_at_least_32_chars
CORS_ORIGIN=http://localhost:5173,http://localhost:5174
```

#### Storefront (`store/.env`)
*(Optional in local dev because Vite proxies `/api` to `localhost:5000`)*
```bash
cp store/.env.example store/.env
```

---

## 💻 Running the Application

Run all services simultaneously or in separate terminals:

```bash
# Terminal 1: Backend API (Port 5000)
npm run dev:api

# Terminal 2: Management Portal (Port 5173)
npm run dev:portal

# Terminal 3: Public Storefront (Port 5174)
npm run dev:store

# Terminal 4: AI Forecasting ML Service (Port 8001, internal)
npm run dev:ai
```

Access the applications:
- **Customer Storefront:** [http://localhost:5174](http://localhost:5174)
- **Management ERP Portal:** [http://localhost:5173](http://localhost:5173)
- **Backend API:** [http://localhost:5000](http://localhost:5000)

---

## 📦 Database Seeding & Migration

To populate demo shops, products, and users:

```bash
cd management/server

# Run seed script
npm run seed

# Seed full demo data
npm run seed:demo -- --yes

# Backfill slugs for existing shops (enables them for public storefront)
npm run migrate:slugs -- --yes
```

---

## 🧪 Testing & Code Quality

Run tests and type-checking across both workspaces:

```bash
# Check storefront (Linting, TypeScript compilation, Vitest suite, Vite build)
npm run check:store

# Check management (Backend typecheck, unit tests, route coverage, portal build)
npm run check:management
```

API integration suites (need a running API on a seeded database; raise rate limits for test runs: `AUTH_RATE_MAX=1000 API_RATE_MAX=100000 PUBLIC_RATE_MAX=100000 ORDER_RATE_MAX=1000`):

```bash
cd management/server
npm run test:http          # probe, authz, public, delivery, validation
npx newman run ../../docs/api/MarketSuite.postman_collection.json --env-var baseUrl=http://localhost:5000
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of this on every push: API (with a MongoDB service), portal, store and AI service. Latest results are in `docs/evidence/2026-12-13/`.

---

## 📚 Technical Documentation

Deep dive into the architecture and integration contracts:
- **[Project Report](docs/PROJECT_REPORT.md): lab report following the CS-301L guideline sections, with diagrams, test results and AI metrics.**
- [Postman collection](docs/api/MarketSuite.postman_collection.json): 58 requests with assertions.
- [Full Project Documentation](docs/PROJECT_DOCUMENTATION.md): Complete system & AI ML technical report.
- [Architecture Guide](docs/ARCHITECTURE.md): Multi-tenant architecture and data model design.
- [Public & Management API Integration](docs/API_INTEGRATION.md): Endpoint specifications and payload contracts.
- [Project Status & Roadmap](docs/PROJECT_STATUS.md): Milestones, progress, and completed sprints.
- [Session Handoff](docs/SESSION_HANDOFF.md): Developer notes and operational instructions.

---

## 📄 License

This project is licensed under the MIT License.
#   M a r k e t S u i t e - v 2 - N e s t J S  
 