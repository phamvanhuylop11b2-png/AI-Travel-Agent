import { findAvailabilityByDates } from "../repositories/availability.repository";
import { findOptionById } from "../repositories/service.repository";
import { AppError } from "../utils/appError";
import {
  assertNotPastDate,
  assertWithinAdvanceLimit,
  expandHotelNightDates,
  formatDateVnIso,
  parseCalendarDate,
} from "../utils/dateRange";
import type { AvailabilityCheckInput } from "../validators/booking.validator";
import { evaluateGuestPolicy, parseOptionBookingRules } from "./guestPolicy";

export function resolveServiceDates(
  serviceType: string,
  startDate: string,
  endDate: string | null | undefined
): { dates: string[]; nights: number | null; endDateObj: Date | null } {
  parseCalendarDate(startDate, "startDate");
  assertNotPastDate(startDate, "startDate");
  assertWithinAdvanceLimit(startDate, "startDate");

  if (serviceType === "TOUR") {
    if (endDate) {
      throw new AppError(
        400,
        "INVALID_DATE",
        "Đặt tour chỉ sử dụng ngày khởi hành (startDate), không truyền ngày trả phòng (endDate).",
        [{ field: "endDate", message: "Không truyền endDate khi đặt TOUR." }],
        { reason: "UNEXPECTED_END_DATE" }
      );
    }
    return { dates: [startDate], nights: null, endDateObj: null };
  }

  if (!endDate) {
    throw new AppError(
      400,
      "INVALID_DATE",
      "Đặt phòng khách sạn bắt buộc phải cung cấp ngày trả phòng (endDate).",
      [{ field: "endDate", message: "Bắt buộc nhập ngày trả phòng cho khách sạn." }],
      { reason: "MISSING_END_DATE" }
    );
  }

  parseCalendarDate(endDate, "endDate");
  assertWithinAdvanceLimit(endDate, "endDate");

  const dates = expandHotelNightDates(startDate, endDate);
  return {
    dates,
    nights: dates.length,
    endDateObj: parseCalendarDate(endDate, "endDate"),
  };
}

export async function checkAvailability(input: AvailabilityCheckInput) {
  const option = await findOptionById(input.optionId);
  if (!option || !option.isActive || !option.service.isActive) {
    throw new AppError(
      404,
      "OPTION_NOT_FOUND",
      "Không tìm thấy phương án đặt hoặc dịch vụ đã ngừng cung cấp."
    );
  }

  const isTour = option.service.type === "TOUR";
  const bookingRules = parseOptionBookingRules(option.bookingRules);
  const { dates, nights } = resolveServiceDates(
    option.service.type,
    input.startDate,
    input.endDate
  );

  const policyMeta = {
    priceStatus: option.priceStatus,
    minGuests: option.minGuests,
    maxGuests: option.maxGuests,
    bookingRules,
  };

  if (option.unitPriceVnd === null || option.priceStatus === "UNVERIFIED") {
    return {
      available: false,
      reason: "PRICE_UNVERIFIED",
      message:
        "Hạng phòng này chưa có giá xác minh, vui lòng liên hệ khách sạn để nhận báo giá.",
      remainingQuantity: 0,
      maxBookableQuantity: 0,
      unitPriceVnd: null,
      nights,
      totalAmountVnd: null,
      isSimulated: true,
      policyNotices: [],
      addonEligible: null,
      ...policyMeta,
    };
  }

  const rows = await findAvailabilityByDates(option.id, dates);
  if (rows.length < dates.length) {
    return {
      available: false,
      reason: "SCHEDULE_NOT_OPEN",
      message: isTour
        ? `Ngày khởi hành ${formatDateVnIso(input.startDate)} không nằm trong lịch khởi hành của tour.`
        : "Một hoặc nhiều đêm trong khoảng ngày bạn chọn chưa mở lịch phòng.",
      remainingQuantity: 0,
      maxBookableQuantity: 0,
      unitPriceVnd: Number(option.unitPriceVnd),
      nights,
      totalAmountVnd: null,
      isSimulated: rows.some((r) => r.isSimulated),
      policyNotices: bookingRules?.childPricingNotice
        ? [bookingRules.childPricingNotice]
        : [],
      addonEligible: null,
      ...policyMeta,
    };
  }

  const remainingQuantity = Math.min(
    ...rows.map((r) => r.capacity - r.reservedCount)
  );
  const policy = evaluateGuestPolicy({
    serviceType: option.service.type,
    quantity: input.quantity,
    minGuests: option.minGuests,
    maxGuests: option.maxGuests,
    remainingQuantity,
    bookingRules,
  });

  const unitPriceVnd = Number(option.unitPriceVnd);
  const isSimulated = rows.some((r) => r.isSimulated);

  if (policy.violation) {
    return {
      available: false,
      reason: policy.violation.reason,
      message: policy.violation.message,
      remainingQuantity,
      maxBookableQuantity: policy.maxBookableQuantity,
      unitPriceVnd,
      nights,
      totalAmountVnd: null,
      isSimulated,
      policyNotices: policy.policyNotices,
      addonEligible: policy.addonEligible,
      ...policyMeta,
    };
  }

  const available = remainingQuantity >= input.quantity;
  const multiplier = nights ?? 1;
  const totalAmountVnd = unitPriceVnd * input.quantity * multiplier;

  const insufficientMessage = isTour
    ? `Không đủ chỗ tour cho ngày ${formatDateVnIso(input.startDate)} (còn lại ${remainingQuantity} chỗ, bạn chọn ${input.quantity} người lớn).`
    : `Không đủ phòng trống cho toàn bộ kỳ lưu trú (còn tối đa ${remainingQuantity} phòng, bạn chọn ${input.quantity} phòng).`;

  return {
    available,
    ...(available
      ? {}
      : {
          reason: "INSUFFICIENT_AVAILABILITY",
          message: insufficientMessage,
        }),
    remainingQuantity,
    maxBookableQuantity: policy.maxBookableQuantity,
    unitPriceVnd,
    nights,
    totalAmountVnd,
    isSimulated,
    policyNotices: policy.policyNotices,
    addonEligible: policy.addonEligible,
    ...policyMeta,
  };
}
