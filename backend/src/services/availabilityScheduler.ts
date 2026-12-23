import { ensureRollingAvailability } from "./rollingAvailability.service";

const VIETNAM_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAILY_RUN_HOUR = 0;
const DAILY_RUN_MINUTE = 5;

/**
 * Tính số mili-giây còn lại tới mốc 00:05:00 gần nhất theo múi giờ Asia/Ho_Chi_Minh (UTC+7 cố định).
 */
export function computeMsUntilNextDailyRunVietnam(
  now: Date = new Date()
): number {
  const vnNow = new Date(now.getTime() + VIETNAM_UTC_OFFSET_MS);
  const nextRunVn = new Date(
    Date.UTC(
      vnNow.getUTCFullYear(),
      vnNow.getUTCMonth(),
      vnNow.getUTCDate(),
      DAILY_RUN_HOUR,
      DAILY_RUN_MINUTE,
      0,
      0
    )
  );

  if (nextRunVn.getTime() <= vnNow.getTime()) {
    nextRunVn.setUTCDate(nextRunVn.getUTCDate() + 1);
  }

  return Math.max(1000, nextRunVn.getTime() - vnNow.getTime());
}

/**
 * Tác vụ định kỳ chạy hằng ngày lúc 00:05 (Asia/Ho_Chi_Minh) để bổ sung ngày thứ 30 còn thiếu.
 * Trả về hàm dừng timer gọn gàng khi server shutdown.
 */
export function startDailyAvailabilityScheduler(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const scheduleNext = () => {
    if (stopped) return;
    const delayMs = computeMsUntilNextDailyRunVietnam();
    const nextRunDate = new Date(Date.now() + delayMs);
    console.log(
      `[Schedule] Tác vụ bổ sung lịch 30 ngày hẹn chạy tiếp lúc 00:05 Asia/Ho_Chi_Minh (sau ${Math.round(delayMs / 60000)} phút, UTC: ${nextRunDate.toISOString()}).`
    );

    timer = setTimeout(async () => {
      if (stopped) return;
      try {
        const result = await ensureRollingAvailability();
        console.log(
          `[Schedule 00:05] Đồng bộ lịch 30 ngày (${result.startDateIso} → ${result.endDateIso}): ${result.eligibleOptionCount} phương án, thêm mới ${result.insertedCount} dòng.`
        );
      } catch (error) {
        console.error("[Schedule 00:05] Lỗi đồng bộ lịch 30 ngày:", error);
      } finally {
        scheduleNext();
      }
    }, delayMs);

    if (typeof timer.unref === "function") {
      timer.unref();
    }
  };

  scheduleNext();

  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

