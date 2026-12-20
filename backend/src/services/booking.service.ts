import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import {
  incrementReservedCountTx,
  lockAvailabilityRowsTx,
  lockOptionWithServiceTx,
} from "../repositories/availability.repository";
import {
  createBookingTx,
  findAdminBookings,
  findBookingById,
  findBookingByRequestKey,
} from "../repositories/booking.repository";
import { AppError } from "../utils/appError";
import { formatIsoDate, parseCalendarDate } from "../utils/dateRange";
import { serializeBooking } from "../utils/jsonFormat";
import type {
  AdminBookingListQuery,
  CreateBookingInput,
} from "../validators/booking.validator";
import { resolveServiceDates } from "./availability.service";

const uuidSchema = z.string().uuid();

export interface BookingRequestContext {
  userId?: string;
  idempotencyKeyHeader?: string;
}

function matchesIdempotentBooking(
  existing: NonNullable<Awaited<ReturnType<typeof findBookingByRequestKey>>>,
  input: CreateBookingInput,
  requestOwner: string
): boolean {
  const existingEnd = existing.endDate ? formatIsoDate(existing.endDate) : null;
  const inputEnd = input.endDate ?? null;

  return (
    existing.optionId === input.optionId &&
    formatIsoDate(existing.startDate) === input.startDate &&
    existingEnd === inputEnd &&
    existing.quantity === input.quantity &&
    existing.source === input.source &&
    existing.contactPhone === input.contact.phone &&
    existing.requestOwner === requestOwner
  );
}

function resolveRequestKey(headerValue?: string): string {
  if (headerValue === undefined) {
    return crypto.randomUUID();
  }
  const trimmed = headerValue.trim();
  if (!uuidSchema.safeParse(trimmed).success) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Header Idempotency-Key phải là chuỗi UUID hợp lệ.",
      [{ field: "Idempotency-Key", message: "Phải đúng định dạng UUID." }]
    );
  }
  return trimmed;
}

export async function createBooking(
  input: CreateBookingInput,
  context: BookingRequestContext
) {
  const requestKey = resolveRequestKey(context.idempotencyKeyHeader);
  const requestOwner = context.userId
    ? `user:${context.userId}`
    : `guest:${input.contact.phone}`;

  // Kiểm tra Idempotency-Key trước khi tạo giao dịch ghi
  const existingBeforeTx = await findBookingByRequestKey(requestKey);
  if (existingBeforeTx) {
    if (matchesIdempotentBooking(existingBeforeTx, input, requestOwner)) {
      return {
        booking: serializeBooking(existingBeforeTx),
        replayed: true,
      };
    }
    throw new AppError(
      409,
      "IDEMPOTENCY_CONFLICT",
      "Idempotency-Key đã được dùng cho một yêu cầu đặt dịch vụ khác."
    );
  }

  try {
    const created = await prisma.$transaction(
      async (tx) => {
        const lockedOption = await lockOptionWithServiceTx(tx, input.optionId);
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

        const { dates, nights, endDateObj } = resolveServiceDates(
          lockedOption.service_type,
          input.startDate,
          input.endDate
        );

        // Khóa các dòng tồn chỗ theo thứ tự ngày (SELECT ... FOR UPDATE) để chống race condition
        const lockedAvailability = await lockAvailabilityRowsTx(
          tx,
          lockedOption.option_id,
          dates
        );

        if (lockedAvailability.length < dates.length) {
          throw new AppError(
            409,
            "SCHEDULE_NOT_OPEN",
            "Ngày bạn chọn chưa mở lịch đặt hoặc thiếu tồn chỗ."
          );
        }

        for (const row of lockedAvailability) {
          const remaining = row.capacity - row.reserved_count;
          if (remaining < input.quantity) {
            throw new AppError(
              409,
              "INSUFFICIENT_AVAILABILITY",
              `Không đủ chỗ trống vào ngày ${formatIsoDate(row.service_date)} (còn ${remaining}, yêu cầu ${input.quantity}).`
            );
          }
        }

        // Cập nhật nguyên tử có điều kiện chống đặt vượt sức chứa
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
            "Số chỗ trống vừa thay đổi, không đủ để hoàn tất đơn đặt."
          );
        }

        // Tính tổng tiền hoàn toàn ở server từ đơn giá trong CSDL
        const unitPriceVnd = lockedOption.unit_price_vnd;
        const totalAmountVnd =
          unitPriceVnd * BigInt(input.quantity) * BigInt(nights ?? 1);

        return createBookingTx(tx, {
          optionId: lockedOption.option_id,
          userId: context.userId ?? null,
          source: input.source,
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
      },
      { maxWait: 5000, timeout: 10000 }
    );

    return {
      booking: serializeBooking(created),
      replayed: false,
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const committed = await findBookingByRequestKey(requestKey);
      if (committed) {
        if (matchesIdempotentBooking(committed, input, requestOwner)) {
          return {
            booking: serializeBooking(committed),
            replayed: true,
          };
        }
        throw new AppError(
          409,
          "IDEMPOTENCY_CONFLICT",
          "Idempotency-Key đã được dùng cho một yêu cầu đặt dịch vụ khác."
        );
      }
    }
    throw error;
  }
}

export async function getBookingById(id: string) {
  const booking = await findBookingById(id);
  if (!booking) {
    throw new AppError(404, "BOOKING_NOT_FOUND", "Không tìm thấy đơn đặt dịch vụ.");
  }
  return serializeBooking(booking);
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
