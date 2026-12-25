import { Prisma } from "@prisma/client";
import { env } from "../config/env";
import { prisma } from "../config/prisma";
import {
  incrementReservedCountTx,
  lockAvailabilityRowsTx,
  lockOptionWithServiceTx,
} from "../repositories/availability.repository";
import {
  createBookingTx,
  findAdminBookings,
  findBookingByRequestKey,
  findBookingByRequestKeyTx,
} from "../repositories/booking.repository";
import { AppError } from "../utils/appError";
import {
  formatDateVnIso,
  formatIsoDate,
  parseCalendarDate,
} from "../utils/dateRange";
import { serializeBooking } from "../utils/jsonFormat";
import { runWithDeadlockRetry } from "../utils/txRetry";
import type {
  AdminBookingListQuery,
  CreateBookingInput,
} from "../validators/booking.validator";
import { resolveServiceDates } from "./availability.service";
import {
  assertExpectedTotalMatches,
  deriveServerSessionForRequestKey,
  resolveBookingSessionId,
  resolveExistingIdempotentBooking,
  resolveRequestKey,
  resolveRequestOwner,
  type BookingSource,
} from "./bookingIdempotency";
import { assertGuestPolicy, parseOptionBookingRules } from "./guestPolicy";

export interface BookingRequestContext {
  userId?: string;
  source?: BookingSource;
  idempotencyKeyHeader?: string;
  bookingSessionHeader?: string;
}

export async function createBooking(
  input: CreateBookingInput,
  context: BookingRequestContext
) {
  const resolvedSource: BookingSource = context.source ?? "MANUAL";
  const requestKey = resolveRequestKey(context.idempotencyKeyHeader);
  const providedSessionId = resolveBookingSessionId(context.bookingSessionHeader);
  const bookingSessionId = context.userId
    ? undefined
    : providedSessionId ?? deriveServerSessionForRequestKey(requestKey);
  const requestOwner = resolveRequestOwner({
    userId: context.userId,
    bookingSessionId,
  });

  const existingBeforeTx = await findBookingByRequestKey(requestKey);
  if (existingBeforeTx) {
    return {
      ...resolveExistingIdempotentBooking(
        existingBeforeTx,
        input,
        requestOwner,
        resolvedSource
      ),
      bookingSessionId,
    };
  }

  try {
    return await runWithDeadlockRetry(
      () =>
        prisma.$transaction(
          async (tx) => {
            const lockedOption = await lockOptionWithServiceTx(
              tx,
              input.optionId
            );
            if (
              !lockedOption ||
              !lockedOption.option_is_active ||
              !lockedOption.service_is_active
            ) {
              throw new AppError(
                404,
                "OPTION_NOT_FOUND",
                "Không tìm thấy phương án đặt hoặc dịch vụ đã ngừng cung cấp."
              );
            }

            // Kiểm tra lại Idempotency-Key sau khi giành được khóa để chống 2 request trùng key chạy song song tranh chỗ cuối
            const existingInsideTx = await findBookingByRequestKeyTx(
              tx,
              requestKey
            );
            if (existingInsideTx) {
              return {
                ...resolveExistingIdempotentBooking(
                  existingInsideTx,
                  input,
                  requestOwner,
                  resolvedSource
                ),
                bookingSessionId,
              };
            }

            if (
              lockedOption.unit_price_vnd === null ||
              lockedOption.price_status === "UNVERIFIED"
            ) {
              throw new AppError(
                409,
                "PRICE_UNVERIFIED",
                "Hạng phòng này chưa có giá xác minh, không thể tạo đơn tự động."
              );
            }

            const isTour = lockedOption.service_type === "TOUR";
            const { dates, nights, endDateObj } = resolveServiceDates(
              lockedOption.service_type,
              input.startDate,
              input.endDate
            );

            assertGuestPolicy({
              serviceType: lockedOption.service_type,
              quantity: input.quantity,
              minGuests: lockedOption.min_guests,
              maxGuests: lockedOption.max_guests,
              remainingQuantity: input.quantity,
              bookingRules: parseOptionBookingRules(lockedOption.booking_rules),
            });

            // Khóa các dòng tồn chỗ theo thứ tự ngày cố định (ORDER BY service_date ASC FOR UPDATE) để tránh deadlock
            const lockedAvailability = await lockAvailabilityRowsTx(
              tx,
              lockedOption.option_id,
              dates
            );

            if (lockedAvailability.length < dates.length) {
              if (isTour) {
                throw new AppError(
                  400,
                  "INVALID_DATE",
                  `Ngày khởi hành ${formatDateVnIso(input.startDate)} không nằm trong lịch khởi hành của tour.`,
                  [
                    {
                      field: "startDate",
                      message: "Ngày không thuộc lịch khởi hành đang mở.",
                    },
                  ],
                  { reason: "NOT_IN_TOUR_SCHEDULE", date: input.startDate }
                );
              }
              const openedSet = new Set(
                lockedAvailability.map((row) => formatIsoDate(row.service_date))
              );
              const missingDates = dates.filter((d) => !openedSet.has(d));
              throw new AppError(
                409,
                "SCHEDULE_NOT_OPEN",
                `Chưa mở lịch phòng cho đêm ${formatDateVnIso(missingDates[0])}.`,
                undefined,
                { serviceType: "HOTEL", missingDates }
              );
            }

            // Kiểm tra đủ số lượng trên TỪNG ngày/đêm; chỉ cần 1 đêm thiếu là từ chối toàn bộ đơn
            const minRemaining = Math.min(
              ...lockedAvailability.map((row) => row.capacity - row.reserved_count)
            );
            const firstShortRow = lockedAvailability.find(
              (row) => row.capacity - row.reserved_count < input.quantity
            );
            if (firstShortRow) {
              const failedDate = formatIsoDate(firstShortRow.service_date);
              const rowRemaining =
                firstShortRow.capacity - firstShortRow.reserved_count;
              throw new AppError(
                409,
                "INSUFFICIENT_AVAILABILITY",
                isTour
                  ? `Không đủ chỗ tour cho ngày ${formatDateVnIso(failedDate)} (chỉ còn ${rowRemaining} chỗ, bạn chọn ${input.quantity} người).`
                  : `Không đủ phòng trống vào đêm ${formatDateVnIso(failedDate)} (chỉ còn ${rowRemaining} phòng, bạn chọn ${input.quantity} phòng).`,
                undefined,
                {
                  serviceType: lockedOption.service_type,
                  remainingQuantity: Math.max(0, minRemaining),
                  requestedQuantity: input.quantity,
                  failedDate,
                }
              );
            }

            // Tính lại tổng tiền ở server và kiểm tra thay đổi giá so với số khách đã xem
            const unitPriceVnd = lockedOption.unit_price_vnd;
            const totalAmountVnd =
              unitPriceVnd * BigInt(input.quantity) * BigInt(nights ?? 1);

            assertExpectedTotalMatches({
              input,
              unitPriceVnd,
              totalAmountVnd,
              nights,
            });

            // Cập nhật nguyên tử có điều kiện để tuyệt đối không bao giờ vượt sức chứa
            const updatedRows = await incrementReservedCountTx(
              tx,
              lockedOption.option_id,
              dates,
              input.quantity
            );
            if (updatedRows !== dates.length) {
              throw new AppError(
                409,
                "INSUFFICIENT_AVAILABILITY",
                isTour
                  ? "Số chỗ tour vừa thay đổi và không còn đủ để hoàn tất đơn."
                  : "Số phòng trống vừa thay đổi và không còn đủ để hoàn tất đơn.",
                undefined,
                {
                  serviceType: lockedOption.service_type,
                  remainingQuantity: 0,
                  requestedQuantity: input.quantity,
                }
              );
            }

            const created = await createBookingTx(tx, {
              optionId: lockedOption.option_id,
              userId: context.userId ?? null,
              source: resolvedSource,
              startDate: parseCalendarDate(input.startDate, "startDate"),
              endDate: endDateObj,
              quantity: input.quantity,
              contactName: input.contact.name,
              contactPhone: input.contact.phone,
              contactEmail: input.contact.email ?? null,
              unitPriceVnd,
              totalAmountVnd,
              status: "CONFIRMED",
              requestKey,
              requestOwner,
            });

            return {
              booking: serializeBooking(created),
              replayed: false,
              bookingSessionId,
            };
          },
          { maxWait: 15000, timeout: 15000 }
        ),
      env.BOOKING_TX_MAX_RETRIES
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const committed = await findBookingByRequestKey(requestKey);
      if (committed) {
        return {
          ...resolveExistingIdempotentBooking(
            committed,
            input,
            requestOwner,
            resolvedSource
          ),
          bookingSessionId,
        };
      }
    }
    throw error;
  }
}

export async function listAdminBookings(query: AdminBookingListQuery) {
  const { items, total } = await findAdminBookings(query);
  return {
    data: items.map(serializeBooking),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}
