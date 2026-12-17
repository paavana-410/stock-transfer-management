import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { idSchema, upsertStockSchema } from "@/lib/validators";
import { upsertStock } from "@/services/stock.service";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const warehouseId = idSchema.parse(rawId);
    const body = await request.json();
    const input = upsertStockSchema.parse(body);
    const stock = await upsertStock(warehouseId, input);
    return NextResponse.json({ data: stock });
  } catch (error) {
    return handleApiError(error);
  }
}
