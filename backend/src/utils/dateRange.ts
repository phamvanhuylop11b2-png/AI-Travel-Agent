import { env } from "../config/env";
import { AppError } from "./appError";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_STAY_NIGHTS = 60;

export function getTodayVietnamIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatDateVnIso(isoDate: string): string {
  if (!ISO_DATE_PATTERN.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDate(utc);
}

export function getMaxBookingDateIso(): string {
  return addDaysIso(getTodayVietnamIso(), env.MAX_ADVANCE_BOOKING_DAYS);
}

export function parseCalendarDate(dateStr: string, fieldName: string): Date {
  if (!ISO_DATE_PATTERN.test(dateStr)) {
    throw new AppError(
      400,
      "INVALID_DATE",
      `Ngày tại trường ${fieldName} sai định dạng (yêu cầu YYYY-MM-DD).`,
      [{ field: fieldName, message: "Định dạng ngày phải là YYYY-MM-DD." }],
      { reason: "INVALID_FORMAT", field: fieldName }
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
      "INVALID_DATE",
      `Ngày '${dateStr}' không tồn tại trên lịch.`,
      [{ field: fieldName, message: "Ngày không hợp lệ trên lịch." }],
      { reason: "NON_EXISTENT_DATE", field: fieldName }
    );
  }

  return parsed;
}

export function assertNotPastDate(dateStr: string, fieldName: string): void {
  const todayIso = getTodayVietnamIso();
  if (dateStr < todayIso) {
    throw new AppError(
      400,
      "INVALID_DATE",
      `Ngày đặt (${formatDateVnIso(dateStr)}) không được nằm ở quá khứ (hôm nay là ${formatDateVnIso(todayIso)}).`,
      [{ field: fieldName, message: "Không được chọn ngày trong quá khứ." }],
      { reason: "PAST_DATE", today: todayIso }
    );
  }
}

export function assertWithinAdvanceLimit(
  dateStr: string,
  fieldName: string
): void {
  const maxDateIso = getMaxBookingDateIso();
  if (dateStr > maxDateIso) {
    throw new AppError(
      400,
      "INVALID_DATE",
      `Ngày đặt (${formatDateVnIso(dateStr)}) vượt quá giới hạn đặt trước tối đa ${env.MAX_ADVANCE_BOOKING_DAYS} ngày (muộn nhất đến ${formatDateVnIso(maxDateIso)}).`,
      [
        {
          field: fieldName,
          message: `Chỉ hỗ trợ đặt trước tối đa ${env.MAX_ADVANCE_BOOKING_DAYS} ngày.`,
        },
      ],
      {
        reason: "EXCEEDS_ADVANCE_LIMIT",
        maxAdvanceDays: env.MAX_ADVANCE_BOOKING_DAYS,
        maxDate: maxDateIso,
      }
    );
  }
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
      "INVALID_DATE",
      "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm.",
      [{ field: "endDate", message: "Ngày trả phòng phải sau ngày nhận phòng." }],
      { reason: "END_BEFORE_START" }
    );
  }

  if (diffDays > MAX_STAY_NIGHTS) {
    throw new AppError(
      400,
      "INVALID_DATE",
      `Số đêm lưu trú tối đa cho một đơn là ${MAX_STAY_NIGHTS} đêm.`,
      [{ field: "endDate", message: `Không vượt quá ${MAX_STAY_NIGHTS} đêm.` }],
      { reason: "EXCEEDS_MAX_NIGHTS", maxNights: MAX_STAY_NIGHTS }
    );
  }

  const dates: string[] = [];
  for (let offset = 0; offset < diffDays; offset += 1) {
    const d = new Date(start.getTime() + offset * 24 * 60 * 60 * 1000);
    dates.push(formatIsoDate(d));
  }
  return dates;
}
