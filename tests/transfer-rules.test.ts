import { describe, expect, it } from "vitest";
import {
  TRANSFER_STATUSES,
  canTransitionTransfer,
  type TransferStatusValue,
} from "@/lib/transfer-rules";

const ALLOWED_PAIRS: ReadonlySet<string> = new Set([
  "PENDING->IN_TRANSIT",
  "PENDING->CANCELLED",
  "IN_TRANSIT->COMPLETED",
  "IN_TRANSIT->CANCELLED",
]);

describe("canTransitionTransfer", () => {
  it("allows only the 4 valid status transitions and rejects all 12 others", () => {
    const cases: Array<{
      from: TransferStatusValue;
      to: TransferStatusValue;
      expected: boolean;
    }> = [];

    for (const from of TRANSFER_STATUSES) {
      for (const to of TRANSFER_STATUSES) {
        cases.push({
          from,
          to,
          expected: ALLOWED_PAIRS.has(`${from}->${to}`),
        });
      }
    }

    expect(cases).toHaveLength(16);
    for (const { from, to, expected } of cases) {
      expect(canTransitionTransfer(from, to)).toBe(expected);
    }
  });
});
