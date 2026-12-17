"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/Input";
import { Modal } from "@/components/Modal";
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
import { formatDateTime } from "@/lib/format";
import type { WarehouseDto } from "@/types";

export default function WarehousesPage() {
  const { showToast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [formErrors, setFormErrors] = useState<{
    name?: string;
    location?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.listWarehouses();
      setWarehouses(list);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadWarehouses();
  }, [loadWarehouses]);

  const openModal = () => {
    setName("");
    setLocation("");
    setFormErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: { name?: string; location?: string } = {};
    const trimmedName = name.trim();
    const trimmedLocation = location.trim();

    if (!trimmedName) {
      errors.name = "Warehouse name is required";
    }
    if (!trimmedLocation) {
      errors.location = "Location is required";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    setFormErrors({});
    try {
      await apiClient.createWarehouse({
        name: trimmedName,
        location: trimmedLocation,
      });
      showToast(`Warehouse "${trimmedName}" created`, "success");
      setModalOpen(false);
      await loadWarehouses();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = warehouses.filter((w) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      w.name.toLowerCase().includes(q) || w.location.toLowerCase().includes(q)
    );
  });

  const handleDownloadExcel = () => {
    if (filtered.length === 0) {
      showToast("No warehouses to export", "info");
      return;
    }
    downloadExcelCsv(
      `warehouses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Warehouse ID", "Name", "Location", "Created At"],
      filtered.map((w) => [w.id, w.name, w.location, w.createdAt])
    );
    showToast(`Downloaded ${filtered.length} warehouses for Excel`, "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0b5da7]">
            Facility Network
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Warehouses
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage storage hubs and inspect stock balances per location.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleDownloadExcel}
            disabled={filtered.length === 0}
          >
            Download Excel (.csv)
          </Button>
          <Button onClick={openModal}>+ New Warehouse</Button>
        </div>
      </div>

      {!loading && !error && warehouses.length > 0 && (
        <div className="max-w-sm">
          <Input
            label="Search Warehouses"
            placeholder="Filter by name or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {loading ? (
        <Spinner label="Loading warehouses..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadWarehouses()} />
      ) : warehouses.length === 0 ? (
        <EmptyState
          title="No warehouses yet"
          description="Create your first warehouse to start tracking stock."
          action={
            <Button size="sm" onClick={openModal}>
              Create Warehouse
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching warehouses"
          description="Adjust your search query to see all warehouses."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setSearch("")}
            >
              Clear search
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Warehouse Name</TableHeaderCell>
              <TableHeaderCell>Location</TableHeaderCell>
              <TableHeaderCell>Created</TableHeaderCell>
              <TableHeaderCell className="text-right">Actions</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((warehouse) => (
              <TableRow key={warehouse.id}>
                <TableCell className="font-semibold text-slate-900">
                  <Link
                    href={`/warehouses/${warehouse.id}`}
                    className="text-[#0b5da7] hover:underline"
                  >
                    {warehouse.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {warehouse.location}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-slate-500">
                  {formatDateTime(warehouse.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Link
                      href={`/transfers/new?from=${encodeURIComponent(warehouse.id)}`}
                    >
                      <Button size="sm" variant="secondary">
                        Transfer out
                      </Button>
                    </Link>
                    <Link href={`/warehouses/${warehouse.id}`}>
                      <Button size="sm" variant="primary">
                        Manage stock
                      </Button>
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title="Create Warehouse"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="Name"
            placeholder="e.g. West Coast Hub"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={formErrors.name}
            disabled={submitting}
            autoFocus
          />
          <Input
            label="Location"
            placeholder="e.g. Oakland, CA"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            error={formErrors.location}
            disabled={submitting}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
