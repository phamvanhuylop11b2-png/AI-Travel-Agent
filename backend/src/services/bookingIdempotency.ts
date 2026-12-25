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

export type BookingSource = "MANUAL" | "CHAT";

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

export function resolveBookingSessionId(headerValue?: string): string | undefined {
  if (headerValue === undefined || headerValue.trim() === "") {
    return undefined;
  }
  const trimmed = headerValue.trim();
  if (!uuidSchema.safeParse(trimmed).success) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Header X-Booking-Session phải là chuỗi UUID hợp lệ.",
      [{ field: "X-Booking-Session", message: "Phải đúng định dạng UUID." }]
    );
  }
  return trimmed;
}

export function resolveRequestOwner(params: {
  userId?: string;
  bookingSessionId?: string;
}): string {
  if (params.userId) return `user:${params.userId}`;
  if (params.bookingSessionId) return `session:${params.bookingSessionId}`;
  return "";
}

/**
 * Suy diễn mã phiên đặt ẩn danh tất định phía server (HMAC-SHA256 dùng JWT_SECRET)
 * cho khách vãng lai gọi POST /bookings lần đầu khi chưa có X-Booking-Session.
 * Giúp khi mất phản hồi trước khi client nhận phiên, gửi lại đúng requestKey + payload
 * vẫn replay 200 (không tạo đơn trùng, không trừ tồn lần 2) và cấp lại X-Booking-Session,
 * đồng thời kẻ ngoài không thể tự suy diễn mã phiên nếu không có JWT_SECRET.
 */
export function deriveServerSessionForRequestKey(requestKey: string): string {
  const hex = crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`travel-ai-booking-session:${requestKey}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Kiểm tra quyền sở hữu đơn đặt dịch vụ chỉ theo tài khoản đăng nhập (user:),
 * phiên đặt hợp lệ (session:) hoặc quyền quản trị ADMIN.
 * Tuyệt đối không cho phép xác thực chỉ bằng số điện thoại.
 */
export function isAuthorizedBookingOwner(
  existingOwner: string,
  params: {
    userId?: string;
    userRole?: string;
    bookingSessionId?: string;
  }
): boolean {
  if (params.userRole === "ADMIN") {
    return true;
  }

  if (existingOwner.startsWith("user:")) {
    return Boolean(params.userId && existingOwner === `user:${params.userId}`);
  }

  if (existingOwner.startsWith("session:")) {
    return Boolean(
      params.bookingSessionId &&
        existingOwner === `session:${params.bookingSessionId}`
    );
  }

  return false;
}

function formatVndText(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;
}

export function assertExpectedTotalMatches(params: {
  input: CreateBookingInput;
  unitPriceVnd: bigint;
  totalAmountVnd: bigint;
  nights: number | null;
}): void {
  const expectedTotal = resolveExpectedTotalVnd(params.input);
  if (
    expectedTotal !== undefined &&
    BigInt(expectedTotal) !== params.totalAmountVnd
  ) {
    const currentTotal = Number(params.totalAmountVnd);
    const currentUnit = Number(params.unitPriceVnd);
    throw new AppError(
      409,
      "PRICE_CHANGED",
      `Giá dịch vụ đã thay đổi từ ${formatVndText(expectedTotal)} thành ${formatVndText(currentTotal)}. Vui lòng kiểm tra và xác nhận lại với giá mới.`,
      undefined,
      {
        expectedTotalVnd: expectedTotal,
        currentUnitPriceVnd: currentUnit,
        currentTotalAmountVnd: currentTotal,
        nights: params.nights,
        quantity: params.input.quantity,
      }
    );
  }
}

export function resolveExpectedTotalVnd(
  input: CreateBookingInput
): number | undefined {
  return input.expectedTotalVnd ?? input.expectedTotal;
}

export function matchesIdempotentBooking(
  existing: ExistingBookingRecord,
  input: CreateBookingInput,
  requestOwner: string,
  resolvedSource: BookingSource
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
    existing.source === resolvedSource &&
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
  requestOwner: string,
  resolvedSource: BookingSource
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

  if (matchesIdempotentBooking(existing, input, requestOwner, resolvedSource)) {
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

