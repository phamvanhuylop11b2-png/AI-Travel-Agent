import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/config/prisma";
import { addDaysIso, getTodayVietnamIso } from "../src/utils/dateRange";
import { apiRequest } from "./httpTestClient";

/**
 * Kiểm thử đầy đủ các giá trị biên số khách (0, 1, 30, 31, 50, 51, 60, 61)
 * và trường hợp số chỗ còn lại nhỏ hơn số khách yêu cầu trên HVG, ATK và phương án có maxGuests.
 */
export async function runTourGuestBoundaryChecks(
  baseUrl: string,
  adminToken: string,
  tempServiceIds: string[],
  tempOptionIds: string[],
  tempBookingIds: string[]
) {
  const todayIso = getTodayVietnamIso();
  const dayWith42Left = addDaysIso(todayIso, 2);

  const hvgOpt = await prisma.serviceOption.findUniqueOrThrow({
    where: { code: "hvg-standard" },
  });
  const atkOpt = await prisma.serviceOption.findUniqueOrThrow({
    where: { code: "atk-standard" },
  });

  // --- 1. Biên HVG (giá tham khảo 580.000 đ/người lớn, minGuests = 31, capacity ngày 0 = 60, ngày +2 còn 42) ---
  const hvgZero = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
    body: { optionId: hvgOpt.id, startDate: todayIso, quantity: 0 },
  });
  assert.equal(hvgZero.status, 400, "HVG qty=0 phải trả 400");

  for (const belowQty of [1, 30]) {
    const check = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: hvgOpt.id, startDate: todayIso, quantity: belowQty },
    });
    assert.equal(check.status, 200);
    assert.equal(check.body.data.available, false);
    assert.equal(check.body.data.reason, "BELOW_MIN_GUESTS");
    assert.equal(check.body.data.minGuests, 31);
    assert.equal(check.body.data.totalAmountVnd, null);

    const book = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId: hvgOpt.id,
        startDate: todayIso,
        quantity: belowQty,
        source: "MANUAL",
        contact: { name: "Khách Dưới 31", phone: "0912300001", email: "b1@test.vn" },
      },
    });
    assert.equal(book.status, 400);
    assert.equal(book.body.error.code, "MIN_GUESTS_NOT_MET");
  }

  for (const [validQty, expectedAddon] of [
    [31, false],
    [50, false],
    [51, true],
    [60, true],
  ] as const) {
    const check = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: hvgOpt.id, startDate: todayIso, quantity: validQty },
    });
    assert.equal(check.status, 200);
    assert.equal(check.body.data.available, true, `HVG qty=${validQty} phải hợp lệ`);
    assert.equal(check.body.data.totalAmountVnd, validQty * 580000);
    assert.equal(check.body.data.addonEligible, expectedAddon);
  }

  // HVG qty=61 > capacity=60 -> INSUFFICIENT_AVAILABILITY
  const hvgOver60 = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hvgOpt.id,
      startDate: todayIso,
      quantity: 61,
      source: "MANUAL",
      contact: { name: "Khách 61", phone: "0912300061", email: "b61@test.vn" },
    },
  });
  assert.equal(hvgOver60.status, 409);
  assert.equal(hvgOver60.body.error.code, "INSUFFICIENT_AVAILABILITY");

  // HVG ngày +2 còn 42 chỗ, yêu cầu 45 khách -> remaining < requested -> 409
  const hvgShort = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hvgOpt.id,
      startDate: dayWith42Left,
      quantity: 45,
      source: "MANUAL",
      contact: { name: "Khách Thiếu Chỗ", phone: "0912300045", email: "b45@test.vn" },
    },
  });
  assert.equal(hvgShort.status, 409);
  assert.equal(hvgShort.body.error.code, "INSUFFICIENT_AVAILABILITY");
  assert.equal(hvgShort.body.error.details.remainingQuantity, 42);

  // --- 2. Biên ATK (giá tham khảo 950.000 đ/người lớn, minGuests = 1, maxGuests = null — KHÔNG khóa 30!) ---
  assert.equal(
    (
      await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
        body: { optionId: atkOpt.id, startDate: todayIso, quantity: 0 },
      })
    ).status,
    400
  );

  for (const qty of [1, 30, 31, 50, 51, 60]) {
    const check = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId: atkOpt.id, startDate: todayIso, quantity: qty },
    });
    assert.equal(check.status, 200);
    assert.equal(check.body.data.available, true, `ATK qty=${qty} phải hợp lệ`);
    assert.equal(check.body.data.totalAmountVnd, qty * 950000);
    assert.ok(
      check.body.data.policyNotices.some((n: string) => n.includes("trẻ em")),
      "ATK phải trả thông báo chưa tính giá trẻ em tự động"
    );
  }

  const atkOver60 = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: atkOpt.id,
      startDate: todayIso,
      quantity: 61,
      source: "MANUAL",
      contact: { name: "Khách ATK 61", phone: "0912310061", email: "atk61@test.vn" },
    },
  });
  assert.equal(atkOver60.status, 409);
  assert.equal(atkOver60.body.error.code, "INSUFFICIENT_AVAILABILITY");

  // --- 3. Phương án cấu hình maxGuests linh hoạt (minGuests=2, maxGuests=5) ---
  const customSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
    token: adminToken,
    body: { type: "TOUR", name: "Tour Cấu Hình Biên", area: "Hồ Núi Cốc", durationDays: 1 },
  });
  assert.equal(customSvc.status, 201);
  tempServiceIds.push(customSvc.body.data.id);

  const customOpt = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${customSvc.body.data.id}/options`,
    {
      token: adminToken,
      body: {
        name: "Suất nhóm nhỏ (2-5 khách)",
        unitPriceVnd: 400000,
        priceStatus: "REFERENCE",
        minGuests: 2,
        maxGuests: 5,
      },
    }
  );
  assert.equal(customOpt.status, 201);
  const customOptionId: string = customOpt.body.data.id;
  tempOptionIds.push(customOptionId);

  const capRes = await apiRequest(
    baseUrl,
    "PUT",
    `/api/v1/admin/options/${customOptionId}/availability/${addDaysIso(todayIso, 5)}`,
    { token: adminToken, body: { capacity: 10, isSimulated: true } }
  );
  assert.equal(capRes.status, 200);

  const tooFew = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: customOptionId,
      startDate: addDaysIso(todayIso, 5),
      quantity: 1,
      source: "MANUAL",
      contact: { name: "Khách 1", phone: "0912399901", email: "c1@test.vn" },
    },
  });
  assert.equal(tooFew.status, 400);
  assert.equal(tooFew.body.error.code, "MIN_GUESTS_NOT_MET");

  const tooMany = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: customOptionId,
      startDate: addDaysIso(todayIso, 5),
      quantity: 6,
      source: "MANUAL",
      contact: { name: "Khách 6", phone: "0912399906", email: "c6@test.vn" },
    },
  });
  assert.equal(tooMany.status, 400);
  assert.equal(tooMany.body.error.code, "MAX_GUESTS_EXCEEDED");

  const exactMax = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: customOptionId,
      startDate: addDaysIso(todayIso, 5),
      quantity: 5,
      source: "MANUAL",
      contact: { name: "Khách 5", phone: "0912399905", email: "c5@test.vn" },
    },
  });
  assert.equal(exactMax.status, 201);
  assert.equal(exactMax.body.data.totalAmountVnd, 2000000);
  tempBookingIds.push(exactMax.body.data.id);
}

