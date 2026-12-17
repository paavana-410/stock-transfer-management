"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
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
import { downloadExcelCsv } from "@/lib/export";
import { formatDateTime, formatShortId } from "@/lib/format";
import type { ProductDto, TransferDto, WarehouseDetailDto } from "@/types";

interface DashboardState {
  warehouses: WarehouseDetailDto[];
  products: ProductDto[];
  transfers: TransferDto[];
}

const LOW_STOCK_THRESHOLD = 20;

export default function DashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const [warehouseList, products, transfers] = await Promise.all([
          apiClient.listWarehouses(),
          apiClient.listProducts(),
          apiClient.listTransfers(),
        ]);

        const warehouseDetails = await Promise.all(
          warehouseList.map((w) => apiClient.getWarehouse(w.id))
        );

        setData({ warehouses: warehouseDetails, products, transfers });
      } catch (err) {
        const message = getErrorMessage(err);
        setError(message);
        showToast(message, "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (loading) {
    return <Spinner label="Loading dashboard..." />;
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Unable to load dashboard"}
        onRetry={() => void loadDashboard(false)}
      />
    );
  }

  const pendingCount = data.transfers.filter(
    (t) => t.status === "PENDING"
  ).length;
  const inTransitCount = data.transfers.filter(
    (t) => t.status === "IN_TRANSIT"
  ).length;
  const completedCount = data.transfers.filter(
    (t) => t.status === "COMPLETED"
  ).length;
  const totalUnits = data.warehouses.reduce(
    (acc, w) => acc + w.stocks.reduce((sum, s) => sum + s.quantity, 0),
    0
  );
  const lowStockItems = data.warehouses.flatMap((w) =>
    w.stocks
      .filter((s) => s.quantity <= LOW_STOCK_THRESHOLD)
      .map((s) => ({
        warehouseId: w.id,
        warehouseName: w.name,
        productId: s.productId,
        productName: s.product.name,
        sku: s.product.sku,
        quantity: s.quantity,
      }))
  );
  const recentTransfers = data.transfers.slice(0, 5);

  const handleDownloadSnapshot = () => {
    const rows = data.warehouses.flatMap((w) =>
      w.stocks.map((s) => [
        w.name,
        w.location,
        s.product.name,
        s.product.sku,
        s.quantity,
      ])
    );
    downloadExcelCsv(
      `inventory-snapshot-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Warehouse", "Location", "Product", "SKU", "Quantity"],
      rows
    );
    showToast("Inventory snapshot exported", "success");
  };

  const warehouseWord =
    data.warehouses.length === 1 ? "warehouse" : "warehouses";
  const completedWord =
    completedCount === 1 ? "completed transfer" : "completed transfers";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Total inventory: {totalUnits.toLocaleString()} units across{" "}
            {data.warehouses.length} {warehouseWord} ({completedCount}{" "}
            {completedWord}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={refreshing}
            onClick={() => void loadDashboard(true)}
          >
            Refresh
          </Button>
          <Button variant="secondary" onClick={handleDownloadSnapshot}>
            Export Excel
          </Button>
          <Link href="/reports">
            <Button variant="secondary">Reports</Button>
          </Link>
          <Link href="/transfers/new">
            <Button variant="accent">New Transfer</Button>
          </Link>
        </div>
      </div>

      {lowStockItems.length > 0 && (
        <div
          role="region"
          aria-label="Low stock alerts"
          className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-semibold text-amber-950">
              Low Stock Notice: {lowStockItems.length} inventory{" "}
              {lowStockItems.length === 1 ? "record" : "records"} at or below{" "}
              {LOW_STOCK_THRESHOLD} units
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              {lowStockItems
                .slice(0, 3)
                .map(
                  (item) =>
                    `${item.warehouseName}: ${item.productName} (${item.quantity})`
                )
                .join(" · ")}
              {lowStockItems.length > 3
                ? ` · +${lowStockItems.length - 3} more`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/transfers/new?to=${encodeURIComponent(lowStockItems[0].warehouseId)}&product=${encodeURIComponent(lowStockItems[0].productId)}`}
            >
              <Button size="sm" variant="accent">
                Restock {lowStockItems[0].warehouseName}
              </Button>
            </Link>
            <Link href="/reports">
              <Button size="sm" variant="secondary">
                View Report
              </Button>
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/warehouses" className="group block">
          <Card className="transition-all group-hover:border-[#0b5da7]/50 group-hover:shadow-sm">
            <CardContent className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Warehouses
                </p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900">
                  {data.warehouses.length}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0b5da7] group-hover:underline">
                  View all
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-[#0b5da7]">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"
                  />
                </svg>
              </span>
            </CardContent>
          </Card>
        </Link>

        <Link href="/products" className="group block">
          <Card className="transition-all group-hover:border-[#0b5da7]/50 group-hover:shadow-sm">
            <CardContent className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Products
                </p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900">
                  {data.products.length}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0b5da7] group-hover:underline">
                  View all
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10"
                  />
                </svg>
              </span>
            </CardContent>
          </Card>
        </Link>

        <Link href="/transfers?status=PENDING" className="group block">
          <Card className="transition-all group-hover:border-[#0b5da7]/50 group-hover:shadow-sm">
            <CardContent className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pending Transfers
                </p>
                <p className="mt-1.5 text-3xl font-bold text-slate-900">
                  {pendingCount}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0b5da7] group-hover:underline">
                  View pending
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </span>
            </CardContent>
          </Card>
        </Link>

        <Link href="/transfers?status=IN_TRANSIT" className="group block">
          <Card className="transition-all group-hover:border-[#0b5da7]/50 group-hover:shadow-sm">
            <CardContent className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  In-Transit Transfers
                </p>
                <p className="mt-1.5 text-3xl font-bold text-[#0b5da7]">
                  {inTransitCount}
                </p>
                <p className="mt-1 text-xs font-medium text-[#0b5da7] group-hover:underline">
                  View in-transit
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-[#0b5da7]">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0"
                  />
                </svg>
              </span>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Recent Transfers
            </h2>
            <Link
              href="/transfers"
              className="text-sm font-semibold text-[#0b5da7] hover:underline"
            >
              View all
            </Link>
          </div>

          {recentTransfers.length === 0 ? (
            <EmptyState
              title="No transfers recorded"
              description="Create a transfer to move stock between warehouses."
              action={
                <Link href="/transfers/new">
                  <Button size="sm">New Transfer</Button>
                </Link>
              }
            />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>ID</TableHeaderCell>
                  <TableHeaderCell>Product</TableHeaderCell>
                  <TableHeaderCell>Route</TableHeaderCell>
                  <TableHeaderCell>Quantity</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell>Created</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recentTransfers.map((transfer) => (
                  <TableRow key={transfer.id}>
                    <TableCell>
                      <Link
                        href={`/transfers/${transfer.id}`}
                        className="font-mono text-xs font-semibold text-[#0b5da7] hover:underline"
                      >
                        {formatShortId(transfer.id)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900">
                        {transfer.product.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {transfer.product.sku}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Link
                        href={`/warehouses/${transfer.fromWarehouseId}`}
                        className="font-medium text-slate-800 hover:text-[#0b5da7] hover:underline"
                      >
                        {transfer.fromWarehouse.name}
                      </Link>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <Link
                        href={`/warehouses/${transfer.toWarehouseId}`}
                        className="font-medium text-slate-800 hover:text-[#0b5da7] hover:underline"
                      >
                        {transfer.toWarehouse.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-semibold">
                      {transfer.quantity}
                    </TableCell>
                    <TableCell>
                      <Badge status={transfer.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-slate-500">
                      {formatDateTime(transfer.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Warehouse Stock Summary</CardTitle>
            <Link
              href="/warehouses"
              className="text-xs font-semibold text-[#0b5da7] hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {data.warehouses.length === 0 ? (
              <div className="p-5 text-sm text-slate-500">
                No warehouses registered.
              </div>
            ) : (
              data.warehouses.map((warehouse) => {
                const units = warehouse.stocks.reduce(
                  (sum, s) => sum + s.quantity,
                  0
                );
                const pct =
                  totalUnits > 0 ? Math.round((units / totalUnits) * 100) : 0;
                return (
                  <Link
                    key={warehouse.id}
                    href={`/warehouses/${warehouse.id}`}
                    className="block px-5 py-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {warehouse.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {warehouse.location} · {warehouse.stocks.length}{" "}
                          {warehouse.stocks.length === 1 ? "product" : "products"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-[#0b5da7]">
                          {units.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          units ({pct}%)
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#0b5da7]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
