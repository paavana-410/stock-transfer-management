import type { TransferStatusValue } from "@/lib/transfer-rules";

export type { TransferStatusValue };

export interface WarehouseDto {
  id: string;
  name: string;
  location: string;
  createdAt: string;
}

export interface ProductDto {
  id: string;
  name: string;
  sku: string;
  createdAt: string;
}

export interface StockWithProductDto {
  id: string;
  warehouseId: string;
  productId: string;
  quantity: number;
  product: ProductDto;
}

export interface WarehouseDetailDto extends WarehouseDto {
  stocks: StockWithProductDto[];
}

export interface TransferDto {
  id: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  productId: string;
  quantity: number;
  status: TransferStatusValue;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  fromWarehouse: {
    id: string;
    name: string;
    location?: string;
  };
  toWarehouse: {
    id: string;
    name: string;
    location?: string;
  };
  product: {
    id: string;
    name: string;
    sku: string;
  };
}

export interface HealthStatusDto {
  status: "healthy";
  dbLatencyMs: number;
  timestamp: string;
  counts: {
    warehouses: number;
    products: number;
    transfers: number;
    pendingTransfers: number;
    inTransitTransfers: number;
  };
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}
