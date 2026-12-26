import { httpClient } from "@/api/httpClient";
import type {
  OptionBookingRules,
  PriceStatus,
  ServiceType,
} from "@/api/serviceApi";
import {
  getOrCreateBookingSessionId,
  saveBookingSessionId,
} from "@/utils/bookingPendingStorage";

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
    imageUrl?: string | null;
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

export interface BookingStatusSummary {
  id: string;
  optionId: string;
  source: "MANUAL" | "CHAT";
  status: string;
  startDate: string;
  endDate: string | null;
  nights: number | null;
  quantity: number;
  unitPriceVnd: number;
  totalAmountVnd: number;
  service: {
    id: string;
    code: string;
    type: ServiceType;
    name: string;
    area: string;
    imageUrl?: string | null;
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

export interface LookupBookingByKeyPayload {
  requestKey: string;
  optionId: string;
  startDate: string;
  endDate?: string | null;
  quantity: number;
  submittedAt?: string;
}

export interface LookupBookingByKeyResult {
  lookupStatus: "FOUND" | "NOT_FOUND_YET" | "EXPIRED";
  booking: BookingStatusSummary | null;
  keyExpired: boolean;
  message: string;
}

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

  const res = await httpClient.post<{
    data: BookingDetail;
    meta?: { bookingSession?: string };
  }>(
    "/bookings",
    body,
    {
      headers: {
        "Idempotency-Key": idempotencyKey,
        "X-Booking-Session": getOrCreateBookingSessionId(),
      },
    }
  );
  if (res.data.meta?.bookingSession) {
    saveBookingSessionId(res.data.meta.bookingSession);
  }
  return res.data.data;
}

export const createManualHotelBooking = createManualBooking;

export async function lookupBookingByKey(
  payload: LookupBookingByKeyPayload
): Promise<LookupBookingByKeyResult> {
  const body: Record<string, unknown> = {
    requestKey: payload.requestKey,
    optionId: payload.optionId,
    startDate: payload.startDate,
    quantity: payload.quantity,
  };
  if (payload.endDate) {
    body.endDate = payload.endDate;
  }
  if (payload.submittedAt) {
    body.submittedAt = payload.submittedAt;
  }

  const res = await httpClient.post<{ data: LookupBookingByKeyResult }>(
    "/bookings/lookup-by-key",
    body,
    {
      headers: {
        "X-Booking-Session": getOrCreateBookingSessionId(),
      },
    }
  );
  return res.data.data;
}

export interface MyBookingsQuery {
  page?: number;
  limit?: number;
  status?: "CONFIRMED" | "CANCELLED";
  type?: ServiceType;
}

export interface MyBookingsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface MyBookingsResponse {
  items: BookingDetail[];
  meta: MyBookingsMeta;
}

export async function fetchMyBookings(
  query: MyBookingsQuery = {},
  signal?: AbortSignal
): Promise<MyBookingsResponse> {
  const res = await httpClient.get<{
    data: BookingDetail[];
    meta: MyBookingsMeta;
  }>("/bookings/my", {
    params: {
      page: query.page ?? 1,
      limit: query.limit ?? 10,
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
    },
    signal,
  });
  return {
    items: res.data.data,
    meta: res.data.meta,
  };
}

export async function fetchBookingById(
  id: string,
  signal?: AbortSignal
): Promise<BookingDetail> {
  const res = await httpClient.get<{ data: BookingDetail }>(
    `/bookings/${encodeURIComponent(id)}`,
    {
      signal,
      headers: {
        "X-Booking-Session": getOrCreateBookingSessionId(),
      },
    }
  );
  return res.data.data;
}

