import { describe, expect, it } from "vitest";
import { buildCsvContent, escapeCsvCell } from "@/lib/export";

describe("excel csv export helpers", () => {
  it("escapes commas, quotes, and newlines", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
    expect(escapeCsvCell('a, "b"')).toBe('"a, ""b"""');
    expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("prefixes UTF-8 BOM and joins lines with CRLF", () => {
    const csv = buildCsvContent(["Name", "Qty"], [["Scanner, Pro", 10]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe('\uFEFFName,Qty\r\n"Scanner, Pro",10');
  });
});
