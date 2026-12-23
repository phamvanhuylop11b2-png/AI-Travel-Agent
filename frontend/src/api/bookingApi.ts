import { httpClient } from "@/api/httpClient";
import type {
  OptionBookingRules,
  PriceStatus,
  ServiceType,
} from "@/api/serviceApi";

export interface CheckAvailabilityPayload {
  optionId: string;
  startDate: string;
  endDate?: string | null;
  quantity: number;
}

export interface AvailabilityCheckResult {
  available: boolean;
  reason?: string;
  message?: string;
  remainingQuantity: number;
  maxBookableQuantity?: number;
  unitPriceVnd: number | null;
  priceStatus?: PriceStatus;
  nights: number | null;
  totalAmountVnd: number | null;
  isSimulated: boolean;
  minGuests?: number;
  maxGuests?: number | null;
  bookingRules?: OptionBookingRules | null;
  policyNotices?: string[];
  addonEligible?: boolean | null;
}

export interface PriceChangedDetails {
  expectedTotalVnd: number;
  currentUnitPriceVnd: number;
  currentTotalAmountVnd: number;
  nights: number | null;
  quantity: number;
}

export interface CreateManualBookingPayload {
  optionId: string;
  startDate: string;
  endDate?: string | null;
  quantity: number;
  expectedTotalVnd?: number;
  source: "MANUAL";
  contact: {
    name: string;
    phone: string;
    email: string;
  };
}

export type CreateHotelBookingPayload = CreateManualBookingPayload & {
  endDate: string;
};

export interface BookingDetail {
  id: string;
  optionId: string;
  userId: string | null;
  source: "MANUAL" | "CHAT";
  status: string;
  startDate: string;
  endDate: string | null;
  nights: number | null;
  quantity: number;
  unitPriceVnd: number;
  totalAmountVnd: number;
  contact: {
    name: string;
    phone: string;
    email: string | null;
  };
  service: {
    id: string;
    code: string;
    type: ServiceType;
    name: string;
    area: string;
  };
  option: {
    id: string;
    code: string;
    name: string;
    priceStatus: PriceStatus;
  };
  requestKey: string;
  createdAt: string;
}

export async function checkServiceAvailability(
  payload: CheckAvailabilityPayload,
  signal?: AbortSignal
): Promise<AvailabilityCheckResult> {
  const body: Record<string, unknown> = {
    optionId: payload.optionId,
    startDate: payload.startDate,
    quantity: payload.quantity,
  };
  if (payload.endDate) {
    body.endDate = payload.endDate;
  }

  const res = await httpClient.post<{ data: AvailabilityCheckResult }>(
    "/availability/check",
    body,
    { signal }
  );
  return res.data.data;
}

export const checkHotelAvailability = checkServiceAvailability;

export async function createManualBooking(
  payload: CreateManualBookingPayload,
  idempotencyKey: string
): Promise<BookingDetail> {
  const body: Record<string, unknown> = {
    optionId: payload.optionId,
    startDate: payload.startDate,
    quantity: payload.quantity,
    source: payload.source,
    contact: payload.contact,
  };
  if (payload.endDate) {
    body.endDate = payload.endDate;
  }
  if (payload.expectedTotalVnd !== undefined) {
    body.expectedTotalVnd = payload.expectedTotalVnd;
  }

  const res = await httpClient.post<{ data: BookingDetail }>(
    "/bookings",
    body,
    {
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
    }
  );
  return res.data.data;
}

export const createManualHotelBooking = createManualBooking;

export async function fetchBookingById(
  id: string,
  signal?: AbortSignal
): Promise<BookingDetail> {
  const res = await httpClient.get<{ data: BookingDetail }>(
    `/bookings/${encodeURIComponent(id)}`,
    { signal }
  );
  return res.data.data;
}

