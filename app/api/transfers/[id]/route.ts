import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { idSchema } from "@/lib/validators";
import { getTransferById } from "@/services/transfer.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const id = idSchema.parse(rawId);
    const transfer = await getTransferById(id);
    return NextResponse.json({ data: transfer });
  } catch (error) {
    return handleApiError(error);
  }
}
