"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Input } from "@/components/Input";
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
import type { ProductDto } from "@/types";

export default function ProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [formErrors, setFormErrors] = useState<{
    name?: string;
    sku?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.listProducts();
      setProducts(list);
    } catch (err) {
      const message = getErrorMessage(err);
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: { name?: string; sku?: string } = {};
    const trimmedName = name.trim();
    const trimmedSku = sku.trim();

    if (!trimmedName) {
      errors.name = "Product name is required";
    }
    if (!trimmedSku) {
      errors.sku = "SKU is required";
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSubmitting(true);
    setFormErrors({});
    try {
      await apiClient.createProduct({ name: trimmedName, sku: trimmedSku });
      showToast(`Product "${trimmedName}" created`, "success");
      setName("");
      setSku("");
      await loadProducts();
    } catch (err) {
      showToast(getErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySku = async (skuValue: string) => {
    try {
      await navigator.clipboard.writeText(skuValue);
      showToast(`Copied ${skuValue}`, "info");
    } catch {
      showToast("Unable to copy SKU to clipboard", "error");
    }
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const handleDownloadExcel = () => {
    if (filtered.length === 0) {
      showToast("No products to export", "info");
      return;
    }
    downloadExcelCsv(
      `products-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Product ID", "Product Name", "SKU", "Created At"],
      filtered.map((p) => [p.id, p.name, p.sku, p.createdAt])
    );
    showToast(`Downloaded ${filtered.length} products for Excel`, "success");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0b5da7]">
            Catalog Registry
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Register SKUs and manage products available for warehouse transfers.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleDownloadExcel}
          disabled={filtered.length === 0}
        >
          Download Excel (.csv)
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add Product</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end"
          >
            <Input
              label="Product Name"
              placeholder="e.g. Pallet Jack"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={formErrors.name}
              disabled={submitting}
            />
            <Input
              label="SKU"
              placeholder="e.g. SKU-JACK-005"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              error={formErrors.sku}
              disabled={submitting}
            />
            <div>
              <Button
                type="submit"
                loading={submitting}
                className="w-full sm:w-auto"
              >
                Create Product
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {!loading && !error && products.length > 0 && (
        <div className="max-w-sm">
          <Input
            label="Search Products"
            placeholder="Filter by product name or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {loading ? (
        <Spinner label="Loading products..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadProducts()} />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Add a product using the form above."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching products"
          description="Try a different name or SKU."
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
              <TableHeaderCell>Product Name</TableHeaderCell>
              <TableHeaderCell>SKU</TableHeaderCell>
              <TableHeaderCell>Created</TableHeaderCell>
              <TableHeaderCell className="text-right">Actions</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.map((product) => (
              <TableRow key={product.id}>
                <TableCell className="font-semibold text-slate-900">
                  {product.name}
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    onClick={() => void handleCopySku(product.sku)}
                    title="Copy SKU"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 hover:bg-slate-200"
                  >
                    <span>{product.sku}</span>
                    <span className="text-[10px] text-slate-400">Copy</span>
                  </button>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs text-slate-500">
                  {formatDateTime(product.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    href={`/transfers/new?product=${encodeURIComponent(product.id)}`}
                  >
                    <Button size="sm" variant="secondary">
                      Transfer SKU
                    </Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
