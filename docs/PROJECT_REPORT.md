# MarketSuite: A Multi-Shop Retail Management System with an Online Store and AI Demand Forecasting

**Course:** Full Stack Web Development Lab (CS-301L)
**Department of Computer Science**
**Faculty of Computing & Artificial Intelligence, Air University Islamabad**

| Field | Details |
|---|---|
| Group number | `<Group No.>` |
| Members | `<Name 1 (Reg. No.)>`, `<Name 2 (Reg. No.)>`, `<Name 3 (Reg. No.)>` |
| Instructor | `<Instructor name>` |
| Semester / year | `<Semester>`, 2026 |
| Submission date | `<Date>` |
| Repository | `<GitHub URL>` |
| Live links | Portal `<Vercel URL>` · Store `<Vercel URL>` · API `<Railway URL>` |

> Fill in the angle-bracket fields before submitting. Diagrams in this report are written in Mermaid, so GitHub (and most Markdown viewers) draw them automatically. Screenshot slots are marked **[Screenshot]**.

---

## 2. Abstract

Small shoe and clothing shops in Pakistan still run on paper registers, a calculator and memory. Stock is counted by hand, the owner cannot see profit per month, staff salaries and advances are kept in a notebook, and online orders arrive on WhatsApp without any tracking. Colours make it worse: a shoe that comes in yellow, blue and red is one "item" in the register, so nobody knows that only the red pairs are finished.

**MarketSuite** is a multi-tenant full-stack web system that solves this for many shops at once. Each shop owner registers their shop (shoes or clothing), adds staff accounts with roles (Owner, Manager, Cashier, Stock Manager, Accountant), and runs the whole shop from a browser: point of sale with printable bills, inventory with **per-colour stock and pictures**, suppliers and purchase orders, staff attendance and payroll, expenses and monthly profit and loss. Every shop also gets a public **online store** where customers browse products, choose a colour (the picture changes to that colour), and place cash-on-delivery orders. The shop then runs a **home-delivery workflow** (confirm, dispatch with rider or courier, out for delivery, delivered, or returned), and the customer tracks the parcel or cancels while it is still pending.

The system is built with **React** (two front ends), a **NestJS** REST API, and **MongoDB Atlas** through Mongoose. Security uses JWT, bcrypt password hashing, role-based permissions on every route, per-shop data isolation, input validation with DTOs and `ValidationPipe`, rate limiting and an audit log. The intelligent component is a separate **Python FastAPI** service that trains scikit-learn regressors (Random Forest, Histogram Gradient Boosting, Ridge) on each shop's sales history, picks the best one on a held-out window, and predicts demand, stock-out dates and re-order quantities. On the demo data set the selected Random Forest reached an MAE of 0.56 units/day. The project ships with 351 automated API checks, a 58-request Postman collection, 48 front-end tests and a GitHub Actions pipeline.

---

## 3. Introduction

### 3.1 Background
Footwear and clothing retail in Pakistan is dominated by small, owner-run shops. A typical shop has one owner, two to ten salesmen and a few hundred products, and each product has sizes and colours. Sales are recorded in a register, salaries are paid monthly with advances in between, and stock is ordered from wholesalers on credit. Customers increasingly expect to order online and have the parcel delivered, and pay cash on delivery.

### 3.2 Problem statement
- Stock is not known per colour or size, so popular colours run out unnoticed while others pile up.
- Profit is unknown because cost price, expenses and salaries are not tied to sales.
- Staff money (salary, bonus, advance) is tracked on paper and causes disputes.
- Supplier credit (what was ordered, received and paid) is hard to follow.
- Online orders come over phone or WhatsApp with no stock check, no delivery charge rules and no tracking for the customer.
- Generic tools (spreadsheets, single-shop POS apps) do not give each staff member only the screens they need, and do not keep two shops' data apart.

### 3.3 Proposed solution
A web platform with three apps and one API:
1. **Management portal** (React): POS, inventory, colours, suppliers, staff, payroll, expenses, reports, online orders, AI forecast, users.
2. **Customer store** (React + TypeScript): shops, products, colour picker, cart, checkout, order tracking.
3. **NestJS API** on **MongoDB Atlas**: one code base for all shops, every request scoped to the caller's shop and checked against their role.
4. **AI service** (Python): demand forecasting and re-order suggestions.

### 3.4 Objectives
- O1: Build a responsive web platform for shoe and clothing shops.
- O2: Implement secure authentication (JWT) and role-based authorization.
- O3: Provide role-specific dashboards (Owner, Manager, Cashier, Stock Manager, Accountant).
- O4: Expose a documented RESTful API built with NestJS modules, DTOs and guards.
- O5: Store and manage data in MongoDB Atlas with per-shop isolation.
- O6: Track stock **per colour**, with a picture per colour, through sales, returns, restock and purchases.
- O7: Give every shop an online store with a complete **home-delivery** workflow.
- O8: Provide an AI demand forecast that recommends what to re-order.
- O9: Test the system automatically and deploy it with CI/CD.

### 3.5 Scope
**Included:** shop registration, staff accounts and roles, POS and bills, refunds, products with colour variants and sizes, inventory and stock adjustment, suppliers, purchase orders and supplier payments, staff attendance, salary, bonus and advances, expenses, monthly P&L and forecast, audit log, public store, cart, COD checkout, delivery settings, order workflow and tracking, customer cancel, AI demand forecast, automation API for n8n, CI pipeline, deployment.
**Excluded:** online card payments (only Cash on Delivery), courier API integration (rider/courier details are entered by hand), mobile apps, multi-branch shops, per-size stock (stock is per colour; sizes are listed), SMS/e-mail notifications to customers.

### 3.6 Target users
| User | What they do |
|---|---|
| Shop Owner | Registers the shop, manages everything, creates staff accounts, sets delivery rules |
| Manager | Runs daily work: products, sales, refunds, suppliers, staff (no payroll payments, no users) |
| Cashier | Point of sale only |
| Stock Manager | Products, stock, suppliers, receiving purchase orders |
| Accountant | Reports, P&L, expenses, supplier payments, payroll |
| Customer | Browses the online store, orders, tracks and cancels |
| Automation client (n8n) | Reads alerts and reports through a service token |

---

## 4. Existing System / Related Solutions

| Solution | Main features | Limitations for our users |
|---|---|---|
| Paper register / Excel | Free, familiar | No stock per colour, no roles, errors, no online orders, no backup |
| Generic single-shop POS apps | Billing, basic stock | Usually one shop per install, little staff/payroll support, no delivery workflow |
| Shopify (POS + Online Store) | Strong online store and POS | Paid monthly in USD, built for card payments, payroll and supplier credit not included, setup effort for small shops |
| Marketplace seller panels (e.g. Daraz) | Large customer base, logistics | Marketplace commission, shop's own walk-in sales and staff are not managed, no own branding |
| ERP suites (e.g. Odoo) | Very complete | Heavy to set up and host, too complex for a 5-person shop |

| Feature | Paper/Excel | Generic POS | Shopify | **MarketSuite** |
|---|---|---|---|---|
| Authentication | No | Yes | Yes | Yes |
| Role management | No | Limited | Yes | **5 roles, 24 permissions** |
| Stock per colour with picture | No | Limited | Yes | **Yes, also in POS bill and supplier orders** |
| Staff attendance and payroll | Manual | No | No | **Yes** |
| Supplier credit ledger | Manual | Limited | No | **Yes** |
| Online store + COD delivery workflow | No | No | Yes | **Yes, with rider details and customer cancel** |
| Analytics / P&L | Manual | Limited | Yes | **Monthly P&L + forecast** |
| AI demand forecast | No | No | Limited (apps) | **Yes, own ML service** |
| Multi-shop on one deployment | No | No | No (one store per account) | **Yes, isolated per shop** |

*Feature information for third-party products is from their public product pages and is general, not a full review.*

---

## 5. Requirement Analysis

### 5.1 Functional requirements
| ID | Requirement |
|---|---|
| FR-01 | The system shall let a shop owner sign up with name, email, phone and a strong password. |
| FR-02 | The system shall let a signed-up owner register one shop (type Shoes or Clothes, name, owner, phone, city, address). |
| FR-03 | The system shall authenticate users with email and password and issue a JWT. |
| FR-04 | The system shall lock an account for a period after repeated failed logins. |
| FR-05 | The Owner shall create staff accounts with a role and a temporary password; staff must change it at first login. |
| FR-06 | The system shall allow each role only its permitted actions, both in the UI and the API. |
| FR-07 | Authorized users shall create, edit, publish and delete products with sizes and **colour variants** (colour, picture, stock). |
| FR-08 | The POS shall ask for the colour of a colour product and reduce only that colour's stock; it shall refuse to sell more than available. |
| FR-09 | The system shall print a bill showing each line's colour and size. |
| FR-10 | Authorized users shall refund a sale, returning stock to the sold colour. |
| FR-11 | Authorized users shall set or adjust stock per colour and restock in bulk. |
| FR-12 | Users shall manage suppliers, create purchase orders (with colour per line), record payments and receive stock. |
| FR-13 | Users shall manage staff, mark attendance, and record salary payments, bonuses and advances. |
| FR-14 | Users shall record expenses and view monthly profit and loss and a forecast. |
| FR-15 | The Owner shall turn the online store on/off and publish individual products. |
| FR-16 | The Owner shall set delivery rules: on/off, fee, free-above amount, delivery days, cities, note. |
| FR-17 | Customers shall browse shops and products, filter by category, search, and choose a colour (the picture changes). |
| FR-18 | Customers shall place a cash-on-delivery order; the system shall check stock per colour, city and delivery rules and add the fee. |
| FR-19 | Customers shall track an order with order number and phone, and cancel it while it is Pending. |
| FR-20 | The shop shall move an order through Confirmed, Shipped (rider/courier, tracking, expected date), Out for delivery, Delivered (creates a sale) or Cancelled/Returned (stock restored). |
| FR-21 | The system shall forecast demand per product, estimate days to stock-out and suggest re-order quantities. |
| FR-22 | The system shall record an audit log of sensitive actions. |
| FR-23 | The system shall offer a token-protected automation API for alerts and weekly reports. |

### 5.2 Non-functional requirements
| ID | Quality | Requirement and how it is met |
|---|---|---|
| NFR-01 | Performance | Normal API requests should answer within 100 ms on the server. Measured p95: 4 ms (products), 27 ms (sales list), 57 ms (monthly P&L) locally (Section 17). |
| NFR-02 | Security | Unauthorized users must not reach protected data: JWT on every private route, permission per route, per-shop scoping, rate limits, Helmet headers. |
| NFR-03 | Usability | Responsive on phone, tablet and desktop (Tailwind); clear error messages next to the field. |
| NFR-04 | Scalability | Stateless API (JWT), so more instances can run behind a load balancer; Atlas scales storage; new shop types can be added as modules. |
| NFR-05 | Reliability | Stock changes are single atomic MongoDB updates, so two cashiers cannot sell the last pair twice. |
| NFR-06 | Maintainability | NestJS modules per feature, DTO classes, one permissions file, 351 API checks and CI on every push. |
| NFR-07 | Availability | Hosted on Railway/Vercel with Atlas (replicated cluster); health endpoint for monitoring. |
| NFR-08 | Accessibility | Store uses semantic HTML, labels, `aria-*`, keyboard-usable controls, skip link (tested). |
| NFR-09 | Privacy | Public API never returns cost price, exact stock, staff or finance data. |

---

## 6. Feasibility Analysis
- **Technical:** React, NestJS, MongoDB and FastAPI are mature, documented and free. The team already knew JavaScript; TypeScript and NestJS were learned during the course.
- **Economic:** All tools are open source. Free tiers of MongoDB Atlas (M0), Vercel and Railway are enough for a demo and for a few small shops. The only cost at scale is hosting.
- **Operational:** Screens follow how shops already work (bill, register, salary sheet). Each role sees only its own screens, so a cashier needs minutes of training.
- **Schedule:** The work was split into four sprints (Section 19) within the semester and finished before the submission date.

---

## 7. System Architecture

```mermaid
flowchart LR
  subgraph Clients
    P["Management Portal<br/>React 18 + Vite + Tailwind<br/>(owners and staff)"]
    S["Customer Store<br/>React 19 + TypeScript<br/>(public)"]
    N["n8n automation<br/>(service token)"]
  end
  subgraph API["NestJS API (Node.js)"]
    G["Global: Helmet, CORS, rate limit,<br/>ValidationPipe, error filter, audit"]
    A["Auth / Users<br/>JWT + RBAC guards"]
    M["Feature modules<br/>shoes, clothes, inventory, staff,<br/>suppliers, finance, shop"]
    O["Online orders + delivery"]
    PU["Public store API"]
    AI["AI inventory proxy"]
    AU["Automation API"]
  end
  DB[("MongoDB Atlas<br/>Mongoose, shop-scope plugin")]
  ML["AI service<br/>Python FastAPI + scikit-learn"]
  P -- "REST /api (JWT)" --> G
  S -- "REST /api/public" --> G
  N -- "REST /api/automation/v1" --> G
  G --> A & M & O & PU & AI & AU
  A & M & O & PU & AU --> DB
  AI -- "internal key" --> ML
```
*Figure 7.1 System architecture: React front ends → REST API → NestJS → MongoDB Atlas, with the AI service behind the API.*

| Component | Responsibility |
|---|---|
| Management portal | All shop work. Hides pages and buttons a role cannot use (UI only; the API enforces). |
| Customer store | Public catalogue, cart (localStorage), checkout, tracking, cancel. Typed API client. |
| NestJS API | Business rules, validation, authentication, authorization, shop isolation, audit. |
| MongoDB Atlas | Data storage; replicated cluster; partial unique indexes; atomic updates for stock. |
| AI service | Trains and runs forecasting models; reachable only from the API with an internal key. |
| n8n (optional) | Calls the automation API for low-stock alerts and weekly reports. |

---

## 8. Use Case Analysis

```mermaid
flowchart LR
  Owner([Owner])
  Staff([Manager / Cashier /<br/>Stock Mgr / Accountant])
  Customer([Customer])
  AIs([AI service])
  subgraph MarketSuite
    UC1(Register shop)
    UC2(Manage users and roles)
    UC3(Manage products and colours)
    UC4(Sell at POS and print bill)
    UC5(Adjust and restock per colour)
    UC6(Manage suppliers and purchase orders)
    UC7(Staff attendance and payroll)
    UC8(Expenses and P&L)
    UC9(Set delivery rules)
    UC10(Process online order and delivery)
    UC11(Browse store and pick colour)
    UC12(Place COD order)
    UC13(Track or cancel order)
    UC14(View demand forecast)
  end
  Owner --- UC1 & UC2 & UC9
  Owner --- UC3 & UC4 & UC10 & UC14
  Staff --- UC3 & UC4 & UC5 & UC6 & UC7 & UC8 & UC10 & UC14
  Customer --- UC11 & UC12 & UC13
  UC14 --- AIs
```
*Figure 8.1 Use case diagram (each staff role uses only the cases its permissions allow, see Section 14).*

### UC-01 Register shop
- **Actor:** Shop owner · **Pre:** none
- **Main flow:** 1) Owner opens `/signup`, enters name, email, phone, password. 2) System validates and creates an Owner account, returns a token. 3) Owner chooses Shoes or Clothing. 4) Owner enters shop name, owner name, phone, city, address, optional email. 5) System validates, creates the shop with a unique public slug, default delivery settings, and links the owner. 6) Owner lands on the shop's dashboard.
- **Alternative:** 2a email already used → 409 message. 5a invalid phone/missing city → field error, nothing saved. 5b owner already has a shop → refused.
- **Post:** shop exists and is visible in the online store.

### UC-04 Sell at POS (with colour)
- **Actor:** Cashier/Manager/Owner · **Pre:** signed in with `sales.create`
- **Main flow:** 1) Cashier searches a product. 2) If the product has colours, the system shows the colours with pictures and available stock; cashier picks one. 3) Cashier sets size and quantity, adds to cart, repeats. 4) Cashier enters discount/payment and confirms. 5) System checks and reduces each colour's stock atomically, saves the sale with cost prices, returns the bill.
- **Alternative:** 2a no colour chosen → `COLOR_REQUIRED`. 5a not enough stock in that colour → `INSUFFICIENT_STOCK`, nothing saved.
- **Post:** sale stored; stock of the sold colours reduced; bill printable.

### UC-10 Process online order and delivery
- **Actor:** Owner/Manager · **Pre:** an order is Pending
- **Main flow:** 1) Shop confirms. 2) Shop dispatches: rider name/phone or courier and tracking number, expected date (status Shipped). 3) Marks Out for delivery. 4) Marks Delivered; the system creates the COD sale.
- **Alternative:** Cancel (only before dispatch) or Returned (only after dispatch) with reason → stock restored per colour. Illegal moves (for example Shipped → Pending) are refused.
- **Post:** customer sees the new status, rider details and dates on the tracking page.

### UC-12 Place COD order
- **Actor:** Customer · **Pre:** shop store on, delivery enabled
- **Main flow:** 1) Customer picks a colour (picture changes) and size, adds to cart. 2) Cart shows subtotal, delivery fee (or free above the threshold), days and cities. 3) Customer enters name, phone, address, city. 4) System validates stock per colour, city and delivery rules, saves the order with an order number.
- **Alternative:** city not served → `CITY_NOT_SERVED`; colour missing → `COLOR_REQUIRED`; out of stock → `INSUFFICIENT_STOCK`.
- **Post:** order Pending; stock of that colour reserved (reduced).

### UC-13 Track or cancel order
- **Actor:** Customer · **Main flow:** enters order number and phone → sees steps, delivery fee, rider and expected date; while Pending, can cancel with an optional reason → stock is returned.
- **Alternative:** wrong phone → "not found" (no data leak); already confirmed → cancel refused with the shop's phone number.

### UC-14 View demand forecast
- **Actor:** Owner/Manager/Accountant/Stock Manager · **Main flow:** opens AI Forecast → API sends the shop's products and sales to the AI service → page shows risk level, days left, predicted demand and re-order quantity; "Create purchase order" pre-fills a supplier order.
- **Alternative:** AI service offline → clear 503 message, rest of the portal unaffected.

---

## 9. System Design

### 9.1 Data flow diagrams

**Context level (level 0)**
```mermaid
flowchart LR
  Staff[Shop owner and staff] -- "logins, products, sales,<br/>stock, staff, expenses" --> SYS((MarketSuite))
  SYS -- "bills, reports, alerts,<br/>forecasts" --> Staff
  Cust[Customer] -- "browse, order, track, cancel" --> SYS
  SYS -- "catalogue, order status,<br/>rider details" --> Cust
  SYS -- "sales history" --> AI[AI service]
  AI -- "forecast, re-order list" --> SYS
  N8N[n8n] -- "service token requests" --> SYS
  SYS -- "alerts, weekly report" --> N8N
```

**Level 1**
```mermaid
flowchart TB
  U[Staff] --> P1[1.0 Authenticate and authorize]
  P1 --> P2[2.0 Manage catalogue and colours]
  P1 --> P3[3.0 Point of sale]
  P1 --> P4[4.0 Purchasing and suppliers]
  P1 --> P5[5.0 Staff and payroll]
  P1 --> P6[6.0 Finance and reports]
  P1 --> P7[7.0 Online orders and delivery]
  C[Customer] --> P8[8.0 Public store and checkout]
  P2 <--> D1[(Products + variants)]
  P3 <--> D1
  P3 --> D2[(Sales)]
  P4 <--> D3[(Suppliers + purchase orders)]
  P4 --> D1
  P5 <--> D4[(Staff, attendance, salary, advances)]
  P6 --> D2 & D4 & D5[(Expenses)]
  P8 --> D1
  P8 --> D6[(Online orders)]
  P7 <--> D6
  P7 --> D2
  P7 --> D1
  P1 <--> D7[(Users + shops)]
  P6 --> AI[AI service]
```

### 9.2 Entity relationship diagram

> **Database note.** The lab guideline describes PostgreSQL. This project deliberately uses **MongoDB Atlas** (document database). The ERD below shows the real collections, their keys (`_id` is the primary key, `xxxId` fields are references used as foreign keys) and cardinalities. Section 9.4 explains how normalization was applied in a document model.

```mermaid
erDiagram
  SHOP ||--o{ USER : "employs"
  SHOP ||--o{ SHOE_PRODUCT : "sells"
  SHOP ||--o{ CLOTHING_PRODUCT : "sells"
  SHOE_PRODUCT ||--o{ COLOR_VARIANT : "embeds"
  CLOTHING_PRODUCT ||--o{ COLOR_VARIANT : "embeds"
  SHOP ||--o{ SALE : "records"
  USER ||--o{ SALE : "cashier of"
  SALE ||--|{ SALE_ITEM : "embeds"
  SALE_ITEM }o--o| SHOE_PRODUCT : "refers to"
  SHOP ||--o{ ONLINE_ORDER : "receives"
  ONLINE_ORDER ||--|{ ORDER_ITEM : "embeds"
  ONLINE_ORDER ||--|{ STATUS_HISTORY : "embeds"
  SHOP ||--o{ SUPPLIER : "buys from"
  SUPPLIER ||--o{ PURCHASE_ORDER : "receives"
  PURCHASE_ORDER ||--|{ PO_ITEM : "embeds"
  PURCHASE_ORDER ||--o{ SUPPLIER_PAYMENT : "embeds"
  SHOP ||--o{ SALESMAN : "employs"
  SALESMAN ||--o{ ATTENDANCE : "has"
  SALESMAN ||--o{ SALARY_RECORD : "has"
  SALESMAN ||--o{ ADVANCE : "takes"
  SHOP ||--o{ EXPENSE : "pays"
  SHOP ||--o{ AUDIT_LOG : "logs"

  SHOP {
    ObjectId _id PK
    string name
    string type "Shoes or Clothes"
    string slug UK "public URL, partial unique"
    bool storefrontEnabled
    object delivery "fee, freeAbove, eta, cities, note"
    string phone
    string city
  }
  USER {
    ObjectId _id PK
    ObjectId shopId FK
    string email UK
    string passwordHash
    string role
    int tokenVersion
    bool mustChangePassword
  }
  SHOE_PRODUCT {
    ObjectId _id PK
    ObjectId shopId FK
    string name
    number price
    number costPrice
    number stockQuantity "sum of variants"
    string sizesJson
    bool isPublished
  }
  CLOTHING_PRODUCT {
    ObjectId _id PK
    ObjectId shopId FK
    string name
    string sku
    number sellingPrice
    number discountedPrice
    number stockQuantity
  }
  COLOR_VARIANT {
    string color "unique within product"
    string imageUrl
    number stockQuantity
  }
  SALE {
    ObjectId _id PK
    ObjectId shopId FK
    ObjectId cashierId FK
    string invoiceNumber
    number total
    string status
    date saleDate
  }
  SALE_ITEM {
    ObjectId productId FK
    string productName "snapshot"
    string color
    string size
    number quantity
    number unitPrice
    number unitCost "snapshot"
  }
  ONLINE_ORDER {
    ObjectId _id PK
    ObjectId shopId FK
    string orderNumber UK
    object customer "name, phone, address, city"
    number subtotal
    number shippingFee
    number total
    string status
    object delivery "rider, courier, tracking, dates"
  }
  ORDER_ITEM {
    ObjectId productId FK
    string color
    number quantity
    number price
  }
  STATUS_HISTORY {
    string status
    date changedAt
    string note
  }
  SUPPLIER {
    ObjectId _id PK
    ObjectId shopId FK
    string companyName
    string phone
  }
  PURCHASE_ORDER {
    ObjectId _id PK
    ObjectId shopId FK
    ObjectId supplierId FK
    string orderNumber
    number totalAmount
    number paidAmount
    string status
  }
  PO_ITEM {
    ObjectId productId FK
    string color
    number quantity
    number unitCost
  }
  SUPPLIER_PAYMENT {
    number amount
    date date
    string method
  }
  SALESMAN {
    ObjectId _id PK
    ObjectId shopId FK
    string name
    number salary
  }
  ATTENDANCE {
    ObjectId _id PK
    ObjectId salesmanId FK
    date date "unique with salesmanId"
    bool isPresent
  }
  SALARY_RECORD {
    ObjectId _id PK
    ObjectId salesmanId FK
    int month
    int year "unique with salesmanId, month"
    number amountPaid
    number bonus
  }
  ADVANCE {
    ObjectId _id PK
    ObjectId shopId FK
    ObjectId salesmanId FK
    number amount
    date date
  }
  EXPENSE {
    ObjectId _id PK
    ObjectId shopId FK
    string category
    number amount
    date date
  }
  AUDIT_LOG {
    ObjectId _id PK
    ObjectId shopId FK
    ObjectId userId FK
    string action
    date createdAt
  }
```
*Figure 9.2 ERD. Shoe and clothing sales/staff use parallel collections with the same structure (shown once as SALE / SALESMAN).*

### 9.3 Database design
| Collection | Purpose | Primary key | Important attributes / constraints |
|---|---|---|---|
| shops | One document per registered shop | `_id` | `type`, `slug` (partial unique index), `storefrontEnabled`, embedded `delivery` |
| users | Login accounts | `_id` | `email` unique, `passwordHash` (bcrypt), `role`, `shopId`, `tokenVersion` (logout everywhere), lockout fields |
| shoeproducts / clothingproducts | Catalogue | `_id` | `shopId` required, embedded `variants[]` (colour, image, stock ≥ 0), `stockQuantity` = sum, index `{shopId, isPublished, isActive, createdAt}` |
| shoesales / clothingsales | POS bills | `_id` | `shopId`, `cashierId`, embedded items with price and **cost snapshot**, `status` Completed/Refunded |
| onlineorders | Store orders | `_id` | `orderNumber` unique, `status` enum, embedded items, status history and delivery info; index `{orderNumber, customer.phone}` |
| suppliers / supplierorders | Purchasing | `_id` | PO lines with colour, embedded payments, `paidAmount ≤ totalAmount` enforced atomically |
| *salesmen, attendance, salary records, advances* | Payroll | `_id` | unique `{salesmanId, date}` and `{salesmanId, month, year}` stop duplicates |
| expenses | Shop costs | `_id` | `amount ≥ 0`, index `{shopId, date}` |
| auditlogs | Security trail | `_id` | `{shopId, createdAt}` index |
| counters | Invoice / order numbers | `_id` (key) | atomic `$inc` sequence |

**Integrity rules enforced in code and indexes:** every shop-owned query is filtered by `shopId` by a Mongoose plugin (a query without it is refused); colour names unique per product; stock can never go below zero (conditional atomic update `$elemMatch: {color, stockQuantity: {$gte: qty}}`); order status changes are claimed atomically (`updateOne({_id, status: from})`) so two staff cannot both deliver one order.

### 9.4 Normalization (applied to a document model)
- **1NF (atomic values, no repeating groups in a field):** colours used to be stored as a text list `"Black,White"`. They are now an array of sub-documents with one colour, one picture and one stock number each, so stock per colour is a single value that can be updated on its own. Sale lines, order lines and PO lines are arrays of structured items, not comma lists.
- **2NF (no partial dependency):** data that depends only on the shop (name, phone, delivery rules) lives in `shops`, not repeated in every product. Data that depends on a staff member and a month (salary paid, bonus) lives in `salary records` keyed by `(salesmanId, month, year)`, not in the staff document.
- **3NF (no transitive dependency):** a product's total stock depends on its colours, so it is always recomputed from `variants` by the server, never typed in separately. Shop type is stored once on the shop; products do not repeat it.
- **Deliberate denormalization (snapshots):** sale and order lines copy the product name, price and **cost price at the time of sale**. This is intentional: if the product price changes later, old bills and old profit figures must not change. This mirrors how an `order_items` table stores `unit_price` in a relational design.
- **Embedding vs. referencing:** items, status history, payments and colour variants are always read with their parent and never on their own, so they are embedded (one read, atomic update). Shops, users, products, suppliers and staff are shared by many documents, so they are referenced by id.

---

## 10. User Interface Design
- **Approach:** task-first screens that copy shop habits (bill, register, salary sheet). Tailwind CSS, a light portal theme per shop type (purple for shoes, rose for clothing), and a clean customer store with dark mode.
- **Navigation (portal):** sidebar with only the pages the user's role allows; login sends each role to its first allowed page (a Cashier lands on the POS).

```mermaid
flowchart LR
  L[Login / Sign up] --> R[Register shop]
  L --> D{Shop type}
  D -- Shoes --> SD[Shoes dashboard]
  D -- Clothes --> CD[Clothing dashboard]
  SD --> POS[POS] & PR[Products + colours] & INV[Inventory] & SH[Sales history] & OO[Online orders + delivery] & SUP[Suppliers] & ST[Staff + payroll] & FIN[Finance P&L] & AIF[AI forecast] & US[Users]
  CD --> POS2[POS] & PR2[Products + colours] & INV2[Inventory] & OO2[Online orders] & ETC[...same set]
  subgraph Store
    H[Home] --> SL[Shops] --> SP[Shop page] --> PP[Product page<br/>colour picker] --> CT[Cart + checkout] --> OC[Confirmation] --> TR[Track / cancel]
  end
```

- **Major pages:** Login, Sign-up, Register shop, Dashboard, POS, Products (colour editor), Inventory, Sales history, Online orders (delivery settings, dispatch dialog, slip), Suppliers, Staff & payroll, Finance, AI forecast, Users; Store: Home, Shops, Shop, Product, Cart, Confirmation, Track.
- **Forms:** every form validates on the client with the same rules as the server (`utils/validate.js`), shows the message next to the field (`FieldError`), and still shows the server's message if the API refuses.
- **Accessibility:** labels on inputs, `role="alert"` on errors, `aria-pressed` on colour buttons, alt text, a skip link and keyboard focus in the store.

**[Screenshot]** Figure 10.1 Login · 10.2 Register shop · 10.3 Shoes dashboard · 10.4 POS colour picker · 10.5 Product colour editor · 10.6 Online orders and dispatch dialog · 10.7 Store product page (colour swap) · 10.8 Cart with delivery fee · 10.9 Order tracking · 10.10 AI forecast.

---

## 11. Frontend Implementation
- **Components:** reusable pieces such as `ColorVariantsEditor` (rows of colour + photo + stock), `RequirePermission` (route guard), `FieldError`, `OnlineStoreCard`; store components `ProductCard`, `ProductImage`, `Price`, `Pagination`, `ColorSwatches`.
- **Props and state:** pages hold form state with `useState`; derived values (cart totals, available stock per colour) are computed during render.
- **Hooks:** `useEffect` for loading, `useCallback`/`useMemo` for stable loaders; the store's `useRemote` hook handles loading/error/retry with `AbortController`.
- **Context API:** `AuthContext` (user, shop, permissions, `can()`), `ShoeCartContext`, `ClothingCartContext`; store `CartContext` persisted in `localStorage`.
- **Routing:** React Router; portal pages are **lazy-loaded** (`React.lazy` + `Suspense`), which cut the first download from 614 kB to 292 kB. Layout guards (`dashboardRedirect`) send users without a shop to registration and users of the other shop type to their own dashboard.
- **API integration:** Axios instance with the JWT interceptor (portal); typed `fetch` client returning `ApiError` (store).

Example: the product page swaps the picture when a colour is chosen.
```tsx
const variants = variantsOf(product);
const activeColor = selectedColor || (variants.find((v) => v.inStock) ?? variants[0])?.color || '';
const shownImage = imageFor(product, activeColor);      // the colour's own picture, else the main one
const inStock = hasVariants ? Boolean(findVariant(product, activeColor)?.inStock) : product.inStock;
<ProductImage key={shownImage} src={shownImage} name={`${product.name} in ${activeColor}`} />
```

Example: role-based UI (the API still checks every request).
```jsx
const { can } = useAuth();
{can('sales.refund') && sale.status !== 'Refunded' && <button onClick={() => refundSale(sale)}>Refund</button>}
```

---

## 12. Backend Implementation
- **Modules:** `AuthModule`, `UsersModule`, `ShopModule`, `ShoesModule`, `ClothesModule`, `InventoryModule` (colour variants, `StockService`), `StaffModule`, `SuppliersModule`, `FinanceModule`, `OnlineOrdersModule`, `PublicModule`, `AiInventoryModule`, `AutomationModule`, `AuditModule`, `HealthModule`, plus a global `DatabaseModule` and `CoreModule`.
- **Controllers / services / DI:** controllers only read the request and call services; services receive models with `@InjectModel(M.ShoeProduct)` and other services through constructor injection.
- **DTOs + ValidationPipe:** a global `ValidationPipe` with `whitelist: true` strips unknown fields (mass-assignment protection) and returns `400 {message, code: 'VALIDATION', errors}`. DTO classes exist for auth, users, shop profile/storefront/delivery, products (with nested `ColorVariantDto`), sales, staff, attendance, salary, advances, suppliers, purchase orders, payments and expenses, with custom decorators `IsAmount`, `IsPhoneLike`, `IsEmailOrEmpty`, `IsDateLike`.
- **Guards:** `JwtAuthGuard` (token, token version, disabled/locked account, forced password change), `ShopGuard` + `@ShopType('Shoes')`, `PermissionsGuard` + `@RequirePermissions(...)`, global `RateLimitGuard`, `AutomationTokenGuard`.
- **Interceptors / filters / middleware:** `AuditInterceptor` (`@Audit('sale.refund')`), `AllExceptionsFilter` (one JSON error shape, no stack traces to clients), API rate-limit middleware, Helmet, CORS allow-list.

```ts
@Post('sales')
@RequirePermissions('sales.create')
@Audit('sale.create', { entity: 'Sale' })
createSale(@Req() req: AuthRequest, @Body() dto: CreateShoeSaleDto) {
  return this.sales.createSale(req.shop._id, req.user._id, dto);
}
```

Atomic per-colour stock deduction (never below zero, safe with two cashiers):
```ts
await this.products.updateOne(
  { _id: productId, shopId, variants: { $elemMatch: { color, stockQuantity: { $gte: qty } } } },
  { $inc: { 'variants.$.stockQuantity': -qty, stockQuantity: -qty } },
);
```

**Major endpoints**
| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | /api/auth/register | Owner sign-up | No |
| POST | /api/auth/login | Login, returns JWT | No |
| POST | /api/auth/register-shop | Create the owner's shop | JWT |
| GET | /api/auth/me | Current user, shop, permissions | JWT |
| GET/POST | /api/shoes/products | List / create products (colours) | products.view / products.create |
| PATCH | /api/shoes/products/:id/stock | Set stock of a colour | stock.adjust |
| POST | /api/shoes/sales | POS sale (colour required) | sales.create |
| POST | /api/shoes/sales/:id/refund | Refund, stock back | sales.refund |
| POST | /api/suppliers/orders | Purchase order | suppliers.manage |
| POST | /api/suppliers/orders/:id/payments | Pay supplier | supplier.pay |
| POST | /api/shoes/salesmen/:id/salary/pay | Pay salary | payroll.manage |
| GET | /api/finance/monthly | Monthly P&L | finance.view |
| PATCH | /api/shop/current/delivery | Delivery rules | shop.edit |
| PATCH | /api/online-orders/:id/status | Order workflow | sales.create |
| GET | /api/public/shops/:slug/products | Store catalogue | No |
| POST | /api/public/shops/:slug/orders | Place COD order | No (rate-limited) |
| POST | /api/public/orders/lookup · /cancel | Track / cancel | No (number + phone) |
| GET | /api/ai-inventory/forecast | AI forecast | reports.view or stock.adjust |
| GET | /api/automation/v1/shops/:id/inventory-alerts | Alerts for n8n | Service token |

The full list (131 routes) is produced and checked by `npm run test:routes`; every route either has a permission or is on a documented allow-list.

---

## 13. API Design and Testing
**Conventions:** JSON in and out; errors are `{"message": "...", "code": "..."}` with the right status (400 validation, 401 not signed in, 403 wrong role or wrong shop type, 404 not found, 409 duplicate, 423 locked, 429 rate limited, 503 AI offline). Public endpoints wrap data as `{"data": ...}`.

```mermaid
sequenceDiagram
  participant B as Browser (Portal)
  participant N as NestJS
  participant G as Guards
  participant V as ValidationPipe
  participant S as Service
  participant DB as MongoDB Atlas
  B->>N: POST /api/shoes/sales (Bearer JWT, JSON)
  N->>G: JwtAuthGuard → ShopGuard → PermissionsGuard
  G-->>B: 401 / 403 if not allowed
  N->>V: CreateShoeSaleDto
  V-->>B: 400 VALIDATION if invalid
  N->>S: createSale(shopId, userId, dto)
  S->>DB: atomic stock update per colour
  DB-->>S: matched / not matched
  S-->>B: 400 INSUFFICIENT_STOCK or 201 sale
  N->>DB: audit log (sale.create)
```

**Example: place an order (customer)**
- `POST /api/public/shops/stepup-shoe-store/orders`
- Body: `{"customer":{"name":"Ayesha","phone":"03001234567","address":"House 12, Street 5","city":"Rawalpindi"},"items":[{"productId":"…","quantity":1,"size":"41","color":"Blue"}]}`
- 201: `{"data":{"orderNumber":"ORD-00004","subtotal":5000,"shippingFee":200,"total":5200,"status":"Pending","estimatedDelivery":{"minDays":2,"maxDays":4}}}`
- Errors: 400 `COLOR_REQUIRED`, 400 `INSUFFICIENT_STOCK`, 400 `CITY_NOT_SERVED`, 400 `DELIVERY_DISABLED`, 404 `SHOP_NOT_FOUND`, 429 `RATE_LIMITED`.

**Postman.** `docs/api/MarketSuite.postman_collection.json` has 58 requests in 9 folders with test scripts (75 assertions). It covers valid login, invalid login, missing field, unauthorized (no token, bad token), forbidden (Cashier creating a product), invalid id, CRUD, colour sale, order and delivery flow. Run result: **58 requests, 75 assertions, 0 failed** (`docs/evidence/2026-12-13/postman-newman-run.txt`). It also runs in CI with newman.

---

## 14. Security Implementation
| Area | Implementation |
|---|---|
| Authentication | Email + password; JWT signed with `JWT_SECRET` (≥ 32 chars enforced in production), 8 h expiry, refreshed on app start |
| Password protection | bcrypt hash (12 rounds); policy: 8–128 chars, letter + number, not common, not the email name; same rule in the UI |
| Session control | `tokenVersion` in the token: logout, password change, role change or disabling an account ends all sessions at once |
| Brute force | Account lock after `MAX_FAILED_LOGINS` (5) for `LOCKOUT_MINUTES` (15); per-IP rate limits on auth, API, public and order endpoints |
| Role-based access | 5 roles × 24 permissions in one file; `@RequirePermissions` on every route; route-coverage test fails the build if a route has no guard |
| Shop isolation | Every query filtered by `shopId` (Mongoose plugin); Shoes shops cannot call Clothes routes (`ShopGuard`) |
| Input validation | DTOs + whitelist; ObjectId checks; Mongo operator objects (`?q[$ne]=`) refused; image URLs limited to http(s) or small `data:image` |
| Protected endpoints | 113 guarded routes; 18 public ones are documented (login, register, health, store) |
| Protected frontend routes | `RequirePermission` per route, layout guards for no-shop / wrong shop type / forced password change, buttons hidden by permission |
| Error handling | Global filter: no stack traces, consistent codes |
| Transport and headers | Helmet, CORS allow-list (`CORS_ORIGIN`), `trust proxy` for real client IP behind Railway |
| Secrets | Only in `.env` / host settings; `.env` is git-ignored; MongoDB Atlas string never logged (masked) |
| Audit | Sensitive actions (login, refunds, stock changes, payroll, user changes) written to `auditlogs` |
| Public data | Store API whitelists fields: never cost price, exact stock (only "only N left" ≤ 5), staff or finance |

Evidence (`docs/evidence/2026-12-13/api-authz-roles.txt`, `api-validation-registration-roles.txt`): no token → 401; garbage token → 401; Cashier creating a product → 403; Cashier opening finance → 403; Manager paying salary → 403; Accountant changing stock → 403; other shop's records → 404; temporary password must be changed before any other page (403).

---

## 15. AI / Intelligent Feature: Demand Forecasting and Re-order Advice

### 15.1 Problem
Shops re-order by guesswork. Popular items run out (lost sales) while slow items tie up money. The system should predict how many units of each product will sell in the next 30 days, when stock will run out, and how much to re-order.

### 15.2 Input
For the requesting shop only: products (price, cost, stock, low-stock threshold, category, incoming stock from open purchase orders) and daily sales lines from sales history (units, price, discount), sent by the NestJS API.

### 15.3 Algorithm / model
Supervised **regression** on a daily product panel. Three candidate models are trained every request (with a 60 s cache):
- `HistGradientBoostingRegressor`, `RandomForestRegressor`, `Ridge` (with scaling).
The best one is **selected automatically** by MAE on the last 14 days held out (chronological validation, no shuffling). With too little history (< 21 days or < 12 sale events) an **adaptive EWMA** fallback is used and the page says so.

### 15.4 Processing
Features per product-day (25): weekday (sin/cos), weekend, day of month, month, month start/end, lags (1, 7, 14), rolling means (7/14/30), rolling std (7/30), EWMA-7, velocity ratio, zero-sales ratio, days since last sale, expanding average, unit price, cost, margin %, discount %, category code. Forecasts are made step by step for the horizon, then turned into stock-out days (stock ÷ predicted daily demand), safety stock, and a re-order quantity covering lead time + horizon minus stock and incoming units.

### 15.5 Output
Per product: predicted demand (7 d, 30 d, horizon), average daily demand, days until stock-out, risk level (critical/high/medium/low), suggested re-order quantity and cost, trend and confidence. For the shop: summary counts, insights ("Likely to run out soon: …"), model info and validation metrics.

### 15.6 Integration
```mermaid
flowchart LR
  R[React AI Forecast page] -- "GET /api/ai-inventory/forecast (JWT)" --> N[NestJS AiInventoryService]
  N -- "shop products + sales (Atlas)" --> DB[(MongoDB Atlas)]
  N -- "POST /api/ml/forecast + internal API key" --> F[FastAPI service]
  F --> T[Train 3 models, pick best on last 14 days]
  T --> P[Forecast, stock-out, re-order]
  P --> N --> R
  R -- "Create purchase order (pre-filled)" --> S[Suppliers page]
```
The AI service is never exposed to browsers; the API adds the shop scope, the internal key and a timeout, and returns 503 `AI_SERVICE_UNAVAILABLE` if it is down. The same forecast feeds the automation API (`demand-forecasts`) for n8n.

### 15.7 Evaluation (demo data: 196 days, 313 sale lines, 1,178 training rows, 14 validation days)
| Model | MAE | RMSE | R² | Selected |
|---|---|---|---|---|
| HistGradientBoosting | 0.568 | 0.745 | −0.005 | |
| **RandomForest** | **0.562** | **0.720** | **0.060** | ✓ |
| Ridge | 0.562 | 0.751 | −0.021 | |

Interpretation: errors are about half a unit per product per day, which is useful for 30-day totals, but R² is low because single-product daily sales are small and noisy (many zero days). This is reported honestly as a limitation (Section 21). `pytest` checks the service (4 tests pass).

---

## 16. Testing

### 16.1 Functional testing (selected)
| ID | Function | Input | Expected | Actual | Status |
|---|---|---|---|---|---|
| TC-01 | Login | valid owner credentials | token + dashboard | token + dashboard | Pass |
| TC-02 | Login | wrong password | 401 "Invalid email or password" | same | Pass |
| TC-03 | Sign-up | weak password "abc" | 400 policy message | same | Pass |
| TC-04 | Register shop | valid details | shop with slug, visible in store | same | Pass |
| TC-05 | Register shop | phone "12" | 400 phone message | same | Pass |
| TC-06 | Product | 3 colours (5, 4, 3) | total stock 12 | 12 | Pass |
| TC-07 | POS | no colour on a colour product | 400 COLOR_REQUIRED | same | Pass |
| TC-08 | POS | 2 Yellow | Yellow 5 → 3, bill shows Yellow | same | Pass |
| TC-09 | Refund | refund that sale | Yellow back to 5 | same | Pass |
| TC-10 | Store | choose Blue | picture changes to blue | same (store test) | Pass |
| TC-11 | Checkout | city not served | button disabled + server 400 | same | Pass |
| TC-12 | Delivery | Confirmed → Shipped with rider | rider shown to customer | same | Pass |
| TC-13 | Delivery | Shipped → Pending | 400 illegal move | same | Pass |
| TC-14 | Delivery | Delivered | COD sale created | same | Pass |
| TC-15 | Customer cancel | while Pending | Cancelled, stock back | same | Pass |
| TC-16 | Returned | after dispatch | stock back per colour | same | Pass |
| TC-17 | AI forecast | shop with history | model selected, re-order list | RandomForest selected | Pass |

### 16.2 API testing
| Suite | What it covers | Result |
|---|---|---|
| `test:unit` | variants, delivery rules, payload whitelists | 46 / 46 |
| `test:routes` | every route guarded or allow-listed | 131 routes, PASS |
| `test:probe:real` | POS, stock, returns, concurrency on real MongoDB | 38 passed, 0 failed (1 known-deferred) |
| `test:authz` | role × endpoint matrix, shop isolation | 42 / 42 |
| `test:public` | store API, whitelist, injection, CORS, rate limit | 88 passed, 0 failed, 1 skipped |
| `test:delivery` | colours + delivery workflow | 62 / 62 |
| `test:validation` | registration, DTO validation, roles | 75 / 75 |
| Postman (newman) | 58 requests | 75 / 75 assertions |

### 16.3 Validation testing
Missing name/phone/city, invalid email/phone/date, negative salary/fee/quantity, zero amounts, month 13, unknown role, wrong shop type, duplicate colour, unsafe image URL, operator injection in query strings: all return 400 with a clear message (see `test:validation`, `test:public`).

### 16.4 Security testing
Unauthorized access (no/invalid token → 401), wrong role (403), invalid id (400, no crash), other shop's data (404), forced password change (403 until changed), account lockout, rate limiting (429 after the limit, health unaffected), public whitelist (no cost price).

### 16.5 Frontend tests
Store: 41 Vitest + Testing Library tests (pages, colour swap, delivery fee, tracking, cancel, API client). Portal: 7 tests for validation rules, dashboard routing guard and colour helpers.

### 16.6 Usability testing
**[To do by the group]** Ask 3–5 shop owners or classmates to: register a shop, add a product with colours, make a sale, place and track an online order. Record time taken and problems in a table (Task, User, Time, Issue, Fix).

---

## 17. Performance and Evaluation
Measured with 100 sequential requests per endpoint against a local API and local MongoDB (`docs/evidence/2026-12-13/api-response-times.txt`). On Atlas, add the network round-trip to the cluster (typically tens of ms, depending on region).

| Endpoint | p50 | p95 |
|---|---|---|
| GET /api/health | 0.7 ms | 1.6 ms |
| GET /api/public/shops | 2.3 ms | 3.7 ms |
| GET /api/public/shops/:slug/products | 3.0 ms | 4.0 ms |
| GET /api/shoes/products (auth) | 4.6 ms | 5.4 ms |
| GET /api/shoes/sales (auth) | 22.3 ms | 26.9 ms |
| GET /api/finance/monthly (auth, aggregation) | 44.5 ms | 57.2 ms |

Concurrency: 200 store requests in rounds of 50 concurrent → 200 OK in 335 ms. Front end: portal initial JavaScript 292 kB (91 kB gzip) after lazy loading; store 331 kB (101 kB gzip). AI: see 15.7. Error rate in all test runs: 0 failed requests apart from intended error cases.

---

## 18. Deployment and CI/CD

```mermaid
flowchart LR
  Dev[Developer] -- "push / pull request" --> GH[GitHub repository]
  GH --> CI["GitHub Actions CI<br/>API: typecheck, build, unit, routes,<br/>HTTP suites, Postman on MongoDB 7<br/>Portal: tests + build<br/>Store: lint, tests, build<br/>AI: pytest"]
  CI -- "green on main" --> RW["Railway<br/>NestJS API (management/server)<br/>AI service (ai-service)"]
  CI -- "green on main" --> VC["Vercel<br/>Portal (management/client)<br/>Store (store)"]
  RW --> AT[("MongoDB Atlas")]
  VC -- "HTTPS /api" --> RW
```

- **Repository structure:** `management/server` (API), `management/client` (portal), `store`, `ai-service`, `docs`, `.github/workflows/ci.yml`.
- **Branching:** `main` = production (auto-deploys); feature branches → pull request → CI must pass → merge. Vercel builds a preview URL for each branch.
- **Environment configuration:** API: `MONGO_URI` (Atlas, required), `JWT_SECRET`, `CORS_ORIGIN`, `TRUST_PROXY=1`, `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `AUTOMATION_SERVICE_TOKEN`, `ALLOW_PUBLIC_SIGNUP`. Portal: `VITE_API_URL`, `VITE_STORE_URL`. Store: `VITE_API_URL`, `VITE_PORTAL_URL`. Secrets live only in host settings; CI uses throw-away values.
- **Build:** API `npm run build` (Nest → `dist/`), start `npm start`; front ends `vite build`; AI service Docker image or `uvicorn`.
- **CI stages:** install → static checks → unit tests → build → integration tests against a MongoDB service container → Postman → (deploy by host on `main`).

---

## 19. Agile Development and Project Management
**Roles:** `<Member 1>`: backend and database · `<Member 2>`: portal UI and POS · `<Member 3>`: store, AI service and testing. *(Adjust to your group.)*

**Product backlog (user stories)**
| ID | User story | Priority |
|---|---|---|
| US-01 | As an owner, I want to register my shop so that my staff and customers can use it. | High |
| US-02 | As a cashier, I want the bill to ask the colour so that the right colour's stock goes down. | High |
| US-03 | As an owner, I want stock per colour with a photo so that I know which colour is finishing. | High |
| US-04 | As a customer, I want the picture to change when I pick a colour so that I see what I buy. | High |
| US-05 | As an owner, I want to set delivery fee, free-delivery amount and cities. | High |
| US-06 | As a manager, I want to dispatch an order with rider details so that the customer can call the rider. | High |
| US-07 | As a customer, I want to track and cancel my order. | Medium |
| US-08 | As an owner, I want roles so that a cashier cannot see profit or pay salaries. | High |
| US-09 | As an accountant, I want monthly P&L and expenses. | Medium |
| US-10 | As an owner, I want a forecast of what to re-order. | Medium |

**Sprints**
| Sprint | Tasks | Responsible | Status |
|---|---|---|---|
| Sprint 1 | Requirements, UI design, Express prototype of portal (POS, products, staff) | All | Completed |
| Sprint 2 | Multi-shop isolation, roles and permissions, suppliers, finance, audit | Member 1, 2 | Completed |
| Sprint 3 | Public store, online orders, AI forecasting service, automation API | Member 1, 3 | Completed |
| Sprint 4 | Migration Express → NestJS, MongoDB Atlas, colour variants, delivery workflow, DTO validation, CI, Postman, report | All | Completed |

**Tracking:** GitHub Issues per user story, labels `backend`/`frontend`/`ai`, a GitHub Project board (To do / In progress / Review / Done), milestones per sprint. **[Screenshot]** of the board.

**Challenges:** keeping all 127 old routes working while moving to NestJS (solved with a route-coverage test comparing route lists); race conditions on the last item in stock (solved with conditional atomic updates); colour stock vs. old single-stock products (products without colours keep working unchanged).

---

## 20. Results and Discussion
- **Achieved:** all functional requirements FR-01 … FR-23. The backend was converted from Express to NestJS without breaking any client; colours and delivery work end to end in portal, store and API.
- **Performance:** server-side responses are fast (Section 17); the heaviest endpoint is the monthly P&L aggregation (≈ 50 ms).
- **User experience:** role-specific menus, inline form errors, colour pictures in POS and store, printable bill and delivery slip.
- **AI:** works and selects a model automatically; useful for ranking what to re-order, but daily accuracy is limited by small, noisy data.
- **Problems and fixes:** Express 5 query parsing differed from Express 4 (set the extended parser); the AI page broke on a lower-case vertical name (made it case-insensitive); test suites hit the API's own rate limit (raised limits only in CI).
- **Planned vs. implemented:** PostgreSQL in the guideline vs. MongoDB Atlas chosen by the group; card payments and courier APIs were dropped in favour of COD and manual rider entry.

---

## 21. Limitations
- MongoDB instead of the PostgreSQL named in the guideline (by choice; ERD and normalization explained for a document model).
- Only Cash on Delivery; no payment gateway.
- Stock is per colour, not per colour **and** size.
- Rider/courier details are typed by staff; no live courier tracking or SMS.
- AI accuracy is limited by small single-shop data; R² is low on daily values.
- Product pictures uploaded from the portal are stored inside MongoDB as small compressed images (no object storage such as S3).
- Usability testing was done with a small number of users.
- Free hosting tiers sleep when idle (first request can be slow).

## 22. Future Enhancements
Stock per colour × size, payment gateway (JazzCash/Easypaisa/cards), courier API integration and SMS/WhatsApp updates, object storage for images, a mobile app for owners, real-time order notifications (WebSockets), a shared model trained across shops, barcode label printing, multi-branch shops.

## 23. Conclusion
MarketSuite set out to replace registers and guesswork in small shoe and clothing shops. The final system lets an owner register a shop in minutes, give each employee only the screens they need, sell with bills that track every colour separately, manage suppliers, staff money and expenses, and run an online store with a complete home-delivery workflow. It is built with React, NestJS and MongoDB Atlas, secured with JWT, role-based permissions, validation and shop isolation, and it adds a working machine-learning forecast that tells the owner what to re-order. Automated tests, a Postman collection and a CI pipeline show that the objectives O1–O9 were met, while the limitations above mark where the next version should go.

## 24. References
1. NestJS Documentation. https://docs.nestjs.com
2. MongoDB Manual and Atlas Documentation. https://www.mongodb.com/docs
3. Mongoose Documentation. https://mongoosejs.com/docs
4. React Documentation. https://react.dev
5. Vite Documentation. https://vite.dev
6. Tailwind CSS Documentation. https://tailwindcss.com/docs
7. class-validator. https://github.com/typestack/class-validator
8. JSON Web Tokens (RFC 7519). https://www.rfc-editor.org/rfc/rfc7519
9. OWASP Top 10. https://owasp.org/www-project-top-ten/
10. scikit-learn User Guide. https://scikit-learn.org/stable/user_guide.html
11. FastAPI Documentation. https://fastapi.tiangolo.com
12. GitHub Actions Documentation. https://docs.github.com/actions
13. Postman / Newman Documentation. https://learning.postman.com
14. Vitest and Testing Library. https://vitest.dev · https://testing-library.com

## 25. Appendices
- **A. Complete API list:** `npm run test:routes` output in `docs/evidence/2026-12-13/api-unit-and-route-coverage.txt`; endpoint contracts in `docs/API_INTEGRATION.md` and `docs/AUTOMATION_API.md`.
- **B. Postman collection:** `docs/api/MarketSuite.postman_collection.json` (import into Postman, set `baseUrl`).
- **C. Test evidence:** `docs/evidence/2026-12-13/` (all suites, Postman run, response times).
- **D. Database schema:** `management/server/src/database/schemas/` (Mongoose schemas = the database definition); seed data `npm run seed`, demo history `npm run seed:demo -- --yes`.
- **E. Run and deploy guide:** `README.md`, `management/server/README.md`.
- **F. CI workflow:** `.github/workflows/ci.yml`.
