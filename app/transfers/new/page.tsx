"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { Spinner } from "@/components/Spinner";
import { useToast } from "@/components/Toast";
import { apiClient, getErrorMessage } from "@/lib/api-client";
import { notifyStockDataUpdated } from "@/lib/events";
import type { ProductDto, WarehouseDetailDto, WarehouseDto } from "@/types";

interface FormErrors {
  fromWarehouseId?: string;
  toWarehouseId?: string;
  productId?: string;
  quantity?: string;
}

function NewTransferContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialFrom = searchParams.get("from") ?? "";
  const initialTo = searchParams.get("to") ?? "";
  const initialProduct = searchParams.get("product") ?? "";

  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fromWarehouseId, setFromWarehouseId] = useState(initialFrom);
  const [toWarehouseId, setToWarehouseId] = useState(
    initialTo && initialTo !== initialFrom ? initialTo : ""
  );
  const [productId, setProductId] = useState(initialProduct);
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const [sourceDetail, setSourceDetail] = useState<WarehouseDetailDto | null>(
    null
  );
  const [destDetail, setDestDetail] = useState<WarehouseDetailDto | null>(null);
  const [loadingStock, setLoadingStock] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [warehouseList, productList] = await Promise.all([
        apiClient.listWarehouses(),
        apiClient.listProducts(),
      ]);
      setWarehouses(warehouseList);
      setProducts(productList);
      if (
        initialFrom &&
        !warehouseList.some((warehouse) => warehouse.id === initialFrom)
      ) {
        setFromWarehouseId("");
      }
      if (
        initialTo &&
        !warehouseList.some((warehouse) => warehouse.id === initialTo)
      ) {
        setToWarehouseId("");
      }
      if (
        initialProduct &&
        !productList.some((product) => product.id === initialProduct)
      ) {
        setProductId("");
      }
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, initialFrom, initialTo, initialProduct]);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    if (!fromWarehouseId) {
      setSourceDetail(null);
      setStockError(null);
      return;
    }

    let cancelled = false;
    setLoadingStock(true);
    setStockError(null);

    apiClient
      .getWarehouse(fromWarehouseId)
      .then((detail) => {
        if (!cancelled) {
          setSourceDetail(detail);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSourceDetail(null);
          const message = getErrorMessage(err);
          setStockError(message);
          showToast(message, "error");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingStock(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fromWarehouseId, showToast]);

  useEffect(() => {
    if (!toWarehouseId) {
      setDestDetail(null);
      return;
    }

    let cancelled = false;
    apiClient
      .getWarehouse(toWarehouseId)
      .then((detail) => {
        if (!cancelled) {
          setDestDetail(detail);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDestDetail(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [toWarehouseId]);

  const handleSourceChange = (nextFromId: string) => {
    setFromWarehouseId(nextFromId);
    setFormErrors((prev) => ({ ...prev, fromWarehouseId: undefined }));
    if (nextFromId && nextFromId === toWarehouseId) {
      setToWarehouseId("");
    }
  };

  const destinationWarehouses = warehouses.filter(
    (w) => w.id !== fromWarehouseId
  );

  const hasSelectedSourceAndProduct = Boolean(fromWarehouseId && productId);
  const availableStock =
    hasSelectedSourceAndProduct && sourceDetail
      ? (sourceDetail.stocks.find((s) => s.productId === productId)?.quantity ??
        0)
      : null;

  const destCurrentStock =
    toWarehouseId && productId && destDetail
      ? (destDetail.stocks.find((s) => s.productId === productId)?.quantity ?? 0)
      : null;

  const parsedQuantity = quantity.trim() ? Number(quantity) : NaN;
  const isQuantityValidInt =
    Number.isInteger(parsedQuantity) && parsedQuantity > 0;
  const exceedsAvailable =
    availableStock !== null &&
    Number.isFinite(parsedQuantity) &&
    parsedQuantity > availableStock;
  const isBlockedByStock =
    hasSelectedSourceAndProduct &&
    !loadingStock &&
    (stockError !== null ||
      availableStock === null ||
      availableStock <= 0 ||
      exceedsAvailable ||
      (quantity.trim().length > 0 && !isQuantityValidInt));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: FormErrors = {};

    if (!fromWarehouseId) {
      errors.fromWarehouseId = "Select a source warehouse";
    }
    if (!toWarehouseId) {
      errors.toWarehouseId = "Select a destination warehouse";
    } else if (toWarehouseId === fromWarehouseId) {
      errors.toWarehouseId = "Destination must differ from source";
    }
    if (!productId) {
      errors.productId = "Select a product";
    }
    if (!quantity.trim() || !isQuantityValidInt) {
      errors.quantity = "Quantity must be a whole number greater than 0";
    } else if (availableStock !== null && parsedQuantity > availableStock) {
      errors.quantity = `Quantity cannot exceed available stock (${availableStock})`;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    setFormErrors({});
    try {
      await apiClient.createTransfer({
        fromWarehouseId,
        toWarehouseId,
        productId,
        quantity: parsedQuantity,
        notes: notes.trim() || undefined,
      });
      showToast("Transfer created as Pending", "success");
      notifyStockDataUpdated();
      router.push("/transfers");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Spinner label="Loading transfer form..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadOptions()} />;
  }

  if (warehouses.length < 2 || products.length === 0) {
    return (
      <EmptyState
        title="Cannot create a transfer yet"
        description="You need at least 2 warehouses and 1 product before creating a stock transfer."
        action={
          <Link href="/warehouses">
            <Button size="sm">Manage Warehouses</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          href="/transfers"
          className="inline-flex items-center text-sm font-semibold text-[#0b5da7] hover:underline"
        >
          ← Back to Transfers
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          New Stock Transfer
        </h1>
        <p className="text-sm text-slate-600">
          New transfers are created with Pending status. Inventory balances
          update upon completion.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transfer Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Source Warehouse"
                placeholder="Select source..."
                value={fromWarehouseId}
                onChange={(e) => handleSourceChange(e.target.value)}
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: `${w.name} (${w.location})`,
                }))}
                error={formErrors.fromWarehouseId}
                disabled={submitting}
              />
              <Select
                label="Destination Warehouse"
                placeholder="Select destination..."
                value={toWarehouseId}
                onChange={(e) => {
                  setToWarehouseId(e.target.value);
                  setFormErrors((prev) => ({
                    ...prev,
                    toWarehouseId: undefined,
                  }));
                }}
                options={destinationWarehouses.map((w) => ({
                  value: w.id,
                  label: `${w.name} (${w.location})`,
                }))}
                error={formErrors.toWarehouseId}
                disabled={submitting || !fromWarehouseId}
              />
            </div>

            <Select
              label="Product"
              placeholder="Select product..."
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setFormErrors((prev) => ({ ...prev, productId: undefined }));
              }}
              options={products.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.sku})`,
              }))}
              error={formErrors.productId}
              disabled={submitting}
            />

            {hasSelectedSourceAndProduct && (
              <div
                aria-live="polite"
                className={`rounded-lg border p-4 text-sm ${
                  loadingStock
                    ? "border-slate-200 bg-slate-50 text-slate-600"
                    : stockError
                      ? "border-red-200 bg-red-50 text-red-700"
                      : availableStock !== null && availableStock > 0
                        ? "border-blue-200 bg-blue-50/70 text-slate-800"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {loadingStock ? (
                  <span>Checking available stock...</span>
                ) : stockError ? (
                  <span>{stockError}</span>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Source ({sourceDetail?.name})
                      </p>
                      <p className="mt-0.5 text-base font-bold text-[#0b5da7]">
                        Available: {availableStock ?? 0}
                        {isQuantityValidInt &&
                          availableStock !== null &&
                          parsedQuantity <= availableStock && (
                            <span className="ml-2 text-xs font-medium text-slate-600">
                              → {availableStock - parsedQuantity} after
                              completion
                            </span>
                          )}
                      </p>
                    </div>
                    {destDetail && destCurrentStock !== null && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Destination ({destDetail.name})
                        </p>
                        <p className="mt-0.5 text-base font-bold text-emerald-700">
                          Current: {destCurrentStock}
                          {isQuantityValidInt && (
                            <span className="ml-2 text-xs font-medium text-slate-600">
                              → {destCurrentStock + parsedQuantity} after
                              completion
                            </span>
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Quantity"
                type="number"
                min={1}
                step={1}
                placeholder="Enter quantity"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setFormErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                error={
                  formErrors.quantity ??
                  (exceedsAvailable && availableStock !== null
                    ? `Requested quantity exceeds available stock (${availableStock})`
                    : undefined)
                }
                disabled={submitting}
              />

              <Input
                label="Notes (optional)"
                placeholder="e.g. Monthly inventory replenishment"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Link href="/transfers">
                <Button variant="secondary" disabled={submitting}>
                  Cancel
                </Button>
              </Link>
              <Button
                type="submit"
                variant="accent"
                loading={submitting}
                disabled={loadingStock || isBlockedByStock}
              >
                Create Transfer
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function NewTransferPage() {
  return (
    <Suspense fallback={<Spinner label="Loading transfer form..." />}>
      <NewTransferContent />
    </Suspense>
  );
}
