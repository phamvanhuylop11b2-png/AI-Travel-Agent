import "./setupTestEnv";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { runCancelSnapshotAndRaceChecks } from "./booking72CancelAndRaceChecks";
import {
  runHotelPriceAndSourceChecks,
  type Booking72SharedIds,
} from "./booking72HotelPriceChecks";
import { runLookupAndRateLimitChecks } from "./booking72LookupChecks";
import { runFirstBookingNoSessionRecoveryCheck } from "./booking72RaceChecks";
import { apiRequest } from "./httpTestClient";
import { testDatabaseContext } from "./setupTestEnv";

async function runStage72BookingTests() {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = process.env.ADMIN_EMAIL || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@2026";
  const customerEmail = "customer@travelai.local";
  const customerPassword =
    process.env.SEED_CUSTOMER_PASSWORD?.trim() || adminPassword;

  const cleanup: Booking72SharedIds = {
    tempServiceIds: [],
    tempOptionIds: [],
    tempBookingIds: [],
  };

  try {
    const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
      SELECT current_database()
    `;
    assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);

    const adminLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: adminEmail, password: adminPassword },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken: string = adminLogin.body.data.accessToken;

    const customerLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: customerEmail, password: customerPassword },
    });
    assert.equal(customerLogin.status, 200);
    const customerToken: string = customerLogin.body.data.accessToken;

    await runHotelPriceAndSourceChecks(baseUrl, adminToken, cleanup);
    console.log(
      "PASS 7.2.a & Mục 8: Tổ hợp phòng x đêm (1x1, 1x2, 2x2, 3x1, 3x5, biên 60/61 đêm), không trừ ngày trả phòng, thiếu/hết đêm giữa & khóa source=MANUAL đạt!"
    );

    await runCancelSnapshotAndRaceChecks(
      baseUrl,
      adminToken,
      customerToken,
      cleanup
    );
    console.log(
      "PASS 7.2.c, 7.2.d & 7.2.e: Hủy đơn ADMIN hoàn chỗ (phòng nhiều đêm & tour), chống hủy lặp/song song, rollback lỗi lịch, bất biến snapshot giá, tranh chấp ngày giao nhau & đặt+hủy đồng thời đạt!"
    );

    await runLookupAndRateLimitChecks(
      baseUrl,
      adminToken,
      customerToken,
      cleanup
    );
    await runFirstBookingNoSessionRecoveryCheck(baseUrl, adminToken, cleanup);
    console.log(
      "PASS 7.2.f, 7.2.g & Bước D (Phiên lần đầu): Tra cứu chỉ đọc, chặn xác thực SĐT, khôi phục khi khách chưa có X-Booking-Session bị mất phản hồi (0 đơn trùng, 0 trừ tồn lặp) & rate limit 429 đạt!"
    );
  } finally {
    if (cleanup.tempBookingIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { id: { in: cleanup.tempBookingIds } },
      });
    }
    if (cleanup.tempOptionIds.length > 0) {
      await prisma.booking.deleteMany({
        where: { optionId: { in: cleanup.tempOptionIds } },
      });
      await prisma.availability.deleteMany({
        where: { optionId: { in: cleanup.tempOptionIds } },
      });
      await prisma.serviceOption.deleteMany({
        where: { id: { in: cleanup.tempOptionIds } },
      });
    }
    if (cleanup.tempServiceIds.length > 0) {
      await prisma.service.deleteMany({
        where: { id: { in: cleanup.tempServiceIds } },
      });
    }
    server.close();
    await prisma.$disconnect();
  }
}

runStage72BookingTests().catch((error) => {
  console.error("FAIL 7.2:", error);
  process.exitCode = 1;
});
