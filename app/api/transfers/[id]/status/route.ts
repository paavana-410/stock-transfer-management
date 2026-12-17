import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { idSchema, updateTransferStatusSchema } from "@/lib/validators";
import { updateTransferStatus } from "@/services/transfer.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = idSchema.parse(rawId);
    const body = await request.json();
    const input = updateTransferStatusSchema.parse(body);
    const transfer = await updateTransferStatus(id, input.status);
    return NextResponse.json({ data: transfer });
  } catch (error) {
    return handleApiError(error);
  }
}
