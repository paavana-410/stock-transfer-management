import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import type { CreateWarehouseInput } from "@/lib/validators";

export async function listWarehouses() {
  return prisma.warehouse.findMany({
    orderBy: { createdAt: "desc" },
  });
}

export async function createWarehouse(input: CreateWarehouseInput) {
  try {
    return await prisma.warehouse.create({
      data: {
        name: input.name,
        location: input.location,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ConflictError(
        `Warehouse "${input.name}" already exists`,
        "WAREHOUSE_ALREADY_EXISTS"
      );
    }
    throw error;
  }
}

export async function getWarehouseById(id: string) {
  const warehouse = await prisma.warehouse.findUnique({
    where: { id },
    include: {
      stocks: {
        include: {
          product: true,
        },
        orderBy: {
          product: {
            name: "asc",
          },
        },
      },
    },
  });

  if (!warehouse) {
    throw new NotFoundError("Warehouse not found", "WAREHOUSE_NOT_FOUND");
  }

  return warehouse;
}
