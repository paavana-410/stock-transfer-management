# Stock Transfer Management (StockFlow Pro)

Full-stack Stock Transfer Management application built with Next.js (App Router, TypeScript), Tailwind CSS, PostgreSQL, Prisma, Zod, and Vitest.

## Features

- **Warehouses & Stock Management**: Create warehouses, inspect per-warehouse SKU balances, and upsert stock levels (`>= 0`) inline.
- **Product Catalog**: Register products with unique SKUs, search catalog items, copy SKUs, and launch transfers directly for a product.
- **Stock Transfers & Atomic Completion**:
  - Transfers start as `PENDING` without moving inventory.
  - Creation checks `fromWarehouseId !== toWarehouseId`, `quantity > 0` integer, and `sourceStock >= quantity` (`422` otherwise).
  - Allowed status transitions (`lib/transfer-rules.ts`):
    - `PENDING -> IN_TRANSIT | CANCELLED`
    - `IN_TRANSIT -> COMPLETED | CANCELLED`
    - All other transitions return `409 Conflict`.
  - Completing a transfer runs inside a single `prisma.$transaction`:
    1. Conditionally updates `status` from `IN_TRANSIT` to `COMPLETED` via `updateMany` (`count === 1`, making completion idempotent/race-safe).
    2. Decrements source warehouse stock via `updateMany` where `quantity >= transfer.quantity` (throws `InsufficientStockError` -> `422` and rolls back if count is `0`).
    3. Upserts destination warehouse stock, incrementing quantity.
  - Cancelling never alters stock.
- **Operations UI**: Dashboard KPIs and warehouse stock summary, transfer ledger with URL-synced status/warehouse filters, search, CSV export, confirmation modals, inline validation, loading/empty/error states, and toast feedback.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript (strict)
- **Styling**: Tailwind CSS v4 (no external UI component libraries)
- **Database**: PostgreSQL + Prisma ORM (`@prisma/client`)
- **Validation**: Zod
- **Testing**: Vitest (unit tests + real-DB transaction integration test)

## Project Structure

- `app/` — Pages (`/`, `/warehouses`, `/warehouses/[id]`, `/products`, `/transfers`, `/transfers/new`, `/transfers/[id]`, `/reports`, `/docs`) and thin API route handlers (`app/api/**`)
- `components/` — Reusable Tailwind UI components (`Button`, `Input`, `Select`, `Card`, `Badge`, `Table`, `Modal`, `Toast`, `Spinner`, `EmptyState`, `ErrorState`, `Navbar`)
- `lib/` — Prisma singleton (`db.ts`), `AppError` hierarchy (`errors.ts`), Zod schemas (`validators.ts`), pure state machine (`transfer-rules.ts`), typed fetch client (`api-client.ts`), and formatters (`format.ts`)
- `services/` — Business logic (`warehouse.service.ts`, `product.service.ts`, `stock.service.ts`, `transfer.service.ts`)
- `prisma/` — Schema (`schema.prisma`), migrations, and seed script (`seed.ts`)
- `tests/` — Unit and integration tests

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Database connectivity, latency (ms), and counts |
| `GET` | `/api/warehouses` | List all warehouses |
| `POST` | `/api/warehouses` | Create a warehouse (`{ name, location }`) |
| `GET` | `/api/warehouses/[id]` | Get warehouse details with stocked products |
| `PUT` | `/api/warehouses/[id]/stock` | Upsert stock quantity (`{ productId, quantity }`) |
| `GET` | `/api/products` | List all products |
| `POST` | `/api/products` | Create a product (`{ name, sku }`) |
| `GET` | `/api/transfers` | List transfers newest-first (`?status=&warehouseId=`) |
| `POST` | `/api/transfers` | Create a `PENDING` transfer |
| `GET` | `/api/transfers/[id]` | Get single transfer delivery note details |
| `PATCH` | `/api/transfers/[id]/status` | Transition transfer status (`{ status }`) |

Errors are returned consistently as `{ error: { code, message } }`.

## Local Setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL connection string:

   ```bash
   cp .env.example .env
   ```

2. Install dependencies (automatically runs `prisma generate` via `postinstall`):

   ```bash
   npm install
   ```

3. Apply database migrations and seed sample data (3 warehouses, 4 products, 12 stock entries):

   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Next.js dev server
- `npm run build` — Build production bundle
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run Vitest unit & integration tests (integration test runs automatically when `DATABASE_URL` is configured)
- `npm run db:migrate` — Run `prisma migrate dev`
- `npm run db:seed` — Seed initial warehouses, products, and stock via `prisma/seed.ts`

## Deployment Notes (Vercel + Neon)

- Set `DATABASE_URL` in Vercel Project Environment Variables using your pooled Neon connection string with `?sslmode=require&connect_timeout=30` (omit `channel_binding=require`; if you encounter prepared-statement errors with PgBouncer, append `&pgbouncer=true`).
- Use Neon's non-pooled/direct connection string when running `prisma migrate dev` or `prisma migrate deploy` if pooling hangs on advisory locks.
