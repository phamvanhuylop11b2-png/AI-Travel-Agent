import { env } from "../config/env";
import { prisma } from "../config/prisma";
import {
  decrementReservedCountTx,
  lockAvailabilityRowsTx,
  lockOptionWithServiceTx,
} from "../repositories/availability.repository";
import {
  lockBookingByIdTx,
  updateBookingStatusTx,
} from "../repositories/booking.repository";
import { AppError } from "../utils/appError";
import {
  expandHotelNightDates,
  formatDateVnIso,
  formatIsoDate,
  getTodayVietnamIso,
} from "../utils/dateRange";
import { serializeBooking } from "../utils/jsonFormat";
import { runWithDeadlockRetry } from "../utils/txRetry";

function resolveCancellationDates(
  serviceType: string,
  startIso: string,
  endDate: Date | null
): string[] {
  if (serviceType === "TOUR") {
    return [startIso];
  }

  if (!endDate) {
    throw new AppError(
      409,
      "AVAILABILITY_RESTORE_FAILED",
      "Đơn đặt phòng thiếu ngày trả phòng nên không thể xác định các đêm cần hoàn trả."
    );
  }

  // Khách sạn chỉ hoàn trả từng đêm [startDate, endDate), không bao gồm ngày trả phòng
  return expandHotelNightDates(startIso, formatIsoDate(endDate));
}

export async function cancelAdminBooking(bookingId: string) {
  return runWithDeadlockRetry(
    () =>
      prisma.$transaction(
        async (tx) => {
          const lockedBooking = await lockBookingByIdTx(tx, bookingId);
          if (!lockedBooking) {
            throw new AppError(
              404,
              "BOOKING_NOT_FOUND",
              "Không tìm thấy đơn đặt dịch vụ cần hủy."
            );
          }

          if (lockedBooking.status === "CANCELLED") {
            throw new AppError(
              409,
              "BOOKING_ALREADY_CANCELLED",
              "Đơn đặt dịch vụ này đã được hủy trước đó, không thể hủy lại.",
              undefined,
              { bookingId: lockedBooking.id, status: lockedBooking.status }
            );
          }

          if (lockedBooking.status !== "CONFIRMED") {
            throw new AppError(
              409,
              "BOOKING_STATUS_INVALID",
              "Chỉ cho phép hủy các đơn đang ở trạng thái đã xác nhận (CONFIRMED).",
              undefined,
              { bookingId: lockedBooking.id, status: lockedBooking.status }
            );
          }

          const todayVn = getTodayVietnamIso();
          const startIso = formatIsoDate(lockedBooking.start_date);
          if (todayVn >= startIso) {
            throw new AppError(
              409,
              "BOOKING_ALREADY_STARTED",
              `Không thể hủy đơn vì đã đến hoặc qua ngày ${
                lockedBooking.service_type === "TOUR"
                  ? "khởi hành"
                  : "nhận phòng"
              } (${formatDateVnIso(startIso)} theo giờ Việt Nam).`,
              undefined,
              {
                bookingId: lockedBooking.id,
                startDate: startIso,
                todayVietnam: todayVn,
              }
            );
          }

          const datesToRestore = resolveCancellationDates(
            lockedBooking.service_type,
            startIso,
            lockedBooking.end_date
          );

          // Khóa cùng thứ tự (service_options -> availability ASC) với luồng tạo đơn để chống deadlock
          const lockedOption = await lockOptionWithServiceTx(
            tx,
            lockedBooking.option_id
          );
          if (!lockedOption) {
            throw new AppError(
              409,
              "AVAILABILITY_RESTORE_FAILED",
              "Không tìm thấy phương án dịch vụ liên kết với đơn đặt để hoàn trả tồn chỗ."
            );
          }

          const lockedAvailability = await lockAvailabilityRowsTx(
            tx,
            lockedBooking.option_id,
            datesToRestore
          );

          if (lockedAvailability.length !== datesToRestore.length) {
            throw new AppError(
              409,
              "AVAILABILITY_RESTORE_FAILED",
              "Thiếu dòng lịch tồn chỗ tương ứng với đơn đặt; giao dịch hủy đã được hoàn tác toàn bộ."
            );
          }

          const invalidRow = lockedAvailability.find(
            (row) => row.reserved_count < lockedBooking.quantity
          );
          if (invalidRow) {
            throw new AppError(
              409,
              "AVAILABILITY_RESTORE_FAILED",
              `Số lượng đã đặt tại ngày ${formatDateVnIso(
                formatIsoDate(invalidRow.service_date)
              )} nhỏ hơn số lượng cần hoàn trả; giao dịch hủy đã được hoàn tác để tránh tồn âm.`
            );
          }

          const updatedRows = await decrementReservedCountTx(
            tx,
            lockedBooking.option_id,
            datesToRestore,
            lockedBooking.quantity
          );
          if (updatedRows !== datesToRestore.length) {
            throw new AppError(
              409,
              "AVAILABILITY_RESTORE_FAILED",
              "Không thể hoàn trả đầy đủ số chỗ cho tất cả các ngày liên quan; giao dịch đã được hoàn tác."
            );
          }

          // Chỉ chuyển trạng thái sang CANCELLED; giữ nguyên đơn giá, tổng tiền và bản ghi lịch sử
          const cancelled = await updateBookingStatusTx(
            tx,
            lockedBooking.id,
            "CANCELLED"
          );

          return {
            booking: serializeBooking(cancelled),
            restoredDates: datesToRestore,
            restoredQuantity: lockedBooking.quantity,
          };
        },
        { maxWait: 15000, timeout: 15000 }
      ),
    env.BOOKING_TX_MAX_RETRIES
  );
}

