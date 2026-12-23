import "./setupTestEnv";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import {
  runIdempotencySuite,
  runParallelRaceRounds,
} from "./exceptionConcurrencyChecks";
import { apiRequest } from "./httpTestClient";
import { testDatabaseContext } from "./setupTestEnv";

async function setCapacity(
  baseUrl: string,
  adminToken: string,
  optionId: string,
  date: string,
  capacity: number
) {
  const res = await apiRequest(
    baseUrl,
    "PUT",
    `/api/v1/admin/options/${optionId}/availability/${date}`,
    { token: adminToken, body: { capacity, isSimulated: true } }
  );
  assert.equal(res.status, 200);
}

async function runExceptionHandlingTests() {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const adminEmail = process.env.ADMIN_EMAIL || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@2026";

  const tempServiceIds: string[] = [];
  const tempOptionIds: string[] = [];
  const tempBookingIds: string[] = [];

  try {
    const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
      SELECT current_database()
    `;
    assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);

    const loginRes = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: adminEmail, password: adminPassword },
    });
    assert.equal(loginRes.status, 200);
    const adminToken: string = loginRes.body.data.accessToken;

    // Tạo 1 khách sạn tạm & 1 tour tạm phục vụ đầy đủ 6 ca ngoại lệ 6.3
    const hotelSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
      token: adminToken,
      body: { type: "HOTEL", name: "Khách sạn Ngoại lệ 6.3", area: "Hồ Núi Cốc" },
    });
    assert.equal(hotelSvc.status, 201);
    tempServiceIds.push(hotelSvc.body.data.id);

    const hotelOpt = await apiRequest(
      baseUrl,
      "POST",
      `/api/v1/admin/services/${hotelSvc.body.data.id}/options`,
      {
        token: adminToken,
        body: { name: "Phòng Deluxe 6.3", unitPriceVnd: 600000, priceStatus: "REFERENCE" },
      }
    );
    assert.equal(hotelOpt.status, 201);
    const hotelOptionId: string = hotelOpt.body.data.id;
    tempOptionIds.push(hotelOptionId);

    const tourSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
      token: adminToken,
      body: { type: "TOUR", name: "Tour Ngoại lệ 6.3", area: "Hồ Núi Cốc", durationDays: 1 },
    });
    assert.equal(tourSvc.status, 201);
    tempServiceIds.push(tourSvc.body.data.id);

    const tourOpt = await apiRequest(
      baseUrl,
      "POST",
      `/api/v1/admin/services/${tourSvc.body.data.id}/options`,
      {
        token: adminToken,
        body: { name: "Suất Tour 6.3", unitPriceVnd: 500000, priceStatus: "REFERENCE" },
      }
    );
    assert.equal(tourOpt.status, 201);
    const tourOptionId: string = tourOpt.body.data.id;
    tempOptionIds.push(tourOptionId);

    await setCapacity(baseUrl, adminToken, hotelOptionId, "2027-01-17", 3);
    await setCapacity(baseUrl, adminToken, hotelOptionId, "2027-01-18", 1);
    await setCapacity(baseUrl, adminToken, hotelOptionId, "2027-01-20", 5);
    await setCapacity(baseUrl, adminToken, tourOptionId, "2027-01-18", 1);
    await setCapacity(baseUrl, adminToken, tourOptionId, "2027-01-19", 5);

    // CA 1: Hết phòng (đêm 1 đủ 3, đêm 2 chỉ còn 1 -> đặt 2 phòng phải 409 & rollback đêm 1)
    const soldOutHotel = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: hotelOptionId,
        startDate: "2027-01-17",
        endDate: "2027-01-19",
        quantity: 2,
        source: "MANUAL",
        contact: { name: "Khách Hết Phòng", phone: "0911000001", email: "c1@test.vn" },
      },
    });
    assert.equal(soldOutHotel.status, 409);
    assert.equal(soldOutHotel.body.error.code, "INSUFFICIENT_AVAILABILITY");
    assert.equal(soldOutHotel.body.error.details.remainingQuantity, 1);
    const night1After = await prisma.availability.findUniqueOrThrow({
      where: {
        optionId_serviceDate: {
          optionId: hotelOptionId,
          serviceDate: new Date("2027-01-17T00:00:00.000Z"),
        },
      },
    });
    assert.equal(night1After.reservedCount, 0, "Đêm 1 phải rollback hoàn toàn về 0");

    // CA 2: Hết chỗ tour (còn 1 chỗ, đặt 2 người -> 409)
    const soldOutTour = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: tourOptionId,
        startDate: "2027-01-18",
        quantity: 2,
        source: "MANUAL",
        contact: { name: "Khách Hết Chỗ", phone: "0911000002", email: "c2@test.vn" },
      },
    });
    assert.equal(soldOutTour.status, 409);
    assert.equal(soldOutTour.body.error.code, "INSUFFICIENT_AVAILABILITY");
    assert.equal(soldOutTour.body.error.details.remainingQuantity, 1);

    // CA 3: Ngày không hợp lệ (5 biến thể -> 400 INVALID_DATE)
    const invalidDatePayloads = [
      { label: "Quá khứ", optionId: hotelOptionId, startDate: "2025-01-01", endDate: "2025-01-02" },
      { label: "Trả <= nhận", optionId: hotelOptionId, startDate: "2027-01-17", endDate: "2027-01-17" },
      { label: "Vượt giới hạn đặt trước", optionId: hotelOptionId, startDate: "2027-10-01", endDate: "2027-10-02" },
      { label: "Sai định dạng", optionId: hotelOptionId, startDate: "17/01/2027", endDate: "18/01/2027" },
      { label: "Tour không thuộc lịch", optionId: tourOptionId, startDate: "2027-02-20" },
    ];
    for (const tc of invalidDatePayloads) {
      const res = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          optionId: tc.optionId,
          startDate: tc.startDate,
          ...(tc.endDate ? { endDate: tc.endDate } : {}),
          quantity: 1,
          source: "MANUAL",
          contact: { name: "Khách Ngày Sai", phone: "0911000003", email: "c3@test.vn" },
        },
      });
      assert.equal(res.status, 400, `[Ca 3 - ${tc.label}] Phải trả 400`);
      assert.equal(res.body.error.code, "INVALID_DATE", `[Ca 3 - ${tc.label}] Phải trả INVALID_DATE`);
    }

    // CA 4: Giá thay đổi khi xác nhận (Hotel & Tour)
    await apiRequest(baseUrl, "PATCH", `/api/v1/admin/options/${hotelOptionId}`, {
      token: adminToken,
      body: { unitPriceVnd: 750000 },
    });
    const staleHotelPrice = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: hotelOptionId,
        startDate: "2027-01-17",
        endDate: "2027-01-19",
        quantity: 1,
        expectedTotalVnd: 1200000,
        source: "MANUAL",
        contact: { name: "Khách Giá Đổi", phone: "0911000004", email: "c4@test.vn" },
      },
    });
    assert.equal(staleHotelPrice.status, 409);
    assert.equal(staleHotelPrice.body.error.code, "PRICE_CHANGED");
    assert.equal(staleHotelPrice.body.error.details.currentUnitPriceVnd, 750000);
    assert.equal(staleHotelPrice.body.error.details.currentTotalAmountVnd, 1500000);
    assert.equal(await prisma.booking.count({ where: { optionId: hotelOptionId } }), 0);

    await apiRequest(baseUrl, "PATCH", `/api/v1/admin/options/${tourOptionId}`, {
      token: adminToken,
      body: { unitPriceVnd: 650000 },
    });
    const staleTourPrice = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: tourOptionId,
        startDate: "2027-01-19",
        quantity: 2,
        expectedTotalVnd: 1000000,
        source: "MANUAL",
        contact: { name: "Khách Tour Giá Đổi", phone: "0911000005", email: "c4t@test.vn" },
      },
    });
    assert.equal(staleTourPrice.status, 409);
    assert.equal(staleTourPrice.body.error.code, "PRICE_CHANGED");
    assert.equal(staleTourPrice.body.error.details.currentTotalAmountVnd, 1300000);

    const confirmNewTourPrice = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: tourOptionId,
        startDate: "2027-01-19",
        quantity: 2,
        expectedTotalVnd: 1300000,
        source: "MANUAL",
        contact: { name: "Khách Tour Giá Đổi", phone: "0911000005", email: "c4t@test.vn" },
      },
    });
    assert.equal(confirmNewTourPrice.status, 201);
    assert.equal(confirmNewTourPrice.body.data.totalAmountVnd, 1300000);
    tempBookingIds.push(confirmNewTourPrice.body.data.id);

    // CA 5: Nhấn nhiều lần / Idempotency-Key (5 lần cùng key + đổi nội dung + quá hạn)
    const idem = await runIdempotencySuite(baseUrl, hotelOptionId, tempBookingIds);

    // CA 6: 20 yêu cầu song song x 5 vòng lặp liên tiếp (Hotel 2 đêm & Tour)
    const hotelRace = await runParallelRaceRounds({
      baseUrl,
      label: "HOTEL_LAST_ROOM_2_NIGHTS",
      optionId: hotelOptionId,
      dates: ["2027-01-17", "2027-01-18"],
      endDate: "2027-01-19",
      rounds: 5,
      requestsPerRound: 20,
    });
    const tourRace = await runParallelRaceRounds({
      baseUrl,
      label: "TOUR_LAST_SEAT",
      optionId: tourOptionId,
      dates: ["2027-01-18"],
      endDate: null,
      rounds: 5,
      requestsPerRound: 20,
    });

    console.log("PASS 6.3 [Ca 1-4]: Hết phòng (rollback đêm 1), Hết chỗ tour, 5 biến thể INVALID_DATE, PRICE_CHANGED (Hotel & Tour) đều đạt!");
    console.log(
      `PASS 6.3 [Ca 5 - Idempotency]: Gửi lại cùng key ${idem.replayAttempts} lần -> ${idem.dbBookingsCreated} đơn trong DB, trừ đúng ${idem.reservedCount} phòng; đổi nội dung -> 409 IDEMPOTENCY_KEY_REUSED; quá hạn 24h -> 409 IDEMPOTENCY_KEY_EXPIRED.`
    );
    console.log(
      `PASS 6.3 [Ca 6 - Hotel Race]: ${hotelRace.rounds} vòng x ${hotelRace.requestsPerRound} yêu cầu song song -> ${hotelRace.totalSuccess} thành công (201), ${hotelRace.totalRejected409} bị từ chối (409), 0 vượt chỗ.`
    );
    console.log(
      `PASS 6.3 [Ca 6 - Tour Race]: ${tourRace.rounds} vòng x ${tourRace.requestsPerRound} yêu cầu song song -> ${tourRace.totalSuccess} thành công (201), ${tourRace.totalRejected409} bị từ chối (409), 0 vượt chỗ.`
    );
  } finally {
    if (tempBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: tempBookingIds } } });
    }
    if (tempOptionIds.length > 0) {
      await prisma.booking.deleteMany({ where: { optionId: { in: tempOptionIds } } });
      await prisma.availability.deleteMany({ where: { optionId: { in: tempOptionIds } } });
      await prisma.serviceOption.deleteMany({ where: { id: { in: tempOptionIds } } });
    }
    if (tempServiceIds.length > 0) {
      await prisma.service.deleteMany({ where: { id: { in: tempServiceIds } } });
    }
    server.close();
    await prisma.$disconnect();
  }
}

runExceptionHandlingTests().catch((error) => {
  console.error("FAIL 6.3:", error);
  process.exitCode = 1;
});
