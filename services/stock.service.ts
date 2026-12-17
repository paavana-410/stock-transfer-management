import { prisma } from "@/lib/db";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { UpsertStockInput } from "@/lib/validators";

export async function upsertStock(warehouseId: string, input: UpsertStockInput) {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    throw new ValidationError("Stock quantity must be an integer >= 0");
  }

  const [warehouse, product] = await Promise.all([
    prisma.warehouse.findUnique({ where: { id: warehouseId } }),
    prisma.product.findUnique({ where: { id: input.productId } }),
  ]);

  if (!warehouse) {
    throw new NotFoundError("Warehouse not found", "WAREHOUSE_NOT_FOUND");
  }

  if (!product) {
    throw new NotFoundError("Product not found", "PRODUCT_NOT_FOUND");
  }

  return prisma.stock.upsert({
    where: {
      warehouseId_productId: {
        warehouseId,
        productId: input.productId,
      },
    },
    update: {
      quantity: input.quantity,
    },
    create: {
      warehouseId,
      productId: input.productId,
      quantity: input.quantity,
    },
    include: {
      product: true,
    },
  });
}
