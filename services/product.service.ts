import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError } from "@/lib/errors";
import type { CreateProductInput } from "@/lib/validators";

export async function listProducts() {
  return prisma.product.findMany({
    orderBy: { createdAt: "desc" },
  });
}

export async function createProduct(input: CreateProductInput) {
  try {
    return await prisma.product.create({
      data: {
        name: input.name,
        sku: input.sku,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError(
        `Product with SKU "${input.sku}" already exists`,
        "PRODUCT_SKU_ALREADY_EXISTS"
      );
    }
    throw error;
  }
}
