import type { PriceChangedDetails } from "@/api/bookingApi";
import { ApiClientError } from "@/api/httpClient";

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function extractPriceChangedDetails(
  error: unknown
): PriceChangedDetails | null {
  if (!(error instanceof ApiClientError) || error.code !== "PRICE_CHANGED") {
    return null;
  }
  const d = error.details;
  if (
    !d ||
    typeof d.expectedTotalVnd !== "number" ||
    typeof d.currentUnitPriceVnd !== "number" ||
    typeof d.currentTotalAmountVnd !== "number" ||
    typeof d.quantity !== "number"
  ) {
    return null;
  }
  return {
    expectedTotalVnd: d.expectedTotalVnd,
    currentUnitPriceVnd: d.currentUnitPriceVnd,
    currentTotalAmountVnd: d.currentTotalAmountVnd,
    nights: typeof d.nights === "number" ? d.nights : null,
    quantity: d.quantity,
  };
}

