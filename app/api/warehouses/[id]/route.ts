import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { idSchema } from "@/lib/validators";
import { getWarehouseById } from "@/services/warehouse.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = idSchema.parse(rawId);
    const warehouse = await getWarehouseById(id);
    return NextResponse.json({ data: warehouse });
  } catch (error) {
    return handleApiError(error);
  }
}
