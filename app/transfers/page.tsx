"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/Input";
import { Modal } from "@/components/Modal";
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
import { downloadExcelCsv } from "@/lib/export";
import { formatDateTime, formatShortId } from "@/lib/format";
import { TRANSFER_STATUSES } from "@/lib/transfer-rules";
import type { TransferDto, TransferStatusValue, WarehouseDto } from "@/types";

interface PendingConfirmation {
  transfer: TransferDto;
  targetStatus: "COMPLETED" | "CANCELLED";
}

type SortKey = "newest" | "oldest" | "qty_desc" | "qty_asc" | "status";

function isTransferStatus(value: string): value is TransferStatusValue {
  return (TRANSFER_STATUSES as readonly string[]).includes(value);
}

function TransfersContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const rawStatus = searchParams.get("status") ?? "";
  const statusFilter: TransferStatusValue | "" = isTransferStatus(rawStatus)
    ? rawStatus
    : "";
  const warehouseFilter = searchParams.get("warehouseId") ?? "";

  const [transfers, setTransfers] = useState<TransferDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [inFlightTransferId, setInFlightTransferId] = useState<string | null>(
    null
  );
  const [confirmAction, setConfirmAction] =
    useState<PendingConfirmation | null>(null);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const [transferList, warehouseList] = await Promise.all([
          apiClient.listTransfers({
            status: statusFilter,
            warehouseId: warehouseFilter || undefined,
          }),
          apiClient.listWarehouses(),
        ]);
        setTransfers(transferList);
        setWarehouses(warehouseList);
      } catch (err) {
        const message = getErrorMessage(err);
        setError(message);
        showToast(message, "error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [statusFilter, warehouseFilter, showToast]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, warehouseFilter, search, sortBy, pageSize]);

  const updateFilter = (key: "status" | "warehouseId", value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const executeStatusChange = async (
    transferId: string,
    targetStatus: TransferStatusValue
  ) => {
    setInFlightTransferId(transferId);
    try {
      await apiClient.updateTransferStatus(transferId, targetStatus);
      const label =
        targetStatus === "IN_TRANSIT"
          ? "marked in transit"
          : targetStatus === "COMPLETED"
            ? "completed"
            : "cancelled";
      showToast(`Transfer ${formatShortId(transferId)} ${label}`, "success");
      setConfirmAction(null);
      await loadData(true);
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setInFlightTransferId(null);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      showToast(`Copied transfer ID ${formatShortId(id)}`, "info");
    } catch {
      showToast("Unable to copy transfer ID", "error");
    }
  };

  const filteredTransfers = transfers.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.id.toLowerCase().includes(q) ||
      t.product.name.toLowerCase().includes(q) ||
      t.product.sku.toLowerCase().includes(q) ||
      t.fromWarehouse.name.toLowerCase().includes(q) ||
      t.toWarehouse.name.toLowerCase().includes(q) ||
      (t.notes?.toLowerCase().includes(q) ?? false)
    );
  });

  const sortedTransfers = [...filteredTransfers].sort((a, b) => {
    switch (sortBy) {
      case "oldest":
        return (
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      case "qty_desc":
        return b.quantity - a.quantity;
      case "qty_asc":
        return a.quantity - b.quantity;
      case "status":
        return a.status.localeCompare(b.status);
      case "newest":
      default:
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }
  });

  const totalPages = Math.max(1, Math.ceil(sortedTransfers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedTransfers = sortedTransfers.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const handleExportCsv = () => {
    if (sortedTransfers.length === 0) {
      showToast("No transfers to export", "info");
      return;
    }
    downloadExcelCsv(
      `stock-transfers-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "ID",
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
      sortedTransfers.map((t) => [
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
    showToast(`Exported ${sortedTransfers.length} transfers for Excel`, "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0b5da7]">
            Transfer Ledger
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Transfers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track, filter, sort, and advance inter-warehouse stock movements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={refreshing}
            onClick={() => void loadData(true)}
          >
            Refresh
          </Button>
          <Button
            variant="secondary"
            onClick={handleExportCsv}
            disabled={sortedTransfers.length === 0}
          >
            Download Excel (.csv)
          </Button>
          <Link href="/transfers/new">
            <Button variant="accent">+ New Transfer</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <Input
          label="Search"
          placeholder="ID, product, SKU, warehouse..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Filter by Status"
          placeholder="All statuses"
          value={statusFilter}
          onChange={(e) => updateFilter("status", e.target.value)}
          options={[
            { value: "PENDING", label: "Pending" },
            { value: "IN_TRANSIT", label: "In Transit" },
            { value: "COMPLETED", label: "Completed" },
            { value: "CANCELLED", label: "Cancelled" },
          ]}
        />
        <Select
          label="Filter by Warehouse"
          placeholder="All warehouses"
          value={warehouseFilter}
          onChange={(e) => updateFilter("warehouseId", e.target.value)}
          options={warehouses.map((w) => ({
            value: w.id,
            label: w.name,
          }))}
        />
        <Select
          label="Sort Order"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
            { value: "qty_desc", label: "Quantity (high to low)" },
            { value: "qty_asc", label: "Quantity (low to high)" },
            { value: "status", label: "Status (A–Z)" },
          ]}
        />
        {(statusFilter || warehouseFilter || search) && (
          <div className="flex items-end sm:col-span-2 lg:col-span-4">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSearch("");
                router.replace(pathname);
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <Spinner label="Loading transfers..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData(false)} />
      ) : sortedTransfers.length === 0 ? (
        <EmptyState
          title="No transfers found"
          description={
            statusFilter || warehouseFilter || search
              ? "Try clearing your filters or search query to view more transfers."
              : "Create your first stock transfer to get started."
          }
          action={
            <Link href="/transfers/new">
              <Button size="sm">Create Transfer</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>ID</TableHeaderCell>
                <TableHeaderCell>Product</TableHeaderCell>
                <TableHeaderCell>From</TableHeaderCell>
                <TableHeaderCell>To</TableHeaderCell>
                <TableHeaderCell>Quantity</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Created</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedTransfers.map((transfer) => {
                const isBusy = inFlightTransferId === transfer.id;
                return (
                  <TableRow key={transfer.id}>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/transfers/${transfer.id}`}
                          className="font-mono text-xs font-semibold text-[#0b5da7] hover:underline"
                          title="Open printable delivery note"
                        >
                          {formatShortId(transfer.id)}
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleCopyId(transfer.id)}
                          title={`Copy full ID: ${transfer.id}`}
                          aria-label={`Copy transfer ID ${formatShortId(transfer.id)}`}
                          className="cursor-pointer rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-200"
                        >
                          Copy
                        </button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-900">
                        {transfer.product.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {transfer.product.sku}
                      </div>
                      {transfer.notes && (
                        <div className="mt-0.5 text-xs italic text-slate-500">
                          {transfer.notes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/warehouses/${transfer.fromWarehouseId}`}
                        className="font-medium text-slate-800 hover:text-[#0b5da7] hover:underline"
                      >
                        {transfer.fromWarehouse.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/warehouses/${transfer.toWarehouseId}`}
                        className="font-medium text-slate-800 hover:text-[#0b5da7] hover:underline"
                      >
                        {transfer.toWarehouse.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-bold text-slate-900">
                      {transfer.quantity}
                    </TableCell>
                    <TableCell>
                      <Badge status={transfer.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-slate-500">
                      <div>{formatDateTime(transfer.createdAt)}</div>
                      {transfer.completedAt && (
                        <div className="text-[11px] text-emerald-700">
                          Done {formatDateTime(transfer.completedAt)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Link href={`/transfers/${transfer.id}`}>
                          <Button size="sm" variant="ghost">
                            Challan
                          </Button>
                        </Link>
                        {transfer.status === "PENDING" && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={isBusy}
                              disabled={inFlightTransferId !== null}
                              onClick={() =>
                                void executeStatusChange(
                                  transfer.id,
                                  "IN_TRANSIT"
                                )
                              }
                            >
                              Start transit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={inFlightTransferId !== null}
                              onClick={() =>
                                setConfirmAction({
                                  transfer,
                                  targetStatus: "CANCELLED",
                                })
                              }
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                        {transfer.status === "IN_TRANSIT" && (
                          <>
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={inFlightTransferId !== null}
                              onClick={() =>
                                setConfirmAction({
                                  transfer,
                                  targetStatus: "COMPLETED",
                                })
                              }
                            >
                              Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={inFlightTransferId !== null}
                              onClick={() =>
                                setConfirmAction({
                                  transfer,
                                  targetStatus: "CANCELLED",
                                })
                              }
                            >
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <div className="flex flex-col items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row">
            <div>
              Showing{" "}
              <span className="font-semibold text-slate-900">
                {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, sortedTransfers.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-slate-900">
                {sortedTransfers.length}
              </span>{" "}
              transfers
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5">
                <span>Rows:</span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </Button>
                <span className="px-1 font-medium text-slate-700">
                  {safePage} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={confirmAction !== null}
        onClose={() => !inFlightTransferId && setConfirmAction(null)}
        title={
          confirmAction?.targetStatus === "COMPLETED"
            ? "Complete Transfer"
            : "Cancel Transfer"
        }
      >
        {confirmAction && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {confirmAction.targetStatus === "COMPLETED"
                ? `Complete transfer ${formatShortId(confirmAction.transfer.id)}? This will move ${confirmAction.transfer.quantity} units of ${confirmAction.transfer.product.name} from ${confirmAction.transfer.fromWarehouse.name} to ${confirmAction.transfer.toWarehouse.name}.`
                : `Cancel transfer ${formatShortId(confirmAction.transfer.id)} for ${confirmAction.transfer.quantity} units of ${confirmAction.transfer.product.name}? No stock will be moved.`}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={inFlightTransferId !== null}
                onClick={() => setConfirmAction(null)}
              >
                Keep as is
              </Button>
              <Button
                variant={
                  confirmAction.targetStatus === "COMPLETED"
                    ? "primary"
                    : "danger"
                }
                loading={inFlightTransferId === confirmAction.transfer.id}
                disabled={inFlightTransferId !== null}
                onClick={() =>
                  void executeStatusChange(
                    confirmAction.transfer.id,
                    confirmAction.targetStatus
                  )
                }
              >
                {confirmAction.targetStatus === "COMPLETED"
                  ? "Confirm Complete"
                  : "Confirm Cancel"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function TransfersPage() {
  return (
    <Suspense fallback={<Spinner label="Loading transfers..." />}>
      <TransfersContent />
    </Suspense>
  );
}
