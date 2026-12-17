import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const warehouseInputs = [
    { name: "North Hub", location: "Seattle, WA" },
    { name: "Central Hub", location: "Dallas, TX" },
    { name: "East Hub", location: "Newark, NJ" },
  ];

  const productInputs = [
    { name: "Wireless Barcode Scanner", sku: "SKU-SCAN-001" },
    { name: "Thermal Label Printer", sku: "SKU-PRNT-002" },
    { name: "Shipping Pallet Wrap", sku: "SKU-WRAP-003" },
    { name: "RFID Handheld Reader", sku: "SKU-RFID-004" },
  ];

  const warehouses = await Promise.all(
    warehouseInputs.map((w) =>
      prisma.warehouse.upsert({
        where: { name: w.name },
        update: { location: w.location },
        create: w,
      })
    )
  );

  const products = await Promise.all(
    productInputs.map((p) =>
      prisma.product.upsert({
        where: { sku: p.sku },
        update: { name: p.name },
        create: p,
      })
    )
  );

  const initialQuantities: number[][] = [
    [120, 45, 300, 30],
    [80, 60, 250, 25],
    [50, 35, 180, 15],
  ];

  for (let wIdx = 0; wIdx < warehouses.length; wIdx++) {
    for (let pIdx = 0; pIdx < products.length; pIdx++) {
      const warehouse = warehouses[wIdx];
      const product = products[pIdx];
      const quantity = initialQuantities[wIdx][pIdx];

      await prisma.stock.upsert({
        where: {
          warehouseId_productId: {
            warehouseId: warehouse.id,
            productId: product.id,
          },
        },
        update: { quantity },
        create: {
          warehouseId: warehouse.id,
          productId: product.id,
          quantity,
        },
      });
    }
  }

  console.log(
    `Seeded ${warehouses.length} warehouses, ${products.length} products, and ${warehouses.length * products.length} stock entries.`
  );
}

main()
  .catch((error) => {
    console.error("Error seeding database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
