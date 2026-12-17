"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { Spinner } from "@/components/Spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/Table";
import { useToast } from "@/components/Toast";
import { apiClient, getErrorMessage } from "@/lib/api-client";
import { notifyStockDataUpdated } from "@/lib/events";
import { downloadExcelCsv } from "@/lib/export";
import { formatDateTime } from "@/lib/format";
import type { ProductDto, WarehouseDetailDto } from "@/types";

type AdjustmentMode = "exact" | "delta";

export default function WarehouseDetailPage() {
  const params = useParams<{ id: string }>();
  const warehouseId = params.id;
  const { showToast } = useToast();

  const [warehouse, setWarehouse] = useState<WarehouseDetailDto | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<AdjustmentMode>("exact");

  const [rowQuantities, setRowQuantities] = useState<Record<string, string>>(
    {}
  );
  const [rowDeltas, setRowDeltas] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [savingProductId, setSavingProductId] = useState<string | null>(null);

  const [addProductId, setAddProductId] = useState("");
  const [addQuantity, setAddQuantity] = useState("");
  const [addErrors, setAddErrors] = useState<{
    productId?: string;
    quantity?: string;
  }>({});
  const [addingStock, setAddingStock] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, productList] = await Promise.all([
        apiClient.getWarehouse(warehouseId),
        apiClient.listProducts(),
      ]);
      setWarehouse(detail);
      setProducts(productList);

      const initialQty: Record<string, string> = {};
      const initialDelta: Record<string, string> = {};
      for (const stock of detail.stocks) {
        initialQty[stock.productId] = String(stock.quantity);
        initialDelta[stock.productId] = "";
      }
      setRowQuantities(initialQty);
      setRowDeltas(initialDelta);
      setRowErrors({});
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [warehouseId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const parseNonNegativeInt = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) return null;
    return parsed;
  };

  const handleSetRowQuantity = async (
    productId: string,
    productName: string
  ) => {
    const rawValue = rowQuantities[productId] ?? "";
    const parsed = parseNonNegativeInt(rawValue);
    if (parsed === null) {
      setRowErrors((prev) => ({
        ...prev,
        [productId]: "Enter a whole number >= 0",
      }));
      return;
    }

    setSavingProductId(productId);
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    try {
      await apiClient.upsertStock(warehouseId, {
        productId,
        quantity: parsed,
      });
      showToast(`Updated ${productName} stock to ${parsed}`, "success");
      notifyStockDataUpdated();
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSavingProductId(null);
    }
  };

  const handleAdjustRowDelta = async (
    productId: string,
    productName: string,
    currentQty: number
  ) => {
    const rawDelta = (rowDeltas[productId] ?? "").trim();
    const delta = Number(rawDelta);
    if (!rawDelta || !Number.isInteger(delta) || delta === 0) {
      setRowErrors((prev) => ({
        ...prev,
        [productId]: "Enter a non-zero integer (e.g. 10 or -5)",
      }));
      return;
    }

    const nextQty = currentQty + delta;
    if (nextQty < 0) {
      setRowErrors((prev) => ({
        ...prev,
        [productId]: `Result cannot be below 0 (current: ${currentQty})`,
      }));
      return;
    }

    setSavingProductId(productId);
    setRowErrors((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
    try {
      await apiClient.upsertStock(warehouseId, {
        productId,
        quantity: nextQty,
      });
      const sign = delta > 0 ? `+${delta}` : String(delta);
      showToast(
        `Adjusted ${productName} by ${sign} -> ${nextQty} units`,
        "success"
      );
      notifyStockDataUpdated();
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSavingProductId(null);
    }
  };

  const handleAddProductStock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: { productId?: string; quantity?: string } = {};

    if (!addProductId) {
      errors.productId = "Select a product";
    }

    const parsed = parseNonNegativeInt(addQuantity);
    if (parsed === null) {
      errors.quantity = "Quantity must be a whole number >= 0";
    }

    if (Object.keys(errors).length > 0 || parsed === null) {
      setAddErrors(errors);
      return;
    }

    setAddingStock(true);
    setAddErrors({});
    try {
      await apiClient.upsertStock(warehouseId, {
        productId: addProductId,
        quantity: parsed,
      });
      showToast("Product stock saved", "success");
      setAddProductId("");
      setAddQuantity("");
      notifyStockDataUpdated();
      await loadData();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setAddingStock(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading warehouse details..." />;
  }

  if (error || !warehouse) {
    return (
      <ErrorState
        message={error ?? "Warehouse not found"}
        onRetry={() => void loadData()}
      />
    );
  }

  const totalUnits = warehouse.stocks.reduce((sum, s) => sum + s.quantity, 0);
  const lowStockCount = warehouse.stocks.filter((s) => s.quantity <= 20).length;
  const filteredStocks = warehouse.stocks.filter((stock) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      stock.product.name.toLowerCase().includes(q) ||
      stock.product.sku.toLowerCase().includes(q)
    );
  });

  const handleDownloadWarehouseStock = () => {
    if (filteredStocks.length === 0) {
      showToast("No stock rows to export", "info");
      return;
    }
    downloadExcelCsv(
      `${warehouse.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-stock-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Warehouse", "Location", "Product", "SKU", "Quantity"],
      filteredStocks.map((s) => [
        warehouse.name,
        warehouse.location,
        s.product.name,
        s.product.sku,
        s.quantity,
      ])
    );
    showToast(`Downloaded ${warehouse.name} stock sheet for Excel`, "success");
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/warehouses"
          className="inline-flex items-center text-sm font-semibold text-[#0b5da7] hover:underline"
        >
          ← Back to Warehouses
        </Link>
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {warehouse.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {warehouse.location} · Created{" "}
              {formatDateTime(warehouse.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={handleDownloadWarehouseStock}
              disabled={filteredStocks.length === 0}
            >
              Export Excel
            </Button>
            <Link
              href={`/transfers/new?from=${encodeURIComponent(warehouse.id)}`}
            >
              <Button variant="accent">New Transfer</Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Stocked Products
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {warehouse.stocks.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Units
            </p>
            <p className="mt-1 text-2xl font-bold text-[#0b5da7]">
              {totalUnits.toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Low Stock (≤ 20)
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">
              {lowStockCount}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add / Set Product Stock</CardTitle>
        </CardHeader>
        <CardContent>
          {products.length === 0 ? (
            <p className="text-sm text-slate-600">
              No products exist yet.{" "}
              <Link
                href="/products"
                className="font-semibold text-[#0b5da7] hover:underline"
              >
                Create a product
              </Link>{" "}
              before assigning warehouse stock.
            </p>
          ) : (
            <form
              onSubmit={(e) => void handleAddProductStock(e)}
              className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end"
            >
              <Select
                label="Product"
                placeholder="Choose a product..."
                value={addProductId}
                onChange={(e) => {
                  setAddProductId(e.target.value);
                  setAddErrors((prev) => ({ ...prev, productId: undefined }));
                }}
                options={products.map((product) => ({
                  value: product.id,
                  label: `${product.name} (${product.sku})`,
                }))}
                error={addErrors.productId}
                disabled={addingStock}
              />
              <Input
                label="Quantity"
                type="number"
                min={0}
                step={1}
                placeholder="0"
                value={addQuantity}
                onChange={(e) => {
                  setAddQuantity(e.target.value);
                  setAddErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                error={addErrors.quantity}
                disabled={addingStock}
              />
              <div>
                <Button
                  type="submit"
                  loading={addingStock}
                  className="w-full sm:w-auto"
                >
                  Save Stock
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Warehouse Inventory
            </h2>
            <div className="mt-1.5 inline-flex rounded-md border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMode("exact");
                  setRowErrors({});
                }}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  mode === "exact"
                    ? "bg-[#0b5da7] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Set Exact Qty
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("delta");
                  setRowErrors({});
                }}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                  mode === "delta"
                    ? "bg-[#0b5da7] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Adjust (+/-)
              </button>
            </div>
          </div>
          {warehouse.stocks.length > 0 && (
            <div className="w-full sm:w-64">
              <Input
                label="Filter Stock"
                placeholder="Search product or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {warehouse.stocks.length === 0 ? (
          <EmptyState
            title="No stock recorded"
            description="Add a product above to set initial inventory for this warehouse."
          />
        ) : filteredStocks.length === 0 ? (
          <EmptyState
            title="No matching stock rows"
            description="Clear the filter to see all stocked products."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSearch("")}
              >
                Clear filter
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Product</TableHeaderCell>
                <TableHeaderCell>SKU</TableHeaderCell>
                <TableHeaderCell>Current Stock</TableHeaderCell>
                <TableHeaderCell>
                  {mode === "exact" ? "Set Quantity" : "Adjust (+/-)"}
                </TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredStocks.map((stock) => {
                const isSaving = savingProductId === stock.productId;
                const rowError = rowErrors[stock.productId];
                const inputId = `qty-${stock.productId}`;
                return (
                  <TableRow key={stock.id}>
                    <TableCell className="font-semibold text-slate-900">
                      {stock.product.name}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {stock.product.sku}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          stock.quantity === 0
                            ? "bg-red-50 text-red-700"
                            : stock.quantity <= 20
                              ? "bg-amber-50 text-amber-700"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {stock.quantity} units
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {mode === "exact" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <label htmlFor={inputId} className="sr-only">
                              Quantity for {stock.product.name}
                            </label>
                            <input
                              id={inputId}
                              type="number"
                              min={0}
                              step={1}
                              value={rowQuantities[stock.productId] ?? ""}
                              onChange={(e) => {
                                setRowQuantities((prev) => ({
                                  ...prev,
                                  [stock.productId]: e.target.value,
                                }));
                                setRowErrors((prev) => {
                                  if (!prev[stock.productId]) return prev;
                                  const next = { ...prev };
                                  delete next[stock.productId];
                                  return next;
                                });
                              }}
                              disabled={isSaving}
                              aria-invalid={rowError ? true : undefined}
                              className={`w-24 rounded-md border px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                                rowError
                                  ? "border-red-500 focus:ring-red-200"
                                  : "border-slate-300 focus:border-[#0b5da7] focus:ring-blue-200"
                              }`}
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={isSaving}
                              onClick={() =>
                                void handleSetRowQuantity(
                                  stock.productId,
                                  stock.product.name
                                )
                              }
                            >
                              Set quantity
                            </Button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <label htmlFor={inputId} className="sr-only">
                              Delta adjustment for {stock.product.name}
                            </label>
                            <input
                              id={inputId}
                              type="number"
                              step={1}
                              placeholder="+10 / -5"
                              value={rowDeltas[stock.productId] ?? ""}
                              onChange={(e) => {
                                setRowDeltas((prev) => ({
                                  ...prev,
                                  [stock.productId]: e.target.value,
                                }));
                                setRowErrors((prev) => {
                                  if (!prev[stock.productId]) return prev;
                                  const next = { ...prev };
                                  delete next[stock.productId];
                                  return next;
                                });
                              }}
                              disabled={isSaving}
                              aria-invalid={rowError ? true : undefined}
                              className={`w-28 rounded-md border px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                                rowError
                                  ? "border-red-500 focus:ring-red-200"
                                  : "border-slate-300 focus:border-[#0b5da7] focus:ring-blue-200"
                              }`}
                            />
                            <Button
                              size="sm"
                              variant="primary"
                              loading={isSaving}
                              onClick={() =>
                                void handleAdjustRowDelta(
                                  stock.productId,
                                  stock.product.name,
                                  stock.quantity
                                )
                              }
                            >
                              Apply delta
                            </Button>
                          </div>
                        )}
                        {rowError && (
                          <p role="alert" className="text-xs text-red-600">
                            {rowError}
                          </p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
