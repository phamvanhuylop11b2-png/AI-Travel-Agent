import "./setupTestEnv";
import { testDatabaseContext } from "./setupTestEnv";

const testPort = Number(process.env.TEST_PORT || 5001);

async function startTestServer() {
  const { createApp } = await import("../src/app");
  const { checkDatabaseConnection } = await import("../src/config/prisma");

  await checkDatabaseConnection();
  const app = createApp();
  app.listen(testPort, () => {
    console.log(
      `[TEST SERVER] Đang chạy tại http://localhost:${testPort} (CSDL kiểm thử: ${testDatabaseContext.testDbName})`
    );
  });
}

startTestServer().catch((error) => {
  console.error("Không thể khởi động TEST SERVER:", error);
  process.exit(1);
});

