import { createApp } from "./app";
import { env } from "./config/env";
import { checkDatabaseConnection, prisma } from "./config/prisma";

const app = createApp();

async function bootstrap() {
  try {
    await checkDatabaseConnection();
    console.log("[Database] Kết nối PostgreSQL thành công.");
  } catch (error) {
    console.error("[Database] Không thể kết nối PostgreSQL:", error);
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
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void bootstrap();

