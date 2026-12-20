import { AppError } from "./appError";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STAY_NIGHTS = 60;

export function getTodayVietnamIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function parseCalendarDate(dateStr: string, fieldName: string): Date {
  if (!ISO_DATE_PATTERN.test(dateStr)) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      `Trường ${fieldName} phải có định dạng YYYY-MM-DD.`,
      [{ field: fieldName, message: "Định dạng ngày phải là YYYY-MM-DD." }]
    );
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  const isExactMatch =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;

  if (!isExactMatch) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      `Ngày '${dateStr}' tại trường ${fieldName} không tồn tại trên lịch.`,
      [{ field: fieldName, message: "Ngày không hợp lệ." }]
    );
  }

  return parsed;
}

export function assertNotPastDate(dateStr: string, fieldName: string): void {
  const todayIso = getTodayVietnamIso();
  if (dateStr < todayIso) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      `Ngày đặt (${dateStr}) không được nằm ở quá khứ (hôm nay là ${todayIso}).`,
      [{ field: fieldName, message: "Không được chọn ngày trong quá khứ." }]
    );
  }
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Sinh danh sách từng đêm lưu trú [startDate, endDate) cho khách sạn.
 */
export function expandHotelNightDates(
  startDateStr: string,
  endDateStr: string
): string[] {
  const start = parseCalendarDate(startDateStr, "startDate");
  const end = parseCalendarDate(endDateStr, "endDate");

  const diffDays = Math.round(
    (end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (diffDays <= 0) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Ngày trả phòng (endDate) phải lớn hơn ngày nhận phòng (startDate).",
      [{ field: "endDate", message: "Ngày trả phòng phải sau ngày nhận phòng." }]
    );
  }

  if (diffDays > MAX_STAY_NIGHTS) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      `Số đêm lưu trú tối đa cho một đơn là ${MAX_STAY_NIGHTS} đêm.`,
      [{ field: "endDate", message: `Không vượt quá ${MAX_STAY_NIGHTS} đêm.` }]
    );
  }

  const dates: string[] = [];
  for (let offset = 0; offset < diffDays; offset += 1) {
    const d = new Date(start.getTime() + offset * 24 * 60 * 60 * 1000);
    dates.push(formatIsoDate(d));
  }
  return dates;
}

