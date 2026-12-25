import "./setupTestEnv";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { apiRequest } from "./httpTestClient";
import { testDatabaseContext } from "./setupTestEnv";
import { runTourGuestBoundaryChecks } from "./tourGuestBoundaryChecks";

async function runTourBookingTests() {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = process.env.ADMIN_EMAIL || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@2026";

  const tempTourIds: string[] = [];
  const tempOptionIds: string[] = [];
  const tempBookingIds: string[] = [];

  try {
    const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
      SELECT current_database()
    `;
    assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);
    // 1. Kiểm tra chi tiết tour thật (hvg) trả về scheduleDates mà không ảnh hưởng hotel
    const hvgService = await prisma.service.findUniqueOrThrow({
      where: { code: "hvg" },
      include: { options: true },
    });
    const detailRes = await apiRequest(baseUrl, "GET", `/api/v1/services/${hvgService.id}`);
    assert.equal(detailRes.status, 200);
    assert.ok(
      Array.isArray(detailRes.body.data.options[0].scheduleDates) &&
        detailRes.body.data.options[0].scheduleDates.length > 0,
      "GET /services/:id cho TOUR phải trả về danh sách ngày khởi hành scheduleDates"
    );

    // Xác nhận hotel không bị ảnh hưởng cấu trúc 6.1
    const hotelService = await prisma.service.findUniqueOrThrow({
      where: { code: "dulichcongdoan" },
    });
    const hotelDetail = await apiRequest(baseUrl, "GET", `/api/v1/services/${hotelService.id}`);
    assert.equal(hotelDetail.status, 200);
    assert.equal(hotelDetail.body.data.options[0].scheduleDates, undefined);

    // 2. Tạo tour tạm có lịch 2 ngày: ngày 1 còn 5 chỗ, ngày 2 hết chỗ (0 chỗ)
    const loginRes = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: adminEmail, password: adminPassword },
    });
    const adminToken: string = loginRes.body.data.accessToken;

    const createdTour = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
      token: adminToken,
      body: {
        type: "TOUR",
        name: "Tour Kiểm Thử 6.2",
        area: "Hồ Núi Cốc",
        durationDays: 1,
        description: "Tour tạm kiểm thử tự động mục 6.2.",
      },
    });
    assert.equal(createdTour.status, 201);
    const tempTourId: string = createdTour.body.data.id;
    tempTourIds.push(tempTourId);

    const createdOpt = await apiRequest(
      baseUrl,
      "POST",
      `/api/v1/admin/services/${tempTourId}/options`,
      {
        token: adminToken,
        body: {
          name: "Suất tiêu chuẩn 1 ngày",
          unitPriceVnd: 580000,
          priceStatus: "REFERENCE",
        },
      }
    );
    assert.equal(createdOpt.status, 201);
    const tempOptionId: string = createdOpt.body.data.id;
    tempOptionIds.push(tempOptionId);

    assert.equal(
      (
        await apiRequest(
          baseUrl,
          "PUT",
          `/api/v1/admin/options/${tempOptionId}/availability/2027-01-16`,
          { token: adminToken, body: { capacity: 5, isSimulated: true } }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await apiRequest(
          baseUrl,
          "PUT",
          `/api/v1/admin/options/${tempOptionId}/availability/2027-01-17`,
          { token: adminToken, body: { capacity: 0, isSimulated: true } }
        )
      ).status,
      200
    );

    // 3. Kiểm tra chỗ còn (3 người x 580.000 = 1.740.000) và hết chỗ (0 chỗ)
    const availOk = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: tempOptionId, startDate: "2027-01-16", quantity: 3 },
    });
    assert.equal(availOk.status, 200);
    assert.equal(availOk.body.data.available, true);
    assert.equal(availOk.body.data.remainingQuantity, 5);
    assert.equal(availOk.body.data.nights, null);
    assert.equal(availOk.body.data.totalAmountVnd, 1740000);

    const availSoldOut = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: tempOptionId, startDate: "2027-01-17", quantity: 1 },
    });
    assert.equal(availSoldOut.status, 200);
    assert.equal(availSoldOut.body.data.available, false);
    assert.equal(availSoldOut.body.data.reason, "INSUFFICIENT_AVAILABILITY");

    // 4. Reject nếu truyền endDate cho TOUR (400)
    const badEndDate = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      body: {
        optionId: tempOptionId,
        startDate: "2027-01-16",
        endDate: "2027-01-17",
        quantity: 2,
        source: "MANUAL",
        contact: { name: "Khách Tour", phone: "0912345678", email: "tour@test.vn" },
      },
    });
    assert.equal(badEndDate.status, 400);

    // 5. Tạo đơn đặt tour nhiều người (3 người -> 1.740.000, nguồn MANUAL, server tự tính)
    const tourSession = crypto.randomUUID();
    const bookingRes = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: {
        "Idempotency-Key": crypto.randomUUID(),
        "X-Booking-Session": tourSession,
      },
      body: {
        optionId: tempOptionId,
        startDate: "2027-01-16",
        quantity: 3,
        source: "MANUAL",
        totalAmountVnd: 1,
        contact: {
          name: "Phạm Văn Huy",
          phone: "0398316090",
          email: "DTC235180206@ictu.edu.vn",
        },
      },
    });
    assert.equal(bookingRes.status, 201);
    assert.equal(bookingRes.body.data.source, "MANUAL");
    assert.equal(bookingRes.body.data.status, "CONFIRMED");
    assert.equal(bookingRes.body.data.endDate, null);
    assert.equal(bookingRes.body.data.nights, null);
    assert.equal(bookingRes.body.data.quantity, 3);
    assert.equal(bookingRes.body.data.totalAmountVnd, 1740000);
    tempBookingIds.push(bookingRes.body.data.id);

    // 6. Kiểm tra trừ chỗ (còn 5 - 3 = 2 chỗ), đặt thêm 3 chỗ phải bị 409
    const availAfter = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: tempOptionId, startDate: "2027-01-16", quantity: 3 },
    });
    assert.equal(availAfter.body.data.available, false);
    assert.equal(availAfter.body.data.remainingQuantity, 2);

    const overbook = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: tempOptionId,
        startDate: "2027-01-16",
        quantity: 3,
        source: "MANUAL",
        contact: { name: "Khách Vượt Chỗ", phone: "0988777666", email: "over@test.vn" },
      },
    });
    assert.equal(overbook.status, 409);
    assert.equal(overbook.body.error.code, "INSUFFICIENT_AVAILABILITY");

    // 7. GET /api/v1/bookings/:id trả đầy đủ dữ liệu đơn tour cho đúng phiên đặt
    const fetched = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${bookingRes.body.data.id}`, {
      headers: { "X-Booking-Session": tourSession },
    });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.data.service.type, "TOUR");
    assert.equal(fetched.body.data.totalAmountVnd, 1740000);

    // 8. Kiểm thử biên số khách 0, 1, 30, 31, 50, 51, 60, 61 & remaining < requested (7.1.h)
    await runTourGuestBoundaryChecks(
      baseUrl,
      adminToken,
      tempTourIds,
      tempOptionIds,
      tempBookingIds
    );

    console.log("PASS: Toàn bộ kiểm thử đặt tour 6.2 + biên số khách 7.1.h (0, 1, 30, 31, 50, 51, 60, 61 & thiếu chỗ) đều đạt!");
  } finally {
    if (tempBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: tempBookingIds } } });
    }
    if (tempOptionIds.length > 0) {
      await prisma.availability.deleteMany({ where: { optionId: { in: tempOptionIds } } });
      await prisma.serviceOption.deleteMany({ where: { id: { in: tempOptionIds } } });
    }
    if (tempTourIds.length > 0) {
      await prisma.service.deleteMany({ where: { id: { in: tempTourIds } } });
    }
    server.close();
    await prisma.$disconnect();
  }
}

runTourBookingTests().catch((error) => {
  console.error("FAIL:", error);
  process.exitCode = 1;
});

