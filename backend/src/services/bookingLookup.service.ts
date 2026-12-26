import { env } from "../config/env";
import {
  findBookingById,
  findBookingByRequestKey,
  findUserBookings,
} from "../repositories/booking.repository";
import { AppError } from "../utils/appError";
import { formatIsoDate } from "../utils/dateRange";
import {
  serializeBooking,
  serializeBookingStatusSummary,
} from "../utils/jsonFormat";
import type {
  LookupBookingByKeyInput,
  MyBookingListQuery,
} from "../validators/booking.validator";
import {
  isAuthorizedBookingOwner,
  resolveBookingSessionId,
  resolveRequestOwner,
} from "./bookingIdempotency";

export interface BookingLookupContext {
  userId?: string;
  userRole?: string;
  bookingSessionHeader?: string;
}

function matchesLookupDetails(
  existing: NonNullable<Awaited<ReturnType<typeof findBookingByRequestKey>>>,
  input: LookupBookingByKeyInput
): boolean {
  const existingEnd = existing.endDate ? formatIsoDate(existing.endDate) : null;
  const inputEnd = input.endDate ?? null;

  return (
    existing.optionId === input.optionId &&
    formatIsoDate(existing.startDate) === input.startDate &&
    existingEnd === inputEnd &&
    existing.quantity === input.quantity
  );
}

/**
 * Tra cứu chỉ đọc trạng thái đơn theo Idempotency-Key (requestKey).
 * - Chỉ xác thực quyền sở hữu theo tài khoản đăng nhập hoặc phiên đặt hợp lệ (X-Booking-Session),
 *   tuyệt đối không cho phép xác thực chỉ bằng số điện thoại.
 * - Không ghi CSDL, không thay đổi tồn chỗ, không trả dữ liệu cá nhân không cần thiết.
 * - Không kết luận đơn thất bại khi chưa ghi nhận đơn trong hạn 24 giờ.
 */
export async function lookupBookingByKey(
  input: LookupBookingByKeyInput,
  context: BookingLookupContext
) {
  const bookingSessionId = resolveBookingSessionId(
    context.bookingSessionHeader
  );

  const callerProof = resolveRequestOwner({
    userId: context.userId,
    bookingSessionId,
  });

  if (!callerProof && context.userRole !== "ADMIN") {
    throw new AppError(
      403,
      "BOOKING_LOOKUP_FORBIDDEN",
      "Thiếu phiên đặt hợp lệ hoặc thông tin đăng nhập để tra cứu trạng thái đơn."
    );
  }

  const existing = await findBookingByRequestKey(input.requestKey);
  const ttlMs = env.IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000;

  if (existing) {
    const ownerMatched = isAuthorizedBookingOwner(existing.requestOwner, {
      userId: context.userId,
      userRole: context.userRole,
      bookingSessionId,
    });

    const detailsMatched =
      context.userRole === "ADMIN" || matchesLookupDetails(existing, input);

    if (!ownerMatched || !detailsMatched) {
      throw new AppError(
        403,
        "BOOKING_LOOKUP_FORBIDDEN",
        "Bạn không có quyền tra cứu mã giao dịch này hoặc thông tin đối chiếu không khớp."
      );
    }

    const ageMs = Date.now() - existing.createdAt.getTime();
    const keyExpired = ageMs > ttlMs;

    return {
      lookupStatus: "FOUND" as const,
      booking: serializeBookingStatusSummary(existing),
      keyExpired,
      message:
        existing.status === "CANCELLED"
          ? "Đơn đặt dịch vụ gắn với mã giao dịch này đã được ghi nhận và hiện ở trạng thái đã hủy."
          : "Đã tìm thấy đơn đặt dịch vụ của bạn đã được xác nhận trên hệ thống.",
    };
  }

  if (input.submittedAt) {
    const submittedMs = Date.parse(input.submittedAt);
    if (!Number.isNaN(submittedMs) && Date.now() - submittedMs > ttlMs) {
      return {
        lookupStatus: "EXPIRED" as const,
        booking: null,
        keyExpired: true,
        message: `Khóa giao dịch đã quá hạn ${env.IDEMPOTENCY_TTL_HOURS} giờ và chưa ghi nhận đơn nào. Bạn có thể tạo yêu cầu đặt mới.`,
      };
    }
  }

  return {
    lookupStatus: "NOT_FOUND_YET" as const,
    booking: null,
    keyExpired: false,
    message:
      "Chưa ghi nhận đơn trên hệ thống. Yêu cầu ban đầu vẫn có thể đang được xử lý hoặc chưa đến máy chủ — hãy kiểm tra lại sau vài giây hoặc bấm Thử lại với cùng mã giao dịch để tránh trùng đơn.",
  };
}

/**
 * Đọc chi tiết đơn đặt theo mã đơn (GET /api/v1/bookings/:id).
 * Bắt buộc xác thực theo tài khoản sở hữu, phiên đặt hợp lệ (X-Booking-Session) hoặc ADMIN.
 */
export async function getBookingById(
  id: string,
  context: BookingLookupContext
) {
  const bookingSessionId = resolveBookingSessionId(
    context.bookingSessionHeader
  );
  if (!context.userId && !bookingSessionId && context.userRole !== "ADMIN") {
    throw new AppError(
      401,
      "AUTH_REQUIRED",
      "Vui lòng đăng nhập hoặc sử dụng đúng phiên đặt hợp lệ để xem chi tiết đơn."
    );
  }

  const booking = await findBookingById(id);
  if (!booking) {
    throw new AppError(
      404,
      "BOOKING_NOT_FOUND",
      "Không tìm thấy đơn đặt dịch vụ."
    );
  }

  const allowed = isAuthorizedBookingOwner(booking.requestOwner, {
    userId: context.userId,
    userRole: context.userRole,
    bookingSessionId,
  });
  if (!allowed) {
    throw new AppError(
      403,
      "BOOKING_ACCESS_FORBIDDEN",
      "Bạn không có quyền xem thông tin đơn đặt dịch vụ của người khác."
    );
  }

  return serializeBooking(booking);
}

export async function listMyBookings(
  userId: string,
  query: MyBookingListQuery
) {
  const { items, total } = await findUserBookings(userId, query);
  return {
    items: items.map(serializeBooking),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
