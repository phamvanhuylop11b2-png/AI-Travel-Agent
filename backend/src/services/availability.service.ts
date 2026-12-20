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
  const { dates, nights } = resolveServiceDates(
    option.service.type,
    input.startDate,
    input.endDate
  );

  if (option.unitPriceVnd === null || option.priceStatus === "UNVERIFIED") {
    return {
      available: false,
      reason: "PRICE_UNVERIFIED",
      message: "Hạng phòng này chưa có giá xác minh, vui lòng liên hệ khách sạn.",
      remainingQuantity: 0,
      unitPriceVnd: null,
      nights,
      totalAmountVnd: null,
      isSimulated: true,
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
      unitPriceVnd: Number(option.unitPriceVnd),
      nights,
      totalAmountVnd: null,
      isSimulated: rows.some((r) => r.isSimulated),
    };
  }

  const remainingQuantity = Math.min(
    ...rows.map((r) => r.capacity - r.reservedCount)
  );
  const available = remainingQuantity >= input.quantity;
  const unitPriceVnd = Number(option.unitPriceVnd);
  const multiplier = nights ?? 1;
  const totalAmountVnd = unitPriceVnd * input.quantity * multiplier;

  const insufficientMessage = isTour
    ? `Không đủ chỗ tour cho ngày ${formatDateVnIso(input.startDate)} (còn lại ${remainingQuantity} chỗ, bạn chọn ${input.quantity} người).`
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
    unitPriceVnd,
    nights,
    totalAmountVnd,
    isSimulated: rows.some((r) => r.isSimulated),
  };
}
