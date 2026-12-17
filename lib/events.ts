export const STOCK_DATA_UPDATED_EVENT = "stock-data-updated";

export function notifyStockDataUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STOCK_DATA_UPDATED_EVENT));
  }
}
