import type {
  ApiErrorPayload,
  HealthStatusDto,
  ProductDto,
  StockWithProductDto,
  TransferDto,
  TransferStatusValue,
  WarehouseDetailDto,
  WarehouseDto,
} from "@/types";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

function isApiErrorPayload(value: unknown): value is ApiErrorPayload {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }
  const err = (value as { error: unknown }).error;
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    "message" in err &&
    typeof (err as { code: unknown }).code === "string" &&
    typeof (err as { message: unknown }).message === "string"
  );
}

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  let parsed: unknown = null;
  const text = await response.text();
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      if (!response.ok) {
        throw new ApiClientError(
          response.status,
          "HTTP_ERROR",
          `Request failed with status ${response.status}`
        );
      }
      throw new ApiClientError(
        response.status,
        "INVALID_RESPONSE",
        "Server returned an invalid JSON response"
      );
    }
  }

  if (!response.ok) {
    if (isApiErrorPayload(parsed)) {
      throw new ApiClientError(
        response.status,
        parsed.error.code,
        parsed.error.message
      );
    }
    throw new ApiClientError(
      response.status,
      "HTTP_ERROR",
      `Request failed with status ${response.status}`
    );
  }

  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "data" in parsed
  ) {
    return (parsed as { data: T }).data;
  }

  throw new ApiClientError(
    response.status,
    "INVALID_RESPONSE",
    "Unexpected response format from server"
  );
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected error occurred";
}

export const apiClient = {
  listWarehouses: () => requestJson<WarehouseDto[]>("/api/warehouses"),

  getWarehouse: (id: string) =>
    requestJson<WarehouseDetailDto>(
      `/api/warehouses/${encodeURIComponent(id)}`
    ),

  createWarehouse: (payload: { name: string; location: string }) =>
    requestJson<WarehouseDto>("/api/warehouses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  upsertStock: (
    warehouseId: string,
    payload: { productId: string; quantity: number }
  ) =>
    requestJson<StockWithProductDto>(
      `/api/warehouses/${encodeURIComponent(warehouseId)}/stock`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    ),

  listProducts: () => requestJson<ProductDto[]>("/api/products"),

  createProduct: (payload: { name: string; sku: string }) =>
    requestJson<ProductDto>("/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTransfer: (id: string) =>
    requestJson<TransferDto>(`/api/transfers/${encodeURIComponent(id)}`),

  getHealth: () => requestJson<HealthStatusDto>("/api/health"),

  listTransfers: (filters?: {
    status?: TransferStatusValue | "";
    warehouseId?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.status) {
      params.set("status", filters.status);
    }
    if (filters?.warehouseId) {
      params.set("warehouseId", filters.warehouseId);
    }
    const qs = params.toString();
    return requestJson<TransferDto[]>(
      qs ? `/api/transfers?${qs}` : "/api/transfers"
    );
  },

  createTransfer: (payload: {
    fromWarehouseId: string;
    toWarehouseId: string;
    productId: string;
    quantity: number;
    notes?: string;
  }) =>
    requestJson<TransferDto>("/api/transfers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateTransferStatus: (id: string, status: TransferStatusValue) =>
    requestJson<TransferDto>(
      `/api/transfers/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }
    ),
};
