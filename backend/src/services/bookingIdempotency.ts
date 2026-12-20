import crypto from "node:crypto";
import { z } from "zod";
import { env } from "../config/env";
import type { findBookingByRequestKey } from "../repositories/booking.repository";
import { AppError } from "../utils/appError";
import { formatIsoDate } from "../utils/dateRange";
import { serializeBooking } from "../utils/jsonFormat";
import type { CreateBookingInput } from "../validators/booking.validator";

const uuidSchema = z.string().uuid();

type ExistingBookingRecord = NonNullable<
  Awaited<ReturnType<typeof findBookingByRequestKey>>
>;

export function resolveRequestKey(headerValue?: string): string {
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

export function resolveExpectedTotalVnd(
  input: CreateBookingInput
): number | undefined {
  return input.expectedTotalVnd ?? input.expectedTotal;
}

export function matchesIdempotentBooking(
  existing: ExistingBookingRecord,
  input: CreateBookingInput,
  requestOwner: string
): boolean {
  const existingEnd = existing.endDate ? formatIsoDate(existing.endDate) : null;
  const inputEnd = input.endDate ?? null;
  const existingEmail = existing.contactEmail ?? null;
  const inputEmail = input.contact.email ?? null;
  const expectedTotal = resolveExpectedTotalVnd(input);
  const priceMatches =
    expectedTotal === undefined ||
    existing.totalAmountVnd === BigInt(expectedTotal);

  return (
    existing.optionId === input.optionId &&
    formatIsoDate(existing.startDate) === input.startDate &&
    existingEnd === inputEnd &&
    existing.quantity === input.quantity &&
    existing.source === input.source &&
    existing.contactName === input.contact.name &&
    existing.contactPhone === input.contact.phone &&
    existingEmail === inputEmail &&
    existing.requestOwner === requestOwner &&
    priceMatches
  );
}

/**
 * Xác định kết quả khi tìm thấy bản ghi đơn đã lưu với cùng Idempotency-Key:
 * - Quá hạn TTL -> 409 IDEMPOTENCY_KEY_EXPIRED
 * - Khớp toàn bộ nội dung trong hạn -> trả lại đơn cũ (replay = true)
 * - Khác nội dung -> 409 IDEMPOTENCY_KEY_REUSED
 */
export function resolveExistingIdempotentBooking(
  existing: ExistingBookingRecord,
  input: CreateBookingInput,
  requestOwner: string
) {
  const ttlMs = env.IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000;
  const ageMs = Date.now() - existing.createdAt.getTime();

  if (ageMs > ttlMs) {
    throw new AppError(
      409,
      "IDEMPOTENCY_KEY_EXPIRED",
      `Khóa giao dịch (Idempotency-Key) đã hết hạn sau ${env.IDEMPOTENCY_TTL_HOURS} giờ. Vui lòng tạo yêu cầu đặt mới.`,
      undefined,
      {
        requestKey: existing.requestKey,
        ttlHours: env.IDEMPOTENCY_TTL_HOURS,
      }
    );
  }

  if (matchesIdempotentBooking(existing, input, requestOwner)) {
    return {
      booking: serializeBooking(existing),
      replayed: true,
    };
  }

  throw new AppError(
    409,
    "IDEMPOTENCY_KEY_REUSED",
    "Khóa giao dịch (Idempotency-Key) đã được sử dụng cho một đơn đặt có nội dung khác. Vui lòng gửi lại với yêu cầu mới.",
    undefined,
    { requestKey: existing.requestKey }
  );
}

