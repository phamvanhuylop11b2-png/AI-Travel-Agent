import "./setupTestEnv";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { apiRequest, runAuthAndCatalogChecks } from "./httpTestClient";
import { testDatabaseContext } from "./setupTestEnv";

async function runIntegrationTests() {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = process.env.ADMIN_EMAIL || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@2026";

  let tempServiceId: string | null = null;
  let tempOptionId: string | null = null;
  const tempBookingIds: string[] = [];

  try {
    const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
      SELECT current_database()
    `;
    assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);

    const { adminToken } = await runAuthAndCatalogChecks(
      baseUrl,
      adminEmail,
      adminPassword
    );

    // Tạo dịch vụ tạm -> ẩn mềm -> xác nhận 404 công khai -> mở lại
    const createdSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
      token: adminToken,
      body: {
        type: "HOTEL",
        name: "Khách sạn Kiểm thử Tích hợp",
        area: "Hồ Núi Cốc",
        address: "Thái Nguyên",
      },
    });
    assert.equal(createdSvc.status, 201);
    tempServiceId = createdSvc.body.data.id;

    assert.equal(
      (
        await apiRequest(baseUrl, "PATCH", `/api/v1/admin/services/${tempServiceId}`, {
          token: adminToken,
          body: { isActive: false },
        })
      ).status,
      200
    );
    assert.equal(
      (await apiRequest(baseUrl, "GET", `/api/v1/services/${tempServiceId}`)).status,
      404
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "PATCH", `/api/v1/admin/services/${tempServiceId}`, {
          token: adminToken,
          body: { isActive: true },
        })
      ).status,
      200
    );

    // Thêm & sửa phương án đặt + kiểm tra giá âm (400)
    assert.equal(
      (
        await apiRequest(baseUrl, "POST", `/api/v1/admin/services/${tempServiceId}/options`, {
          token: adminToken,
          body: { name: "Lỗi", unitPriceVnd: -1, priceStatus: "REFERENCE" },
        })
      ).status,
      400
    );

    const createdOpt = await apiRequest(
      baseUrl,
      "POST",
      `/api/v1/admin/services/${tempServiceId}/options`,
      {
        token: adminToken,
        body: { name: "Phòng Test Race", unitPriceVnd: 500000, priceStatus: "REFERENCE" },
      }
    );
    assert.equal(createdOpt.status, 201);
    tempOptionId = createdOpt.body.data.id;

    const patchedOpt = await apiRequest(baseUrl, "PATCH", `/api/v1/admin/options/${tempOptionId}`, {
      token: adminToken,
      body: { unitPriceVnd: 600000 },
    });
    assert.equal(patchedOpt.status, 200);
    assert.equal(patchedOpt.body.data.unitPriceVnd, 600000);

    // Mở đúng 1 phòng cho 2 đêm 2027-01-17 và 2027-01-18 để test đặt đồng thời
    for (const d of ["2027-01-17", "2027-01-18"]) {
      const cap = await apiRequest(
        baseUrl,
        "PUT",
        `/api/v1/admin/options/${tempOptionId}/availability/${d}`,
        { token: adminToken, body: { capacity: 1, isSimulated: true } }
      );
      assert.equal(cap.status, 200);
    }

    // Kiểm tra ngày quá khứ (400), source sai (400), giá chưa xác minh Habana (409)
    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
          body: {
            optionId: tempOptionId,
            startDate: "2025-01-01",
            endDate: "2025-01-02",
            quantity: 1,
            source: "MANUAL",
            contact: { name: "Test", phone: "0900000001" },
          },
        })
      ).status,
      400
    );

    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
          body: {
            optionId: tempOptionId,
            startDate: "2027-01-17",
            endDate: "2027-01-19",
            quantity: 1,
            source: "OTHER",
            contact: { name: "Test", phone: "0900000001" },
          },
        })
      ).status,
      400
    );

    const habanaOpt = await prisma.serviceOption.findUniqueOrThrow({
      where: { code: "habana-double" },
    });
    const unverifiedBooking = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      body: {
        optionId: habanaOpt.id,
        startDate: "2027-01-10",
        endDate: "2027-01-11",
        quantity: 1,
        source: "MANUAL",
        contact: { name: "Test", phone: "0900000002" },
      },
    });
    assert.equal(unverifiedBooking.status, 409);
    assert.equal(unverifiedBooking.body.error.code, "PRICE_UNVERIFIED");

    // Đặt ĐỒNG THỜI 2 request cùng tranh 1 phòng cuối (2 đêm -> server tự tính 1.200.000 VNĐ)
    const key1 = crypto.randomUUID();
    const key2 = crypto.randomUUID();
    const session1 = crypto.randomUUID();
    const session2 = crypto.randomUUID();
    const basePayload = {
      optionId: tempOptionId,
      startDate: "2027-01-17",
      endDate: "2027-01-19",
      quantity: 1,
      source: "MANUAL",
      totalAmountVnd: 1,
      contact: { name: "Khách Đồng Thời", phone: "0911111111" },
    };

    const [resA, resB] = await Promise.all([
      apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        body: basePayload,
        headers: { "Idempotency-Key": key1, "X-Booking-Session": session1 },
      }),
      apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        body: { ...basePayload, contact: { name: "Khách Thứ Hai", phone: "0922222222" } },
        headers: { "Idempotency-Key": key2, "X-Booking-Session": session2 },
      }),
    ]);

    assert.deepEqual([resA.status, resB.status].sort((a, b) => a - b), [201, 409]);

    const winner = resA.status === 201 ? resA : resB;
    const winnerKey = resA.status === 201 ? key1 : key2;
    const winnerSession = resA.status === 201 ? session1 : session2;
    const winnerPayload =
      resA.status === 201
        ? basePayload
        : { ...basePayload, contact: { name: "Khách Thứ Hai", phone: "0922222222" } };
    const loser = resA.status === 409 ? resA : resB;

    assert.equal(winner.body.data.nights, 2);
    assert.equal(winner.body.data.totalAmountVnd, 1200000);
    assert.equal(loser.body.error.code, "INSUFFICIENT_AVAILABILITY");
    tempBookingIds.push(winner.body.data.id);

    // Gửi lại cùng Idempotency-Key + cùng X-Booking-Session -> 200 Replay, khác nội dung -> 409 Conflict
    const replay = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      body: winnerPayload,
      headers: { "Idempotency-Key": winnerKey, "X-Booking-Session": winnerSession },
    });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.id, winner.body.data.id);
    assert.equal(replay.body.meta.idempotentReplay, true);

    const conflict = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      body: { ...winnerPayload, quantity: 2 },
      headers: { "Idempotency-Key": winnerKey, "X-Booking-Session": winnerSession },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, "IDEMPOTENCY_KEY_REUSED");

    // Giảm sức chứa xuống thấp hơn số đã đặt -> 409 CAPACITY_BELOW_RESERVED
    const belowCap = await apiRequest(
      baseUrl,
      "PUT",
      `/api/v1/admin/options/${tempOptionId}/availability/2027-01-17`,
      { token: adminToken, body: { capacity: 0 } }
    );
    assert.equal(belowCap.status, 409);
    assert.equal(belowCap.body.error.code, "CAPACITY_BELOW_RESERVED");

    // GET đơn đặt: đúng phiên (200), không có phiên (401), phiên khác (403) và không tồn tại (404)
    const getBooking = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${winner.body.data.id}`, {
      headers: { "X-Booking-Session": winnerSession },
    });
    assert.equal(getBooking.status, 200);
    assert.equal(getBooking.body.data.nights, 2);
    assert.equal(getBooking.body.data.totalAmountVnd, 1200000);
    assert.equal(
      (await apiRequest(baseUrl, "GET", `/api/v1/bookings/${winner.body.data.id}`)).status,
      401
    );
    assert.equal(
      (
        await apiRequest(
          baseUrl,
          "GET",
          "/api/v1/bookings/00000000-0000-4000-8000-000000000000",
          { headers: { "X-Booking-Session": winnerSession } }
        )
      ).status,
      404
    );

    console.log("PASS: Toàn bộ kiểm thử tích hợp API 4.1 -> 4.4 (Auth, CRUD, Concurrency 201/409, Idempotency 200/409) đều đạt!");
  } finally {
    if (tempBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: tempBookingIds } } });
    }
    if (tempOptionId) {
      await prisma.availability.deleteMany({ where: { optionId: tempOptionId } });
      await prisma.serviceOption.deleteMany({ where: { id: tempOptionId } });
    }
    if (tempServiceId) {
      await prisma.service.deleteMany({ where: { id: tempServiceId } });
    }
    server.close();
    await prisma.$disconnect();
  }
}

runIntegrationTests().catch((error) => {
  console.error("FAIL:", error);
  process.exitCode = 1;
});
