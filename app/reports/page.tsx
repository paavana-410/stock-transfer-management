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
import {
  downloadExcelCsv,
  downloadRawCsv,
  escapeCsvCell,
} from "@/lib/export";
import { formatDateTime, formatShortId } from "@/lib/format";
import type {
  HealthStatusDto,
  ProductDto,
  TransferDto,
  WarehouseDetailDto,
} from "@/types";

interface ReportsState {
  health: HealthStatusDto;
  warehouses: WarehouseDetailDto[];
  products: ProductDto[];
  transfers: TransferDto[];
}

const LOW_STOCK_THRESHOLD = 20;

export default function ReportsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ReportsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const [health, warehouseList, products, transfers] = await Promise.all([
          apiClient.getHealth(),
          apiClient.listWarehouses(),
          apiClient.listProducts(),
          apiClient.listTransfers(),
        ]);

        const warehouses = await Promise.all(
          warehouseList.map((w) => apiClient.getWarehouse(w.id))
        );

        setData({ health, warehouses, products, transfers });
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
    void loadReports(false);
  }, [loadReports]);

  if (loading) {
    return <Spinner label="Loading monitoring & reporting center..." />;
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error ?? "Unable to load reports"}
        onRetry={() => void loadReports(false)}
      />
    );
  }

  const totalUnits = data.warehouses.reduce(
    (sum, w) => sum + w.stocks.reduce((acc, s) => acc + s.quantity, 0),
    0
  );

  const lowStockAlerts = data.warehouses.flatMap((warehouse) =>
    warehouse.stocks
      .filter((stock) => stock.quantity <= LOW_STOCK_THRESHOLD)
      .map((stock) => ({
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        warehouseLocation: warehouse.location,
        productId: stock.productId,
        productName: stock.product.name,
        sku: stock.product.sku,
        quantity: stock.quantity,
      }))
  );

  const activeTransfers = data.transfers.filter(
    (t) => t.status === "PENDING" || t.status === "IN_TRANSIT"
  );
  const completedCount = data.transfers.filter(
    (t) => t.status === "COMPLETED"
  ).length;
  const cancelledCount = data.transfers.filter(
    (t) => t.status === "CANCELLED"
  ).length;
  const completionRate =
    data.transfers.length > 0
      ? Math.round((completedCount / data.transfers.length) * 100)
      : 0;

  const getStockQty = (warehouse: WarehouseDetailDto, productId: string) =>
    warehouse.stocks.find((s) => s.productId === productId)?.quantity ?? 0;

  const handleDownloadFullReport = () => {
    const lines: string[] = [];
    lines.push("SECTION,STOCKFLOW PRO OPERATIONS REPORT");
    lines.push(`Generated At,${escapeCsvCell(new Date().toISOString())}`);
    lines.push(
      `DB Health,${data.health.status} (${data.health.dbLatencyMs} ms)`
    );
    lines.push(`Total Warehouses,${data.warehouses.length}`);
    lines.push(`Total Products,${data.products.length}`);
    lines.push(`Total Units Across Network,${totalUnits}`);
    lines.push(`Total Transfers,${data.transfers.length}`);
    lines.push(`Completion Rate,${completionRate}%`);
    lines.push("");

    lines.push("SECTION,WAREHOUSE STOCK MATRIX");
    lines.push(
      [
        "Product Name",
        "SKU",
        ...data.warehouses.map((w) => `${w.name} (${w.location})`),
        "Total Units",
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(",")
    );
    for (const product of data.products) {
      const perWh = data.warehouses.map((w) => getStockQty(w, product.id));
      const rowTotal = perWh.reduce((a, b) => a + b, 0);
      lines.push(
        [product.name, product.sku, ...perWh, rowTotal]
          .map((cell) => escapeCsvCell(cell))
          .join(",")
      );
    }
    lines.push("");

    lines.push("SECTION,LOW STOCK ALERTS (<= 20 UNITS)");
    lines.push("Warehouse,Location,Product,SKU,Quantity");
    for (const alert of lowStockAlerts) {
      lines.push(
        [
          alert.warehouseName,
          alert.warehouseLocation,
          alert.productName,
          alert.sku,
          alert.quantity,
        ]
          .map((cell) => escapeCsvCell(cell))
          .join(",")
      );
    }
    lines.push("");

    lines.push("SECTION,TRANSFER LEDGER");
    lines.push(
      "ID,Product,SKU,From Warehouse,To Warehouse,Quantity,Status,Notes,Created At,Completed At"
    );
    for (const t of data.transfers) {
      lines.push(
        [
          t.id,
          t.product.name,
          t.product.sku,
          t.fromWarehouse.name,
          t.toWarehouse.name,
          t.quantity,
          t.status,
          t.notes ?? "",
          t.createdAt,
          t.completedAt ?? "",
        ]
          .map((cell) => escapeCsvCell(cell))
          .join(",")
      );
    }

    downloadRawCsv(
      `stockflow-full-report-${new Date().toISOString().slice(0, 10)}.csv`,
      lines
    );
    showToast("Downloaded Full Operations Excel Report (.csv)", "success");
  };

  const handleDownloadStockMatrix = () => {
    downloadExcelCsv(
      `stock-matrix-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Product Name",
        "SKU",
        ...data.warehouses.map((w) => `${w.name} (${w.location})`),
        "Network Total",
      ],
      data.products.map((product) => {
        const perWh = data.warehouses.map((w) => getStockQty(w, product.id));
        return [
          product.name,
          product.sku,
          ...perWh,
          perWh.reduce((a, b) => a + b, 0),
        ];
      })
    );
    showToast("Downloaded Warehouse Stock Matrix (.csv)", "success");
  };

  const handleDownloadProducts = () => {
    downloadExcelCsv(
      `products-catalog-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Product ID", "Name", "SKU", "Created At"],
      data.products.map((p) => [p.id, p.name, p.sku, p.createdAt])
    );
    showToast("Downloaded Products Catalog (.csv)", "success");
  };

  const handleDownloadTransfers = () => {
    downloadExcelCsv(
      `transfers-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Transfer ID",
        "Product",
        "SKU",
        "From Warehouse",
        "To Warehouse",
        "Quantity",
        "Status",
        "Notes",
        "Created At",
        "Completed At",
      ],
      data.transfers.map((t) => [
        t.id,
        t.product.name,
        t.product.sku,
        t.fromWarehouse.name,
        t.toWarehouse.name,
        t.quantity,
        t.status,
        t.notes ?? "",
        t.createdAt,
        t.completedAt ?? "",
      ])
    );
    showToast("Downloaded Transfers Ledger (.csv)", "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0b5da7]">
            Monitoring, Controlling &amp; Reporting
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Operations Reports &amp; Health
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live database telemetry, stock threshold alerts, inventory matrix,
            and direct Excel exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="secondary"
            loading={refreshing}
            onClick={() => void loadReports(true)}
          >
            Run Health Check
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            Print Report
          </Button>
          <Button variant="accent" onClick={handleDownloadFullReport}>
            Download Full Excel (.csv)
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Database Health
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {data.health.status.toUpperCase()}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {data.health.dbLatencyMs} ms
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Checked {formatDateTime(data.health.timestamp)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Network Inventory
            </p>
            <p className="mt-2 text-2xl font-bold text-[#0b5da7]">
              {totalUnits.toLocaleString()} units
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {data.warehouses.length} warehouses · {data.products.length}{" "}
              SKUs
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Low-Stock Alerts (≤ {LOW_STOCK_THRESHOLD})
            </p>
            <p
              className={`mt-2 text-2xl font-bold ${
                lowStockAlerts.length > 0 ? "text-amber-600" : "text-emerald-700"
              }`}
            >
              {lowStockAlerts.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Warehouse-SKU pairs needing attention
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Completion Rate
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {completionRate}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {completedCount} completed · {activeTransfers.length} active ·{" "}
              {cancelledCount} cancelled
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Direct Excel Downloads (.csv with UTF-8 BOM)</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button variant="primary" onClick={handleDownloadFullReport}>
            Full Operations Report
          </Button>
          <Button variant="secondary" onClick={handleDownloadStockMatrix}>
            Warehouse Stock Matrix
          </Button>
          <Button variant="secondary" onClick={handleDownloadProducts}>
            Products Catalog
          </Button>
          <Button variant="secondary" onClick={handleDownloadTransfers}>
            Transfers Ledger
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Warehouse Stock Distribution</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.warehouses.length === 0 ? (
              <p className="text-sm text-slate-500">No warehouses yet.</p>
            ) : (
              data.warehouses.map((warehouse) => {
                const units = warehouse.stocks.reduce(
                  (sum, s) => sum + s.quantity,
                  0
                );
                const pct =
                  totalUnits > 0 ? Math.round((units / totalUnits) * 100) : 0;
                return (
                  <div key={warehouse.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <Link
                        href={`/warehouses/${warehouse.id}`}
                        className="font-semibold text-slate-800 hover:text-[#0b5da7] hover:underline"
                      >
                        {warehouse.name}{" "}
                        <span className="font-normal text-slate-500">
                          ({warehouse.location})
                        </span>
                      </Link>
                      <span className="font-semibold text-[#0b5da7]">
                        {units.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#0b5da7] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Active Transfer Queue (Controlling)</CardTitle>
            <Link
              href="/transfers"
              className="text-xs font-semibold text-[#0b5da7] hover:underline"
            >
              Manage all →
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {activeTransfers.length === 0 ? (
              <div className="p-5 text-sm text-slate-500">
                No pending or in-transit transfers right now.
              </div>
            ) : (
              activeTransfers.slice(0, 6).map((transfer) => (
                <div
                  key={transfer.id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/transfers/${transfer.id}`}
                      className="text-sm font-semibold text-[#0b5da7] hover:underline"
                    >
                      #{formatShortId(transfer.id)} · {transfer.product.name}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {transfer.fromWarehouse.name} →{" "}
                      {transfer.toWarehouse.name} · {transfer.quantity} units
                    </p>
                  </div>
                  <Badge status={transfer.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Network Stock Matrix (Every Warehouse × Every SKU)
        </h2>
        {data.products.length === 0 || data.warehouses.length === 0 ? (
          <EmptyState
            title="Insufficient data for stock matrix"
            description="Add at least one warehouse and one product to view the inventory matrix."
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Product</TableHeaderCell>
                <TableHeaderCell>SKU</TableHeaderCell>
                {data.warehouses.map((warehouse) => (
                  <TableHeaderCell key={warehouse.id}>
                    <Link
                      href={`/warehouses/${warehouse.id}`}
                      className="hover:text-[#0b5da7] hover:underline"
                    >
                      {warehouse.name}
                    </Link>
                  </TableHeaderCell>
                ))}
                <TableHeaderCell className="text-right">Total</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.products.map((product) => {
                const rowTotal = data.warehouses.reduce(
                  (sum, w) => sum + getStockQty(w, product.id),
                  0
                );
                return (
                  <TableRow key={product.id}>
                    <TableCell className="font-semibold text-slate-900">
                      {product.name}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-500">
                      {product.sku}
                    </TableCell>
                    {data.warehouses.map((warehouse) => {
                      const qty = getStockQty(warehouse, product.id);
                      return (
                        <TableCell key={warehouse.id}>
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-semibold ${
                              qty === 0
                                ? "bg-red-50 text-red-700"
                                : qty <= LOW_STOCK_THRESHOLD
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-slate-100 text-slate-800"
                            }`}
                          >
                            {qty}
                          </span>
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right font-bold text-[#0b5da7]">
                      {rowTotal}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Low-Stock Control Alerts (≤ {LOW_STOCK_THRESHOLD} units)
        </h2>
        {lowStockAlerts.length === 0 ? (
          <EmptyState
            title="All stocked items are healthy"
            description={`No warehouse stock rows are at or below ${LOW_STOCK_THRESHOLD} units.`}
          />
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Warehouse</TableHeaderCell>
                <TableHeaderCell>Product</TableHeaderCell>
                <TableHeaderCell>SKU</TableHeaderCell>
                <TableHeaderCell>Remaining</TableHeaderCell>
                <TableHeaderCell className="text-right">Action</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {lowStockAlerts.map((alert) => (
                <TableRow key={`${alert.warehouseId}-${alert.productId}`}>
                  <TableCell className="font-semibold text-slate-900">
                    {alert.warehouseName}
                  </TableCell>
                  <TableCell>{alert.productName}</TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">
                    {alert.sku}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      {alert.quantity} units
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/transfers/new?to=${encodeURIComponent(alert.warehouseId)}&product=${encodeURIComponent(alert.productId)}`}
                    >
                      <Button size="sm" variant="secondary">
                        Restock →
                      </Button>
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
