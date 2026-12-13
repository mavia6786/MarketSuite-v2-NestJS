# MarketSuite Automation API (`/api/automation/v1`)

Isolated, service-token-authenticated integration API for external workflow automation (e.g., n8n alerts and weekly digests).

---

## Security & Isolation Rules

- **Authentication:** `Authorization: Bearer <AUTOMATION_SERVICE_TOKEN>` checked with constant-time SHA-256 digest comparison (`crypto.timingSafeEqual`).
- **Strict Token Separation:**
  - User JWTs are rejected (`401 UNAUTHORIZED`).
  - `AUTOMATION_SERVICE_TOKEN` works **only** on `/api/automation/v1/*` routes and is rejected (`401 BAD_TOKEN`) on all user/management routes.
- **Shop Isolation:** Every `:shopId` endpoint scopes all database reads/writes strictly to that `shopId` and returns `"shopId"` in every response.
- **Read-Only Guarantee:** None of these endpoints create orders, modify product stock, or change prices. Writes are restricted strictly to the `automationNotifications` and `automationRuns` collections.
- **Recipient Verification:** `POST /shops/:shopId/notifications` rejects (`422 INVALID_RECIPIENT`) any recipient other than the shop owner's email.
- **Error Envelope:** All errors return:
  ```json
  { "error": { "code": "...", "message": "..." } }
  ```

---

## Environment Variables (`management/server/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `AUTOMATION_SERVICE_TOKEN` | Yes | — | Shared bearer token for `/api/automation/v1/*` (`503 AUTOMATION_NOT_CONFIGURED` if unset) |
| `AUTOMATION_RATE_MAX` | No | `120` | Max requests per IP per 60-second window (`429 RATE_LIMITED` when exceeded) |
| `AI_SERVICE_URL` | Yes (for forecasts/alerts/reports) | `http://127.0.0.1:8001` | Internal Python FastAPI ML forecasting service URL |
| `AI_SERVICE_API_KEY` | Yes (if configured on FastAPI) | `dev-internal-ai-key` | Internal shared key passed to FastAPI `X-Internal-API-Key` |

---

## Endpoints

### 1. `GET /api/automation/v1/shops?automationEnabled=true`
Lists shops and their automation status (`enabled`, `storeType: "shoe" | "cloth"`, `ownerName`, `ownerEmail`).

### 2. `GET /api/automation/v1/shops/:shopId/inventory-alerts?severity=&requiresRestock=`
Returns 14-day ML-backed inventory risk alerts for the shop.
- `severity`: optional comma-separated `critical,high,medium,low`
- `requiresRestock`: optional `true` or `false`
- Returns `503 AI_SERVICE_UNAVAILABLE` if the Python FastAPI service is offline.

### 3. `GET /api/automation/v1/shops/:shopId/demand-forecasts?horizonDays=14`
Returns product-level ML demand forecasts (`horizonDays` integer `1..30`, default `14`), comparing `baselineDemand` (prior `horizonDays` completed sales) against `predictedDemand`.
- Returns `503 AI_SERVICE_UNAVAILABLE` if the Python FastAPI service is offline.

### 4. `GET /api/automation/v1/shops/:shopId/weekly-report?weekEnding=YYYY-MM-DD`
Returns a 7-day sales & ML forecast summary (`period`, `sales`, `highDemandProducts`, `lowStockProducts`, `restockRecommendations`, `demandForecastSummary`, `insights`, `dataQuality`).
- `weekEnding`: optional `YYYY-MM-DD` (defaults to yesterday UTC).
- Returns `503 AI_SERVICE_UNAVAILABLE` if the Python FastAPI service is offline.

### 5. `POST /api/automation/v1/shops/:shopId/notifications`
Reserves notification `dedupeKey`s in `automationNotifications` with atomic de-duplication and idempotency.
- Body: `{ recipient, channel?, type?, subject?, idempotencyKey?, items: [{ dedupeKey, productId?, type?, severity?, message? }] }`
- Blocks duplicate keys already in `status: "sent"` or `status: "pending"` younger than 24 hours. Keys whose record is `"failed"` or an expired `"pending"` (`>= 24h`) may be reserved again.
- Repeated `idempotencyKey` replays the original response without creating a new record.
- Response: `{ shopId, notificationId, acceptedDedupeKeys, duplicateDedupeKeys }` (`notificationId: null` if all keys are duplicates).

### 6. `PATCH /api/automation/v1/shops/:shopId/notifications/:notificationId`
Updates a shop-scoped notification status (`"sent"` or `"failed"`, plus optional `errorMessage`, `providerMessageId`, `sentAt`).
- Response: `{ shopId, notificationId, status }`.

### 7. `POST /api/automation/v1/shops/:shopId/workflow-runs`
Logs an automation workflow execution in `automationRuns` for `:shopId`.
- Body: `{ workflowName, status: "success" | "partial" | "failed" | "skipped", executionId?, startedAt?, finishedAt?, summary?, errorMessage? }`
- Response: `{ id, shopId, workflowName, status, createdAt }`.

---

## Fields Not Invented (`null` when unavailable in current schemas)
- `leadTimeDays` on inventory alerts: `null` (neither `Shop`, `Supplier`, nor `Product` stores a per-supplier/product lead-time field; FastAPI uses a 7-day internal service-level default).
- `supplierName` on inventory alerts: resolved from the latest non-cancelled `SupplierOrder` for that product; `null` if the product has never been ordered via `SupplierOrder` (since `Product` schemas have no `supplierId` field).
- `sku` on inventory alerts: populated for `ClothingProduct` when set; `null` for `ShoeProduct` (`ShoeProduct` schema has no `sku` field).
