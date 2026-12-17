import { describe, expect, it } from "vitest";
import {
  createProductSchema,
  createTransferSchema,
  createWarehouseSchema,
  idSchema,
  listTransfersQuerySchema,
  updateTransferStatusSchema,
  upsertStockSchema,
} from "@/lib/validators";

describe("zod validators", () => {
  describe("idSchema", () => {
    it("accepts non-empty trimmed strings and rejects empty ones", () => {
      expect(idSchema.parse("  wh_123  ")).toBe("wh_123");
      expect(() => idSchema.parse("")).toThrow();
      expect(() => idSchema.parse("   ")).toThrow();
    });
  });

  describe("createWarehouseSchema", () => {
    it("accepts valid warehouse payload and trims strings", () => {
      expect(
        createWarehouseSchema.parse({
          name: "  North Hub  ",
          location: "  Seattle, WA  ",
        })
      ).toEqual({ name: "North Hub", location: "Seattle, WA" });
    });

    it("rejects empty name or location", () => {
      expect(() =>
        createWarehouseSchema.parse({ name: "", location: "Seattle" })
      ).toThrow();
      expect(() =>
        createWarehouseSchema.parse({ name: "North", location: "   " })
      ).toThrow();
    });
  });

  describe("createProductSchema", () => {
    it("accepts valid product payload", () => {
      expect(
        createProductSchema.parse({ name: "Scanner", sku: "SKU-001" })
      ).toEqual({ name: "Scanner", sku: "SKU-001" });
    });

    it("rejects missing or blank sku", () => {
      expect(() =>
        createProductSchema.parse({ name: "Scanner", sku: " " })
      ).toThrow();
    });
  });

  describe("upsertStockSchema", () => {
    it("accepts 0 and positive integers", () => {
      expect(
        upsertStockSchema.parse({ productId: "prod_1", quantity: 0 })
      ).toEqual({ productId: "prod_1", quantity: 0 });
      expect(
        upsertStockSchema.parse({ productId: "prod_1", quantity: 25 })
      ).toEqual({ productId: "prod_1", quantity: 25 });
    });

    it("rejects negative numbers, floats, and empty productId", () => {
      expect(() =>
        upsertStockSchema.parse({ productId: "prod_1", quantity: -1 })
      ).toThrow();
      expect(() =>
        upsertStockSchema.parse({ productId: "prod_1", quantity: 1.5 })
      ).toThrow();
      expect(() =>
        upsertStockSchema.parse({ productId: "", quantity: 5 })
      ).toThrow();
    });
  });

  describe("createTransferSchema", () => {
    it("accepts valid transfer payloads with and without notes", () => {
      expect(
        createTransferSchema.parse({
          fromWarehouseId: "wh_1",
          toWarehouseId: "wh_2",
          productId: "prod_1",
          quantity: 10,
        })
      ).toEqual({
        fromWarehouseId: "wh_1",
        toWarehouseId: "wh_2",
        productId: "prod_1",
        quantity: 10,
      });

      expect(
        createTransferSchema.parse({
          fromWarehouseId: "wh_1",
          toWarehouseId: "wh_2",
          productId: "prod_1",
          quantity: 3,
          notes: "  Urgent restock  ",
        })
      ).toEqual({
        fromWarehouseId: "wh_1",
        toWarehouseId: "wh_2",
        productId: "prod_1",
        quantity: 3,
        notes: "Urgent restock",
      });

      expect(
        createTransferSchema.parse({
          fromWarehouseId: "wh_1",
          toWarehouseId: "wh_2",
          productId: "prod_1",
          quantity: 2,
          notes: null,
        })
      ).toEqual({
        fromWarehouseId: "wh_1",
        toWarehouseId: "wh_2",
        productId: "prod_1",
        quantity: 2,
        notes: null,
      });
    });

    it("rejects same source and destination warehouse", () => {
      const result = createTransferSchema.safeParse({
        fromWarehouseId: "wh_1",
        toWarehouseId: "wh_1",
        productId: "prod_1",
        quantity: 5,
      });
      expect(result.success).toBe(false);
    });

    it("rejects non-positive or non-integer quantities", () => {
      for (const badQty of [0, -5, 2.5]) {
        expect(
          createTransferSchema.safeParse({
            fromWarehouseId: "wh_1",
            toWarehouseId: "wh_2",
            productId: "prod_1",
            quantity: badQty,
          }).success
        ).toBe(false);
      }
    });
  });

  describe("updateTransferStatusSchema", () => {
    it("accepts valid transfer statuses and rejects unknown values", () => {
      expect(
        updateTransferStatusSchema.parse({ status: "IN_TRANSIT" })
      ).toEqual({ status: "IN_TRANSIT" });
      expect(() =>
        updateTransferStatusSchema.parse({ status: "ARCHIVED" })
      ).toThrow();
    });
  });

  describe("listTransfersQuerySchema", () => {
    it("accepts optional filters and rejects invalid status", () => {
      expect(listTransfersQuerySchema.parse({})).toEqual({});
      expect(
        listTransfersQuerySchema.parse({
          status: "PENDING",
          warehouseId: "wh_1",
        })
      ).toEqual({ status: "PENDING", warehouseId: "wh_1" });
      expect(() =>
        listTransfersQuerySchema.parse({ status: "UNKNOWN" })
      ).toThrow();
    });
  });
});
