import { z } from "zod";
import { TRANSFER_STATUSES } from "./transfer-rules";

export const idSchema = z.string().trim().min(1, "id is required");

export const createWarehouseSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(120),
  location: z.string().trim().min(1, "location is required").max(200),
});

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "name is required").max(120),
  sku: z.string().trim().min(1, "sku is required").max(64),
});

export const upsertStockSchema = z.object({
  productId: z.string().trim().min(1, "productId is required"),
  quantity: z
    .number()
    .int("quantity must be an integer")
    .min(0, "quantity must be greater than or equal to 0"),
});

export const transferStatusSchema = z.enum(TRANSFER_STATUSES);

export const createTransferSchema = z
  .object({
    fromWarehouseId: z
      .string()
      .trim()
      .min(1, "fromWarehouseId is required"),
    toWarehouseId: z
      .string()
      .trim()
      .min(1, "toWarehouseId is required"),
    productId: z.string().trim().min(1, "productId is required"),
    quantity: z
      .number()
      .int("quantity must be an integer")
      .positive("quantity must be greater than 0"),
    notes: z.string().trim().max(1000).nullish(),
  })
  .refine((data) => data.fromWarehouseId !== data.toWarehouseId, {
    message: "Source and destination warehouses must be different",
    path: ["toWarehouseId"],
  });

export const updateTransferStatusSchema = z.object({
  status: transferStatusSchema,
});

export const listTransfersQuerySchema = z.object({
  status: transferStatusSchema.optional(),
  warehouseId: z.string().trim().min(1).optional(),
});

export type CreateWarehouseInput = z.infer<typeof createWarehouseSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpsertStockInput = z.infer<typeof upsertStockSchema>;
export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type UpdateTransferStatusInput = z.infer<
  typeof updateTransferStatusSchema
>;
export type ListTransfersQuery = z.infer<typeof listTransfersQuerySchema>;
