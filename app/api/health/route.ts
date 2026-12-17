import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - start;

    const [warehouses, products, transfers, pendingTransfers, inTransitTransfers] =
      await Promise.all([
        prisma.warehouse.count(),
        prisma.product.count(),
        prisma.transfer.count(),
        prisma.transfer.count({ where: { status: "PENDING" } }),
        prisma.transfer.count({ where: { status: "IN_TRANSIT" } }),
      ]);

    return NextResponse.json({
      data: {
        status: "healthy",
        dbLatencyMs,
        timestamp: new Date().toISOString(),
        counts: {
          warehouses,
          products,
          transfers,
          pendingTransfers,
          inTransitTransfers,
        },
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "DB_UNHEALTHY",
          message: "Database health check failed",
        },
      },
      { status: 503 }
    );
  }
}
