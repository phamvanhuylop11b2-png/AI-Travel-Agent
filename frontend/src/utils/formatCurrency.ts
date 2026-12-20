import { CURRENCY_CODE, CURRENCY_LOCALE } from "@/constants/appConfig";

export function formatCurrencyVnd(amount: number): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE, {
    style: "currency",
    currency: CURRENCY_CODE,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPriceUnitLabel(priceUnit: string): string {
  return priceUnit === "VND_PER_ROOM_NIGHT" ? "/ phòng / đêm" : "/ khách";
}

export function formatServiceTypeLabel(type: "HOTEL" | "TOUR"): string {
  return type === "HOTEL" ? "Khách sạn" : "Tour du lịch";
}
