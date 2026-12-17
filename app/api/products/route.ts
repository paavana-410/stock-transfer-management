import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { createProductSchema } from "@/lib/validators";
import { createProduct, listProducts } from "@/services/product.service";

export async function GET() {
  try {
    const products = await listProducts();
    return NextResponse.json({ data: products });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = createProductSchema.parse(body);
    const product = await createProduct(input);
    return NextResponse.json({ data: product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
