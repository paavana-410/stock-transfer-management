import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import { InsufficientStockError, InvalidTransitionError } from "@/lib/errors";
import { updateTransferStatus } from "@/services/transfer.service";

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile();
  } catch {
    // .env is optional; integration tests skip when DATABASE_URL is absent
  }
}

const hasDatabaseUrl = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabaseUrl)(
  "transfer completion transaction (real DB)",
  () => {
    const db = new PrismaClient();
    const createdWarehouseIds: string[] = [];
    const createdProductIds: string[] = [];
    const createdTransferIds: string[] = [];

    afterAll(async () => {
      if (createdTransferIds.length > 0) {
        await db.transfer.deleteMany({
          where: { id: { in: createdTransferIds } },
        });
      }
      if (createdWarehouseIds.length > 0) {
        await db.warehouse.deleteMany({
          where: { id: { in: createdWarehouseIds } },
        });
      }
      if (createdProductIds.length > 0) {
        await db.product.deleteMany({
          where: { id: { in: createdProductIds } },
        });
      }
      await db.$disconnect();
    }, 30_000);

    it(
      "moves stock atomically on COMPLETED, rejects duplicate completion with 409, and rolls back on insufficient stock",
      async () => {
      const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const [fromWh, toWh, product] = await Promise.all([
        db.warehouse.create({
          data: { name: `Test-From-${suffix}`, location: "Test A" },
        }),
        db.warehouse.create({
          data: { name: `Test-To-${suffix}`, location: "Test B" },
        }),
        db.product.create({
          data: { name: `Test-Prod-${suffix}`, sku: `SKU-TEST-${suffix}` },
        }),
      ]);

      createdWarehouseIds.push(fromWh.id, toWh.id);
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

      const [sourceAfter, destAfter] = await Promise.all([
        db.stock.findUniqueOrThrow({
          where: {
            warehouseId_productId: {
              warehouseId: fromWh.id,
              productId: product.id,
            },
          },
        }),
        db.stock.findUniqueOrThrow({
          where: {
            warehouseId_productId: {
              warehouseId: toWh.id,
              productId: product.id,
            },
          },
        }),
      ]);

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
