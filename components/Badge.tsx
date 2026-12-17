import type { TransferStatusValue } from "@/types";

const statusStyles: Record<TransferStatusValue, string> = {
  PENDING: "bg-slate-100 text-slate-700 ring-slate-300/80",
  IN_TRANSIT: "bg-blue-50 text-[#0b5da7] ring-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CANCELLED: "bg-red-50 text-red-700 ring-red-200",
};

const dotStyles: Record<TransferStatusValue, string> = {
  PENDING: "bg-slate-500",
  IN_TRANSIT: "bg-[#0b5da7]",
  COMPLETED: "bg-emerald-600",
  CANCELLED: "bg-red-600",
};

const statusLabels: Record<TransferStatusValue, string> = {
  PENDING: "Pending",
  IN_TRANSIT: "In Transit",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export function Badge({ status }: { status: TransferStatusValue }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${statusStyles[status]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${dotStyles[status]}`}
      />
      {statusLabels[status]}
    </span>
  );
}
