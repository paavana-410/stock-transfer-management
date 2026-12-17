import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  InsufficientStockError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  canTransitionTransfer,
  type TransferStatusValue,
} from "@/lib/transfer-rules";
import type { CreateTransferInput, ListTransfersQuery } from "@/lib/validators";

const transferInclude = {
  fromWarehouse: {
    select: { id: true, name: true },
  },
  toWarehouse: {
    select: { id: true, name: true },
  },
  product: {
    select: { id: true, name: true, sku: true },
  },
} satisfies Prisma.TransferInclude;

export async function listTransfers(query: ListTransfersQuery) {
  const where: Prisma.TransferWhereInput = {};

  if (query.status) {
    where.status = query.status;
  }

  if (query.warehouseId) {
    where.OR = [
      { fromWarehouseId: query.warehouseId },
      { toWarehouseId: query.warehouseId },
    ];
  }

  return prisma.transfer.findMany({
    where,
    include: transferInclude,
    orderBy: { createdAt: "desc" },
  });
}

export async function getTransferById(id: string) {
  const transfer = await prisma.transfer.findUnique({
    where: { id },
    include: {
      fromWarehouse: {
        select: { id: true, name: true, location: true },
      },
      toWarehouse: {
        select: { id: true, name: true, location: true },
      },
      product: {
        select: { id: true, name: true, sku: true },
      },
    },
  });

  if (!transfer) {
    throw new NotFoundError("Transfer not found", "TRANSFER_NOT_FOUND");
  }

  return transfer;
}

export async function createTransfer(input: CreateTransferInput) {
  if (input.fromWarehouseId === input.toWarehouseId) {
    throw new ValidationError(
      "Source and destination warehouses must be different"
    );
  }

  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new ValidationError("Transfer quantity must be an integer > 0");
  }

  const [fromWarehouse, toWarehouse, product, sourceStock] = await Promise.all([
    prisma.warehouse.findUnique({ where: { id: input.fromWarehouseId } }),
    prisma.warehouse.findUnique({ where: { id: input.toWarehouseId } }),
    prisma.product.findUnique({ where: { id: input.productId } }),
    prisma.stock.findUnique({
      where: {
        warehouseId_productId: {
          warehouseId: input.fromWarehouseId,
          productId: input.productId,
        },
      },
    }),
  ]);

  if (!fromWarehouse) {
    throw new NotFoundError(
      "Source warehouse not found",
      "SOURCE_WAREHOUSE_NOT_FOUND"
    );
  }

  if (!toWarehouse) {
    throw new NotFoundError(
      "Destination warehouse not found",
      "DESTINATION_WAREHOUSE_NOT_FOUND"
    );
  }

  if (!product) {
    throw new NotFoundError("Product not found", "PRODUCT_NOT_FOUND");
  }

  const available = sourceStock?.quantity ?? 0;
  if (available < input.quantity) {
    throw new InsufficientStockError(
      `Insufficient stock in source warehouse "${fromWarehouse.name}": available ${available}, requested ${input.quantity}`
    );
  }

  return prisma.transfer.create({
    data: {
      fromWarehouseId: input.fromWarehouseId,
      toWarehouseId: input.toWarehouseId,
      productId: input.productId,
      quantity: input.quantity,
      status: "PENDING",
      notes: input.notes ?? null,
    },
    include: transferInclude,
  });
}

export async function updateTransferStatus(
  id: string,
  targetStatus: TransferStatusValue,
  db: PrismaClient = prisma
) {
  const existing = await db.transfer.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new NotFoundError("Transfer not found", "TRANSFER_NOT_FOUND");
  }

  if (!canTransitionTransfer(existing.status, targetStatus)) {
    throw new InvalidTransitionError(existing.status, targetStatus);
  }

  if (targetStatus !== "COMPLETED") {
    const updated = await db.transfer.updateMany({
      where: {
        id,
        status: existing.status,
      },
      data: {
        status: targetStatus,
      },
    });

    if (updated.count !== 1) {
      throw new InvalidTransitionError(existing.status, targetStatus);
    }

    return db.transfer.findUniqueOrThrow({
      where: { id },
      include: transferInclude,
    });
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.transfer.updateMany({
      where: {
        id,
        status: "IN_TRANSIT",
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      throw new InvalidTransitionError(existing.status, targetStatus);
    }

    const decremented = await tx.stock.updateMany({
      where: {
        warehouseId: existing.fromWarehouseId,
        productId: existing.productId,
        quantity: {
          gte: existing.quantity,
        },
      },
      data: {
        quantity: {
          decrement: existing.quantity,
        },
      },
    });

    if (decremented.count === 0) {
      throw new InsufficientStockError(
        `Insufficient stock in source warehouse to complete transfer of ${existing.quantity} units`
      );
    }

    await tx.stock.upsert({
      where: {
        warehouseId_productId: {
          warehouseId: existing.toWarehouseId,
          productId: existing.productId,
        },
      },
      update: {
        quantity: {
          increment: existing.quantity,
        },
      },
      create: {
        warehouseId: existing.toWarehouseId,
        productId: existing.productId,
        quantity: existing.quantity,
      },
    });

    return tx.transfer.findUniqueOrThrow({
      where: { id },
      include: transferInclude,
    });
  }, { maxWait: 10_000, timeout: 15_000 });
}
