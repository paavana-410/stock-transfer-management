# Stock Transfer Management

Production-grade web application for managing warehouse inventory, product SKUs, and inter-warehouse stock transfers.

- **Live Application**: https://stock-transfer-management-zfow.vercel.app
- **Repository**: https://github.com/paavana-410/stock-transfer-management

---

## Core Capabilities

- **Warehouses & Inventory Management**: Create warehouses, view stocked SKUs per warehouse, set exact stock quantities or apply `+/-` adjustments (`>= 0`), and monitor low-stock thresholds.
- **Product Catalog**: Register products with unique SKUs, search by name or SKU, and initiate transfers directly for any product.
- **Stock Transfer Workflow & Atomic Completion**:
  - Transfers are created in `PENDING` status after validating `fromWarehouseId !== toWarehouseId`, integer `quantity > 0`, existing warehouses/product, and `sourceStock >= quantity` (`422 Unprocessable Entity` if insufficient). **Stock does not move at creation.**
  - Allowed state transitions enforced by a pure state machine in [`lib/transfer-rules.ts`](./lib/transfer-rules.ts):
    - `PENDING -> IN_TRANSIT`
    - `PENDING -> CANCELLED`
    - `IN_TRANSIT -> COMPLETED`
    - `IN_TRANSIT -> CANCELLED`
    - Any other transition returns `409 Conflict`.
  - Completing a transfer runs inside a single `prisma.$transaction` ([`services/transfer.service.ts`](./services/transfer.service.ts)):
    1. Conditionally updates the transfer (`where: { id, status: "IN_TRANSIT" }`) via `updateMany` and verifies `count === 1` (race-safe and idempotent; repeat calls return `409`).
    2. Decrements source warehouse stock via `updateMany` with `quantity >= transfer.quantity` (rolls back the transaction with `422` if insufficient).
    3. Upserts destination warehouse stock, incrementing `quantity`.
  - Cancelling a transfer never alters stock.
- **Monitoring, Reporting & Exports**:
  - Live database health endpoint (`/api/health`) and compact sidebar navigation with keyboard shortcuts (`Alt+1`–`Alt+5`, `Alt+N`).
  - Notification bell popover surfacing low-stock alerts (`<= 20` units) with direct restock shortcuts.
  - Printable delivery note view (`/transfers/[id]`) and Excel-ready UTF-8 BOM `.csv` exports across Dashboard, Warehouses, Products, Transfers, and Reports (`/reports`).

---

## Tech Stack

- **Framework**: Next.js 15 (App Router, TypeScript strict mode)
- **Styling**: Tailwind CSS v4 (zero external UI component libraries)
- **Database & ORM**: PostgreSQL (Neon) + Prisma ORM (`@prisma/client`)
- **Validation**: Zod
- **Testing**: Vitest (unit tests + real-DB transaction integration test)

---

## System Design

![Stock Transfer Management System Design](docs/system-design.png)

## Architecture

```text
app/
  api/               # Thin Next.js Route Handlers (Zod validation -> service -> JSON { error })
  products/          # Product catalog & SKU creation (/products)
  reports/           # Monitoring, stock matrix, low-stock alerts & Excel exports (/reports)
  transfers/         # History ledger (/transfers), creation (/transfers/new), delivery note (/transfers/[id])
  warehouses/        # Warehouse list (/warehouses) & stock management (/warehouses/[id])
components/          # Reusable UI primitives (AppShell, Button, Input, Select, Card, Badge, Table, Modal, Toast, ...)
lib/                 # Prisma singleton, AppError hierarchy, Zod validators, transfer rules, API client, CSV export
prisma/              # Prisma schema, SQL migrations, and deterministic seed script
services/            # Business logic and transactional stock movement
tests/               # Unit tests (rules, validators, CSV export) + real-DB integration test
types/               # Shared frontend DTOs
```

---

## Local Setup (Step-by-Step)

### Prerequisites

- **Node.js** `20+` (tested on Node `24.18.0`; Node `22.6+` / `24+` runs `prisma/seed.ts` natively without extra TypeScript runners)
- **PostgreSQL** database (local Postgres or Neon serverless Postgres)

### 1. Clone and install dependencies

```bash
git clone https://github.com/paavana-410/stock-transfer-management.git
cd stock-transfer-management
npm install
```

`postinstall` automatically runs `prisma generate`.

### 2. Configure environment variables

Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL connection string:

- **macOS / Linux**:
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell**:
  ```powershell
  Copy-Item .env.example .env
  ```

Example `.env`:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/stock_transfer?schema=public"
```

> **Neon note**: Include `?sslmode=require&connect_timeout=30` on Neon URLs (and omit `channel_binding=require`). Use Neon's direct/non-pooled endpoint when running `prisma migrate` if a pooled endpoint hangs on advisory locks.

### 3. Run database migrations and seed data

```bash
npm run db:migrate
npm run db:seed
```

The seed script ([`prisma/seed.ts`](./prisma/seed.ts)) is idempotent and populates:
- **3 warehouses**: North Hub (Seattle, WA), Central Hub (Dallas, TX), East Hub (Newark, NJ)
- **4 products**: Wireless Barcode Scanner (`SKU-SCAN-001`), Thermal Label Printer (`SKU-PRNT-002`), Shipping Pallet Wrap (`SKU-WRAP-003`), RFID Handheld Reader (`SKU-RFID-004`)
- **12 stock entries** across all warehouse/product combinations

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Sample Usage & Verification Flow

### UI End-to-End Flow

1. **Dashboard (`/`)**: Confirm counts show `3` Warehouses, `4` Products, and initial stock summary across all hubs (`1,190` total seeded units). Hover or click the top-right bell icon to view low-stock notices.
2. **Warehouses & Stock (`/warehouses` -> `/warehouses/[id]`)**: Open a warehouse (e.g., `Central Hub`), test inline **Set quantity** or **Adjust (+/-)** on a product row, and verify the updated quantity persists on refresh.
3. **Create Transfer & Over-Transfer Guard (`/transfers/new`)**:
   - Select Source `Central Hub`, Destination `East Hub`, and Product `Wireless Barcode Scanner` (`80` available).
   - Enter `999` -> inline validation blocks submission (`Requested quantity exceeds available stock`).
   - Enter `10` -> live preview displays `80 -> 70` at source and `50 -> 60` at destination -> submit (`PENDING` transfer created; stock has not moved yet).
4. **Status Transitions & Atomic Stock Update (`/transfers`)**:
   - Click **Start Transit** (`PENDING -> IN_TRANSIT`).
   - Click **Complete** and confirm in modal (`IN_TRANSIT -> COMPLETED`) -> verify `Central Hub` decreased by `10` (`70`) and `East Hub` increased by `10` (`60`).
5. **Cancellation Flow (`/transfers`)**:
   - Create another transfer for `5` units, click **Cancel**, confirm -> status becomes `CANCELLED` and warehouse stock remains unchanged.
6. **Reports, Challan & Excel Export (`/reports`, `/transfers/[id]`)**:
   - Open a transfer ID / **Details** for the printable delivery note and click **Export Excel** to download `.csv` reports.

### API Smoke Flow (`curl`)

```bash
# 1. List warehouses and products to obtain IDs
curl http://localhost:3000/api/warehouses
curl http://localhost:3000/api/products

# 2. Create a PENDING transfer
curl -X POST http://localhost:3000/api/transfers \
  -H "Content-Type: application/json" \
  -d '{"fromWarehouseId":"<FROM_ID>","toWarehouseId":"<TO_ID>","productId":"<PRODUCT_ID>","quantity":5}'

# 3. Transition PENDING -> IN_TRANSIT -> COMPLETED
curl -X PATCH http://localhost:3000/api/transfers/<TRANSFER_ID>/status \
  -H "Content-Type: application/json" \
  -d '{"status":"IN_TRANSIT"}'

curl -X PATCH http://localhost:3000/api/transfers/<TRANSFER_ID>/status \
  -H "Content-Type: application/json" \
  -d '{"status":"COMPLETED"}'

# 4. Duplicate COMPLETED call returns 409 Conflict
curl -i -X PATCH http://localhost:3000/api/transfers/<TRANSFER_ID>/status \
  -H "Content-Type: application/json" \
  -d '{"status":"COMPLETED"}'
```

---

## Testing & Quality Checks

```bash
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm run lint        # ESLint (zero warnings/errors)
npm test            # Vitest unit tests + real-DB transaction integration test (when DATABASE_URL is set)
npm run build       # Production Next.js build
```

Test suites in [`tests/`](./tests):
- [`tests/transfer-rules.test.ts`](./tests/transfer-rules.test.ts): Exhaustive matrix of all 16 status transition pairs.
- [`tests/validators.test.ts`](./tests/validators.test.ts): Zod schema validation for warehouses, products, stock, transfers, and filters.
- [`tests/export.test.ts`](./tests/export.test.ts): CSV escaping, CRLF formatting, and UTF-8 BOM generation.
- [`tests/transfer-completion.integration.test.ts`](./tests/transfer-completion.integration.test.ts): Real-PostgreSQL verification of atomic stock movement, duplicate completion (`409`), and rollback on insufficient stock (`422`), with automatic `afterAll` cleanup.

---

## API Reference

All errors follow `{ "error": { "code": "...", "message": "..." } }`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Database connectivity check, latency (`ms`), and entity counts |
| `GET` / `POST` | `/api/warehouses` | List warehouses or create a warehouse (`name`, `location`) |
| `GET` | `/api/warehouses/[id]` | Get warehouse details with stocked products |
| `PUT` | `/api/warehouses/[id]/stock` | Upsert stock quantity (`>= 0`) for a `(warehouseId, productId)` pair |
| `GET` / `POST` | `/api/products` | List products or create a product (`name`, unique `sku`) |
| `GET` / `POST` | `/api/transfers` | List transfers newest-first (`?status=&warehouseId=`) or create a `PENDING` transfer |
| `GET` | `/api/transfers/[id]` | Get single transfer record with warehouse locations |
| `PATCH` | `/api/transfers/[id]/status` | Transition transfer status (`PENDING`, `IN_TRANSIT`, `COMPLETED`, `CANCELLED`) |

---

## Screenshots

### 1. Dashboard (Home)

![Dashboard Home](docs/screenshots/home.png)

### 2. Slide-In Navigation Bar

![Navigation Bar](docs/screenshots/navigation%20bar.png)

### 3. Transfers History & Status Actions

![Transfers](docs/screenshots/transfers.png)

### 4. Warehouses Directory

![Warehouses](docs/screenshots/warehouses.png)

### 5. Reports & Monitoring

![Reports and Monitoring](docs/screenshots/report.png)

### 6. Exported Excel Inventory Snapshot

![Excel Export](docs/screenshots/excel%20generated.png)

---

## Deployment Notes (Vercel + Neon)

1. Import the GitHub repository into Vercel with the **Next.js** framework preset.
2. Add `DATABASE_URL` in Vercel Environment Variables using the pooled Neon URL with `?sslmode=require&connect_timeout=30` (omit `channel_binding=require`; append `&pgbouncer=true` if PgBouncer prepared-statement errors occur).
3. Run `npx prisma migrate deploy` and `npm run db:seed` against the production database once before opening the live URL.
