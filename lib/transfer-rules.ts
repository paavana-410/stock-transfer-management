export const TRANSFER_STATUSES = [
  "PENDING",
  "IN_TRANSIT",
  "COMPLETED",
  "CANCELLED",
] as const;

export type TransferStatusValue = (typeof TRANSFER_STATUSES)[number];

/**
 * Pure transition rule check for stock transfers.
 * Allowed transitions:
 * - PENDING -> IN_TRANSIT | CANCELLED
 * - IN_TRANSIT -> COMPLETED | CANCELLED
 */
export function canTransitionTransfer(
  from: TransferStatusValue,
  to: TransferStatusValue
): boolean {
  const allowedTransitions: Record<
    TransferStatusValue,
    readonly TransferStatusValue[]
  > = {
    PENDING: ["IN_TRANSIT", "CANCELLED"],
    IN_TRANSIT: ["COMPLETED", "CANCELLED"],
    COMPLETED: [],
    CANCELLED: [],
  };

  return allowedTransitions[from].includes(to);
}
