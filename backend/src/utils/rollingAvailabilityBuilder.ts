import { addDaysIso, getTodayVietnamIso } from "./dateRange";

export interface BuiltAvailabilityRecord {
  optionId: string;
  serviceDate: Date;
  capacity: number;
  reservedCount: number;
  isSimulated: boolean;
  note: string;
}

export interface OptionScheduleTarget {
  id: string;
  code: string;
  serviceType: "HOTEL" | "TOUR";
}

export const ROLLING_AVAILABILITY_DAYS = 30;

function computeHotelReserved(optionIndex: number, dayOffset: number): number {
  const capacity = 5;
  const remaining = (optionIndex + dayOffset + 1) % 6;
  return capacity - Math.min(capacity, remaining);
}

function computeTourReserved(optionIndex: number, dayOffset: number): number {
  const capacity = 60;
  if (dayOffset === 0) return 0;
  if (dayOffset === 1) return capacity;
  if (dayOffset === 2) return 18;
  const pattern = [0, 6, 12, 18, 24, 60, 0, 10];
  return pattern[(dayOffset + optionIndex) % pattern.length];
}

/**
 * Sinh đúng N ngày lịch mô phỏng liên tiếp bắt đầu từ baseDateIso (mặc định hôm nay theo Asia/Ho_Chi_Minh).
 * Không sinh ngày quá khứ và luôn giữ 0 <= reservedCount <= capacity.
 */
export function buildRollingAvailability(
  options: OptionScheduleTarget[],
  days: number = ROLLING_AVAILABILITY_DAYS,
  baseDateIso: string = getTodayVietnamIso()
): {
  startDateIso: string;
  endDateIso: string;
  records: BuiltAvailabilityRecord[];
} {
  const startDateIso = baseDateIso;
  const endDateIso = addDaysIso(startDateIso, days - 1);
  const records: BuiltAvailabilityRecord[] = [];

  options.forEach((opt, optIdx) => {
    const isTour = opt.serviceType === "TOUR";
    const capacity = isTour ? 60 : 5;

    for (let offset = 0; offset < days; offset += 1) {
      const isoDate = addDaysIso(startDateIso, offset);
      const reservedCount = isTour
        ? computeTourReserved(optIdx, offset)
        : computeHotelReserved(optIdx, offset);

      records.push({
        optionId: opt.id,
        serviceDate: new Date(`${isoDate}T00:00:00.000Z`),
        capacity,
        reservedCount,
        isSimulated: true,
        note: `Lịch mô phỏng 30 ngày động (${startDateIso} → ${endDateIso}, Asia/Ho_Chi_Minh)`,
      });
    }
  });

  return { startDateIso, endDateIso, records };
}

