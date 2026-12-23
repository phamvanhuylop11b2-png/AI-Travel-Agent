import { createApp } from "./app";
import { env } from "./config/env";
import { checkDatabaseConnection, prisma } from "./config/prisma";
import { startDailyAvailabilityScheduler } from "./services/availabilityScheduler";
import { ensureRollingAvailability } from "./services/rollingAvailability.service";

const app = createApp();

async function bootstrap() {
  let stopAvailabilityScheduler: (() => void) | null = null;

  try {
    await checkDatabaseConnection();
    console.log("[Database] Kết nối PostgreSQL thành công.");

    const syncResult = await ensureRollingAvailability();
    console.log(
      `[Schedule Startup] Lịch mô phỏng 30 ngày (${syncResult.startDateIso} → ${syncResult.endDateIso}): ${syncResult.eligibleOptionCount} phương án hợp lệ, bổ sung ${syncResult.insertedCount} dòng còn thiếu.`
    );
    stopAvailabilityScheduler = startDailyAvailabilityScheduler();
  } catch (error) {
    console.error("[Database] Không thể kết nối hoặc đồng bộ lịch:", error);
  }

  const server = app.listen(env.PORT, () => {
    console.log(
      `[Server] Backend đang chạy tại http://localhost:${env.PORT} (${env.NODE_ENV})`
    );
    console.log(
      `[Health] Kiểm tra trạng thái tại http://localhost:${env.PORT}/api/v1/health`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`\n[Server] Nhận tín hiệu ${signal}, đang đóng kết nối...`);
    stopAvailabilityScheduler?.();
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void bootstrap();
