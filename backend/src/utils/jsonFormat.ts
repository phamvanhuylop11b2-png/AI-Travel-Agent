import type {
  Availability,
  Booking,
  Prisma,
  Service,
  ServiceOption,
} from "@prisma/client";
import { parseOptionBookingRules } from "../services/guestPolicy";
import { formatIsoDate } from "./dateRange";

export function toNumberOrNull(
  value: bigint | Prisma.Decimal | null | undefined
): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

export function getPriceUnit(serviceType: string): string {
  return serviceType === "HOTEL" ? "VND_PER_ROOM_NIGHT" : "VND_PER_PERSON";
}

type OptionWithOptionalAvailability = ServiceOption & {
  availability?: Availability[];
};

export function serializeOption(
  option: OptionWithOptionalAvailability,
  serviceType: string
) {
  const scheduleDates =
    serviceType === "TOUR" && Array.isArray(option.availability)
      ? option.availability.map((row) => ({
          date: formatIsoDate(row.serviceDate),
          capacity: row.capacity,
          remainingQuantity: row.capacity - row.reservedCount,
          isSimulated: row.isSimulated,
        }))
      : undefined;

  return {
    id: option.id,
    code: option.code,
    serviceId: option.serviceId,
    name: option.name,
    unitPriceVnd: toNumberOrNull(option.unitPriceVnd),
    priceUnit: getPriceUnit(serviceType),
    priceStatus: option.priceStatus,
    priceNote: option.priceNote,
    sourceUrl: option.sourceUrl,
    minGuests: option.minGuests,
    maxGuests: option.maxGuests,
    bookingRules: parseOptionBookingRules(option.bookingRules),
    isActive: option.isActive,
    ...(scheduleDates !== undefined ? { scheduleDates } : {}),
  };
}

export function serializeServiceSummary(
  service: Service & { options: ServiceOption[] }
) {
  const pricedOptions = service.options
    .filter((opt) => opt.unitPriceVnd !== null)
    .sort((a, b) => Number(a.unitPriceVnd) - Number(b.unitPriceVnd));

  const cheapestOption = pricedOptions[0] ?? null;
  const fromPriceVnd = cheapestOption
    ? toNumberOrNull(cheapestOption.unitPriceVnd)
    : null;
  const fromPriceStatus = cheapestOption
    ? cheapestOption.priceStatus
    : "UNVERIFIED";

  return {
    id: service.id,
    code: service.code,
    type: service.type,
    name: service.name,
    area: service.area,
    address: service.address,
    imageUrl: service.imageUrl,
    imageAttribution: service.imageAttribution,
    fromPriceVnd,
    fromPriceStatus,
    priceUnit: getPriceUnit(service.type),
    hasUnverifiedPrice: service.options.some(
      (opt) => opt.priceStatus === "UNVERIFIED"
    ),
    isActive: service.isActive,
    optionCount: service.options.length,
  };
}

export function serializeServiceDetail(
  service: Service & { options: OptionWithOptionalAvailability[] }
) {
  return {
    id: service.id,
    code: service.code,
    type: service.type,
    name: service.name,
    area: service.area,
    address: service.address,
    addressNote: service.addressNote,
    contactPhone: service.contactPhone,
    contactEmail: service.contactEmail,
    latitude: toNumberOrNull(service.latitude),
    longitude: toNumberOrNull(service.longitude),
    coordinatesVerified: service.coordinatesVerified,
    description: service.description,
    amenities: service.amenities,
    destinations: service.destinations,
    durationDays: service.durationDays,
    itinerary: service.itinerary,
    conditions: service.conditions,
    imageUrl: service.imageUrl,
    imageAttribution: service.imageAttribution,
    sourceUrls: service.sourceUrls,
    isActive: service.isActive,
    options: service.options.map((opt) => serializeOption(opt, service.type)),
  };
}

export function serializeAvailability(row: Availability) {
  return {
    optionId: row.optionId,
    serviceDate: formatIsoDate(row.serviceDate),
    capacity: row.capacity,
    reservedCount: row.reservedCount,
    remainingQuantity: row.capacity - row.reservedCount,
    isSimulated: row.isSimulated,
    note: row.note,
  };
}

export function serializeBookingStatusSummary(
  booking: Booking & {
    option: ServiceOption & { service: Service };
  }
) {
  const nights = booking.endDate
    ? Math.round(
        (booking.endDate.getTime() - booking.startDate.getTime()) /
          (24 * 60 * 60 * 1000)
      )
    : null;

  return {
    id: booking.id,
    optionId: booking.optionId,
    source: booking.source,
    status: booking.status,
    startDate: formatIsoDate(booking.startDate),
    endDate: booking.endDate ? formatIsoDate(booking.endDate) : null,
    nights,
    quantity: booking.quantity,
    unitPriceVnd: Number(booking.unitPriceVnd),
    totalAmountVnd: Number(booking.totalAmountVnd),
    service: {
      id: booking.option.service.id,
      code: booking.option.service.code,
      type: booking.option.service.type,
      name: booking.option.service.name,
      area: booking.option.service.area,
      imageUrl: booking.option.service.imageUrl,
    },
    option: {
      id: booking.option.id,
      code: booking.option.code,
      name: booking.option.name,
      priceStatus: booking.option.priceStatus,
    },
    requestKey: booking.requestKey,
    createdAt: booking.createdAt.toISOString(),
  };
}

export function serializeBooking(
  booking: Booking & {
    option: ServiceOption & { service: Service };
  }
) {
  const summary = serializeBookingStatusSummary(booking);

  return {
    ...summary,
    userId: booking.userId,
    contact: {
      name: booking.contactName,
      phone: booking.contactPhone,
      email: booking.contactEmail,
    },
  };
}

