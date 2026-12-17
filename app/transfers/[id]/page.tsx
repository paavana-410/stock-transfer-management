"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import { ErrorState } from "@/components/ErrorState";
import { Modal } from "@/components/Modal";
import { Spinner } from "@/components/Spinner";
import { useToast } from "@/components/Toast";
import { apiClient, getErrorMessage } from "@/lib/api-client";
import { notifyStockDataUpdated } from "@/lib/events";
import { downloadExcelCsv } from "@/lib/export";
import { formatDateTime, formatShortId } from "@/lib/format";
import type { TransferDto, TransferStatusValue } from "@/types";

export default function TransferDetailPage() {
  const params = useParams<{ id: string }>();
  const transferId = params.id;
  const { showToast } = useToast();

  const [transfer, setTransfer] = useState<TransferDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<
    "COMPLETED" | "CANCELLED" | null
  >(null);

  const loadTransfer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getTransfer(transferId);
      setTransfer(data);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [transferId, showToast]);

  useEffect(() => {
    void loadTransfer();
  }, [loadTransfer]);

  const executeStatus = async (targetStatus: TransferStatusValue) => {
    if (!transfer) return;
    setInFlight(true);
    try {
      const updated = await apiClient.updateTransferStatus(
        transfer.id,
        targetStatus
      );
      setTransfer(updated);
      setConfirmTarget(null);
      notifyStockDataUpdated();
      showToast(`Transfer ${formatShortId(transfer.id)} updated to ${targetStatus}`, "success");
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setInFlight(false);
    }
  };

  const handleDownloadRecord = () => {
    if (!transfer) return;
    downloadExcelCsv(
      `transfer-${formatShortId(transfer.id)}.csv`,
      [
        "Transfer ID",
        "Status",
        "Product",
        "SKU",
        "Quantity",
        "From Warehouse",
        "From Location",
        "To Warehouse",
        "To Location",
        "Notes",
        "Created At",
        "Updated At",
        "Completed At",
      ],
      [
        [
          transfer.id,
          transfer.status,
          transfer.product.name,
          transfer.product.sku,
          transfer.quantity,
          transfer.fromWarehouse.name,
          transfer.fromWarehouse.location ?? "",
          transfer.toWarehouse.name,
          transfer.toWarehouse.location ?? "",
          transfer.notes ?? "",
          transfer.createdAt,
          transfer.updatedAt,
          transfer.completedAt ?? "",
        ],
      ]
    );
    showToast("Transfer record downloaded for Excel", "success");
  };

  if (loading) {
    return <Spinner label="Loading transfer challan..." />;
  }

  if (error || !transfer) {
    return (
      <ErrorState
        message={error ?? "Transfer not found"}
        onRetry={() => void loadTransfer()}
      />
    );
  }

  const isCancelled = transfer.status === "CANCELLED";
  const step1Done = true;
  const step2Done =
    transfer.status === "IN_TRANSIT" || transfer.status === "COMPLETED";
  const step3Done = transfer.status === "COMPLETED";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/transfers"
          className="inline-flex items-center text-sm font-semibold text-[#0b5da7] hover:underline"
        >
          ← Back to Transfers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={handleDownloadRecord}>
            Export Excel
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            Print / Save PDF
          </Button>
          {transfer.status === "PENDING" && (
            <>
              <Button
                variant="primary"
                loading={inFlight}
                onClick={() => void executeStatus("IN_TRANSIT")}
              >
                Start Transit
              </Button>
              <Button
                variant="danger"
                disabled={inFlight}
                onClick={() => setConfirmTarget("CANCELLED")}
              >
                Cancel
              </Button>
            </>
          )}
          {transfer.status === "IN_TRANSIT" && (
            <>
              <Button
                variant="primary"
                disabled={inFlight}
                onClick={() => setConfirmTarget("COMPLETED")}
              >
                Complete
              </Button>
              <Button
                variant="danger"
                disabled={inFlight}
                onClick={() => setConfirmTarget("CANCELLED")}
              >
                Cancel
              </Button>
            </>
          )}
        </div>
      </div>

      <Card className="overflow-hidden print:border-slate-300 print:shadow-none">
        <CardHeader className="flex flex-col gap-3 bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Transfer Record
            </p>
            <CardTitle className="mt-0.5 text-xl">
              Transfer #{formatShortId(transfer.id)}
            </CardTitle>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              ID: {transfer.id}
            </p>
          </div>
          <Badge status={transfer.status} />
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Lifecycle Progress
            </p>
            {isCancelled ? (
              <div className="flex items-center gap-2 text-sm font-medium text-red-700">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                <span>
                  Transfer was cancelled on {formatDateTime(transfer.updatedAt)}.
                  No warehouse stock was modified.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div
                  className={`rounded-md border px-3 py-2.5 ${
                    step1Done
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-500">
                    1. Created (Pending)
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatDateTime(transfer.createdAt)}
                  </p>
                </div>
                <div
                  className={`rounded-md border px-3 py-2.5 ${
                    step2Done
                      ? "border-blue-200 bg-blue-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-500">
                    2. In Transit
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {step2Done
                      ? transfer.status === "IN_TRANSIT"
                        ? `Dispatched (${formatDateTime(transfer.updatedAt)})`
                        : "Dispatched"
                      : "Awaiting dispatch"}
                  </p>
                </div>
                <div
                  className={`rounded-md border px-3 py-2.5 ${
                    step3Done
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-500">
                    3. Completed &amp; Stock Moved
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {transfer.completedAt
                      ? formatDateTime(transfer.completedAt)
                      : "Pending completion"}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Source Warehouse
              </p>
              <Link
                href={`/warehouses/${transfer.fromWarehouseId}`}
                className="mt-1 block text-base font-bold text-[#0b5da7] hover:underline"
              >
                {transfer.fromWarehouse.name}
              </Link>
              {transfer.fromWarehouse.location && (
                <p className="text-xs text-slate-500">
                  {transfer.fromWarehouse.location}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Destination Warehouse
              </p>
              <Link
                href={`/warehouses/${transfer.toWarehouseId}`}
                className="mt-1 block text-base font-bold text-[#0b5da7] hover:underline"
              >
                {transfer.toWarehouse.name}
              </Link>
              {transfer.toWarehouse.location && (
                <p className="text-xs text-slate-500">
                  {transfer.toWarehouse.location}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Product
                </p>
                <p className="mt-1 text-base font-bold text-slate-900">
                  {transfer.product.name}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  SKU
                </p>
                <p className="mt-1 font-mono text-sm font-medium text-slate-700">
                  {transfer.product.sku}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Quantity
                </p>
                <p className="mt-1 text-xl font-bold text-[#0b5da7]">
                  {transfer.quantity} units
                </p>
              </div>
            </div>
            {transfer.notes && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Notes
                </p>
                <p className="mt-1 text-sm text-slate-700">{transfer.notes}</p>
              </div>
            )}
          </div>

          <div className="hidden grid-cols-2 gap-8 border-t border-slate-200 pt-8 text-xs text-slate-500 print:grid">
            <div>
              <div className="mb-8 border-b border-slate-400" />
              <p>Dispatched By ({transfer.fromWarehouse.name})</p>
            </div>
            <div>
              <div className="mb-8 border-b border-slate-400" />
              <p>Received By ({transfer.toWarehouse.name})</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={confirmTarget !== null}
        onClose={() => !inFlight && setConfirmTarget(null)}
        title={
          confirmTarget === "COMPLETED"
            ? "Complete Transfer"
            : "Cancel Transfer"
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {confirmTarget === "COMPLETED"
              ? `Complete transfer ${formatShortId(transfer.id)}? This will move ${transfer.quantity} units of ${transfer.product.name} from ${transfer.fromWarehouse.name} to ${transfer.toWarehouse.name}.`
              : `Cancel transfer ${formatShortId(transfer.id)}? No warehouse stock will be moved.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={inFlight}
              onClick={() => setConfirmTarget(null)}
            >
              Close
            </Button>
            <Button
              variant={confirmTarget === "COMPLETED" ? "primary" : "danger"}
              loading={inFlight}
              onClick={() => confirmTarget && void executeStatus(confirmTarget)}
            >
              {confirmTarget === "COMPLETED"
                ? "Confirm Complete"
                : "Confirm Cancel"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
