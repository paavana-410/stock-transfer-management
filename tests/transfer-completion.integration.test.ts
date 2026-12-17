import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { InsufficientStockError, InvalidTransitionError } from "@/lib/errors";
import { updateTransferStatus } from "@/services/transfer.service";

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile();
  } catch {
    // .env is optional; integration tests skip when DATABASE_URL is absent
  }
}

const rawDbUrl = process.env.DATABASE_URL;
const hasDatabaseUrl = Boolean(rawDbUrl);

function withPoolTimeout(url: string | undefined): string | undefined {
  if (!url || url.includes("pool_timeout=")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}pool_timeout=30`;
}

describe.skipIf(!hasDatabaseUrl)(
  "transfer completion transaction (real DB)",
  () => {
    const db = new PrismaClient({
      datasourceUrl: withPoolTimeout(rawDbUrl),
    });
    const createdWarehouseIds: string[] = [];
    const createdProductIds: string[] = [];
    const createdTransferIds: string[] = [];

    beforeAll(async () => {
      await db.$connect();
    }, 30_000);

    afterAll(async () => {
      if (createdTransferIds.length > 0) {
        await db.transfer.deleteMany({
          where: { id: { in: createdTransferIds } },
        });
      }
      await db.warehouse.deleteMany({
        where: {
          OR: [
            ...(createdWarehouseIds.length > 0
              ? [{ id: { in: createdWarehouseIds } }]
              : []),
            { name: { startsWith: "Test-From-" } },
            { name: { startsWith: "Test-To-" } },
          ],
        },
      });
      await db.product.deleteMany({
        where: {
          OR: [
            ...(createdProductIds.length > 0
              ? [{ id: { in: createdProductIds } }]
              : []),
            { sku: { startsWith: "SKU-TEST-" } },
          ],
        },
      });
      await db.$disconnect();
    }, 30_000);

    it(
      "moves stock atomically on COMPLETED, rejects duplicate completion with 409, and rolls back on insufficient stock",
      async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const fromWh = await db.warehouse.create({
        data: { name: `Test-From-${suffix}`, location: "Test A" },
      });
      createdWarehouseIds.push(fromWh.id);

      const toWh = await db.warehouse.create({
        data: { name: `Test-To-${suffix}`, location: "Test B" },
      });
      createdWarehouseIds.push(toWh.id);

      const product = await db.product.create({
        data: { name: `Test-Prod-${suffix}`, sku: `SKU-TEST-${suffix}` },
      });
      createdProductIds.push(product.id);

      await db.stock.create({
        data: { warehouseId: fromWh.id, productId: product.id, quantity: 10 },
      });

      const transfer = await db.transfer.create({
        data: {
          fromWarehouseId: fromWh.id,
          toWarehouseId: toWh.id,
          productId: product.id,
          quantity: 4,
          status: "IN_TRANSIT",
        },
      });
      createdTransferIds.push(transfer.id);

      const completed = await updateTransferStatus(
        transfer.id,
        "COMPLETED",
        db
      );
      expect(completed.status).toBe("COMPLETED");
      expect(completed.completedAt).not.toBeNull();

      const sourceAfter = await db.stock.findUniqueOrThrow({
        where: {
          warehouseId_productId: {
            warehouseId: fromWh.id,
            productId: product.id,
          },
        },
      });
      const destAfter = await db.stock.findUniqueOrThrow({
        where: {
          warehouseId_productId: {
            warehouseId: toWh.id,
            productId: product.id,
          },
        },
      });

      expect(sourceAfter.quantity).toBe(6);
      expect(destAfter.quantity).toBe(4);

      await expect(
        updateTransferStatus(transfer.id, "COMPLETED", db)
      ).rejects.toBeInstanceOf(InvalidTransitionError);

      // Verify rollback when stock becomes insufficient before completion
      const failingTransfer = await db.transfer.create({
        data: {
          fromWarehouseId: fromWh.id,
          toWarehouseId: toWh.id,
          productId: product.id,
          quantity: 20,
          status: "IN_TRANSIT",
        },
      });
      createdTransferIds.push(failingTransfer.id);

      await expect(
        updateTransferStatus(failingTransfer.id, "COMPLETED", db)
      ).rejects.toBeInstanceOf(InsufficientStockError);

      const unchangedTransfer = await db.transfer.findUniqueOrThrow({
        where: { id: failingTransfer.id },
      });
      expect(unchangedTransfer.status).toBe("IN_TRANSIT");
      expect(unchangedTransfer.completedAt).toBeNull();
    },
      30_000
    );
  }
);
