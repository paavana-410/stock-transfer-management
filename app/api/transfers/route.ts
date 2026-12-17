import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import {
  createTransferSchema,
  listTransfersQuerySchema,
} from "@/lib/validators";
import { createTransfer, listTransfers } from "@/services/transfer.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = listTransfersQuerySchema.parse({
      status: searchParams.get("status") || undefined,
      warehouseId: searchParams.get("warehouseId") || undefined,
    });
    const transfers = await listTransfers(query);
    return NextResponse.json({ data: transfers });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = createTransferSchema.parse(body);
    const transfer = await createTransfer(input);
    return NextResponse.json({ data: transfer }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
