import { prisma } from "../config/prisma";
import { getTodayVietnamIso } from "../utils/dateRange";
import {
  buildRollingAvailability,
  ROLLING_AVAILABILITY_DAYS,
  type OptionScheduleTarget,
} from "../utils/rollingAvailabilityBuilder";

export interface RollingAvailabilitySyncResult {
  startDateIso: string;
  endDateIso: string;
  eligibleOptionCount: number;
  insertedCount: number;
}

/**
 * Bổ sung lịch mô phỏng 30 ngày còn thiếu tính từ baseDateIso (mặc định hôm nay theo Asia/Ho_Chi_Minh).
 * - Chỉ áp dụng cho phương án đang hoạt động (option.isActive = true, service.isActive = true)
 *   và được phép sinh lịch mô phỏng (đã có ít nhất 1 dòng isSimulated = true).
 * - Tuyệt đối không tạo lịch cho dịch vụ đã ẩn (VD: khách sạn Postman).
 * - Dùng skipDuplicates để không bao giờ ghi đè reserved_count hay tạo dữ liệu trùng.
 */
export async function ensureRollingAvailability(
  baseDateIso: string = getTodayVietnamIso(),
  days: number = ROLLING_AVAILABILITY_DAYS
): Promise<RollingAvailabilitySyncResult> {
  const activeOptions = await prisma.serviceOption.findMany({
    where: {
      isActive: true,
      service: { isActive: true },
      availability: { some: { isSimulated: true } },
    },
    include: {
      service: { select: { type: true } },
    },
    orderBy: [{ service: { type: "asc" } }, { code: "asc" }],
  });

  const targets: OptionScheduleTarget[] = activeOptions.map((opt) => ({
    id: opt.id,
    code: opt.code,
    serviceType: opt.service.type === "TOUR" ? "TOUR" : "HOTEL",
  }));

  const { startDateIso, endDateIso, records } = buildRollingAvailability(
    targets,
    days,
    baseDateIso
  );

  if (records.length === 0) {
    return {
      startDateIso,
      endDateIso,
      eligibleOptionCount: 0,
      insertedCount: 0,
    };
  }

  const inserted = await prisma.availability.createMany({
    data: records,
    skipDuplicates: true,
  });

  return {
    startDateIso,
    endDateIso,
    eligibleOptionCount: targets.length,
    insertedCount: inserted.count,
  };
}

