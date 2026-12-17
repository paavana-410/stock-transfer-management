import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { createWarehouseSchema } from "@/lib/validators";
import { createWarehouse, listWarehouses } from "@/services/warehouse.service";

export async function GET() {
  try {
    const warehouses = await listWarehouses();
    return NextResponse.json({ data: warehouses });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = createWarehouseSchema.parse(body);
    const warehouse = await createWarehouse(input);
    return NextResponse.json({ data: warehouse }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
