import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/Card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/Table";

const apiEndpoints = [
  {
    method: "GET",
    path: "/api/health",
    description: "Database connectivity check, latency (ms), and record counts",
  },
  {
    method: "GET / POST",
    path: "/api/warehouses",
    description: "List all warehouses or create a new warehouse (name, location)",
  },
  {
    method: "GET",
    path: "/api/warehouses/[id]",
    description: "Fetch warehouse details along with stocked products",
  },
  {
    method: "PUT",
    path: "/api/warehouses/[id]/stock",
    description: "Upsert exact stock quantity (>= 0) for a warehouse-product pair",
  },
  {
    method: "GET / POST",
    path: "/api/products",
    description: "List all products or register a new product (name, unique sku)",
  },
  {
    method: "GET / POST",
    path: "/api/transfers",
    description:
      "List transfers newest-first (?status=, ?warehouseId=) or create a PENDING transfer",
  },
  {
    method: "GET",
    path: "/api/transfers/[id]",
    description: "Fetch full details for a single transfer delivery note",
  },
  {
    method: "PATCH",
    path: "/api/transfers/[id]/status",
    description:
      "Transition transfer status; atomically moves stock only on COMPLETED",
  },
];

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#0b5da7]">
          System Documentation
        </p>
        <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
          Operations Guide &amp; API Reference
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Business rules, transfer state transitions, and REST endpoints for
          StockFlow Pro.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Transfer Lifecycle &amp; Rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700">
            <p>
              <strong>Creation:</strong> Validates source ≠ destination, integer
              quantity &gt; 0, and available source stock ≥ quantity (otherwise{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                422
              </code>
              ). Stock is <strong>not</strong> deducted at creation.
            </p>
            <p>
              <strong>Allowed Transitions:</strong>
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
              <li>
                <code className="font-mono">PENDING → IN_TRANSIT</code> (Start
                transit)
              </li>
              <li>
                <code className="font-mono">PENDING → CANCELLED</code> (Cancel)
              </li>
              <li>
                <code className="font-mono">IN_TRANSIT → COMPLETED</code>{" "}
                (Complete &amp; move stock)
              </li>
              <li>
                <code className="font-mono">IN_TRANSIT → CANCELLED</code>{" "}
                (Cancel)
              </li>
            </ul>
            <p>
              Any other transition returns{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">
                409 Conflict
              </code>
              .
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Atomic Stock Movement &amp; Exports</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-slate-700">
            <p>
              <strong>Completion Transaction:</strong> Completing a transfer
              runs inside a single Prisma database transaction that:
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-xs sm:text-sm">
              <li>
                Conditionally marks the transfer{" "}
                <code className="font-mono">COMPLETED</code> (race-safe; repeat
                calls return <code className="font-mono">409</code>).
              </li>
              <li>
                Decrements source stock only if{" "}
                <code className="font-mono">quantity &gt;= transfer.quantity</code>{" "}
                (rolls back with <code className="font-mono">422</code> if
                insufficient).
              </li>
              <li>Upserts destination stock, incrementing quantity.</li>
            </ol>
            <p>
              <strong>Excel &amp; Print Exports:</strong> Download Excel-ready{" "}
              <code className="font-mono">.csv</code> files from{" "}
              <Link href="/reports" className="text-[#0b5da7] hover:underline">
                Reports
              </Link>
              , Warehouses, Products, and Transfers, or open any transfer ID to
              print a Delivery Note.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          REST API Reference
        </h2>
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Method</TableHeaderCell>
              <TableHeaderCell>Endpoint</TableHeaderCell>
              <TableHeaderCell>Description</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {apiEndpoints.map((ep) => (
              <TableRow key={ep.path}>
                <TableCell className="whitespace-nowrap font-mono text-xs font-bold text-[#0b5da7]">
                  {ep.method}
                </TableCell>
                <TableCell className="whitespace-nowrap font-mono text-xs text-slate-900">
                  {ep.path}
                </TableCell>
                <TableCell className="text-sm text-slate-700">
                  {ep.description}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
