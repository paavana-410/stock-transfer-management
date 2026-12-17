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
import { formatDateTime, formatShortId } from "@/lib/format";
import { TRANSFER_STATUSES } from "@/lib/transfer-rules";
import type { TransferDto, TransferStatusValue, WarehouseDto } from "@/types";

interface PendingConfirmation {
  transfer: TransferDto;
  targetStatus: "COMPLETED" | "CANCELLED";
}

function isTransferStatus(value: string): value is TransferStatusValue {
  return (TRANSFER_STATUSES as readonly string[]).includes(value);
}

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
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

  const visibleTransfers = transfers.filter((t) => {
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

  const handleExportCsv = () => {
    if (visibleTransfers.length === 0) {
      showToast("No transfers to export", "info");
      return;
    }
    const header = [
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
    ];
    const rows = visibleTransfers.map((t) => [
      t.id,
      t.product.name,
      t.product.sku,
      t.fromWarehouse.name,
      t.toWarehouse.name,
      String(t.quantity),
      t.status,
      t.notes ?? "",
      t.createdAt,
      t.completedAt ?? "",
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map(escapeCsvField).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stock-transfers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported ${visibleTransfers.length} transfers`, "success");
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
            Track, filter, and advance inter-warehouse stock movements.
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
            disabled={visibleTransfers.length === 0}
          >
            Export CSV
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
        {(statusFilter || warehouseFilter || search) && (
          <div className="flex items-end">
            <Button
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
      ) : visibleTransfers.length === 0 ? (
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
            {visibleTransfers.map((transfer) => {
              const isBusy = inFlightTransferId === transfer.id;
              return (
                <TableRow key={transfer.id}>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => void handleCopyId(transfer.id)}
                      title={`Click to copy full ID: ${transfer.id}`}
                      className="cursor-pointer rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 hover:bg-slate-200"
                    >
                      {formatShortId(transfer.id)}
                    </button>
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
