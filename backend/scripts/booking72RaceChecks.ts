import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/config/prisma";
import { addDaysIso, getTodayVietnamIso } from "../src/utils/dateRange";
import type { Booking72SharedIds } from "./booking72HotelPriceChecks";
import { apiRequest } from "./httpTestClient";

async function setCap(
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

export async function assertReplayAfterCancelPreservesStatus(params: {
  baseUrl: string;
  label: string;
  bookingId: string;
  requestKey: string;
  bookingSession: string;
  optionId: string;
  checkDate: string;
  payload: Record<string, unknown>;
}) {
  const replay = await apiRequest(params.baseUrl, "POST", "/api/v1/bookings", {
    headers: {
      "Idempotency-Key": params.requestKey,
      "X-Booking-Session": params.bookingSession,
    },
    body: params.payload,
  });
  assert.equal(replay.status, 200, `[${params.label}] Gửi lại sau hủy phải replay 200`);
  assert.equal(replay.body.meta.idempotentReplay, true);
  assert.equal(replay.body.data.id, params.bookingId);
  assert.equal(
    replay.body.data.status,
    "CANCELLED",
    `[${params.label}] Không được chuyển CANCELLED thành CONFIRMED`
  );
  assert.equal(
    await prisma.booking.count({ where: { requestKey: params.requestKey } }),
    1,
    `[${params.label}] Không được tạo thêm đơn mới`
  );
  const availAfter = await prisma.availability.findUniqueOrThrow({
    where: {
      optionId_serviceDate: {
        optionId: params.optionId,
        serviceDate: new Date(`${params.checkDate}T00:00:00.000Z`),
      },
    },
  });
  assert.equal(
    availAfter.reservedCount,
    0,
    `[${params.label}] Gửi lại sau hủy không được trừ tồn lần thứ hai`
  );
}

export async function runOverlapAndBookCancelRaceChecks(
  baseUrl: string,
  adminToken: string,
  hotelOptId: string,
  cleanup: Booking72SharedIds
) {
  const todayVn = getTodayVietnamIso();

  // 1. Mục 7.2.e: Nhiều đơn đặt phòng có NGÀY GIAO NHAU tranh phòng cuối (o1..o3 vs o2..o4, o2 cap=1)
  const o1 = addDaysIso(todayVn, 10);
  const o2 = addDaysIso(todayVn, 11);
  const o3 = addDaysIso(todayVn, 12);
  const o4 = addDaysIso(todayVn, 13);
  await setCap(baseUrl, adminToken, hotelOptId, o1, 5);
  await setCap(baseUrl, adminToken, hotelOptId, o2, 1);
  await setCap(baseUrl, adminToken, hotelOptId, o3, 5);

  const overlapResults = await Promise.all(
    Array.from({ length: 20 }, (_, i) => {
      const isGroupA = i % 2 === 0;
      return apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          optionId: hotelOptId,
          startDate: isGroupA ? o1 : o2,
          endDate: isGroupA ? o3 : o4,
          quantity: 1,
          contact: {
            name: `Overlap ${i}`,
            phone: `0914000${String(i).padStart(3, "0")}`,
          },
        },
      });
    })
  );
  const overlap201 = overlapResults.filter((r) => r.status === 201);
  const overlap409 = overlapResults.filter((r) => r.status === 409);
  assert.equal(overlap201.length, 1, "Giao nhau đêm o2 cap=1 -> chỉ đúng 1 đơn thắng");
  assert.equal(overlap409.length, 19);
  cleanup.tempBookingIds.push(overlap201[0].body.data.id);

  const o2After = await prisma.availability.findUniqueOrThrow({
    where: {
      optionId_serviceDate: {
        optionId: hotelOptId,
        serviceDate: new Date(`${o2}T00:00:00.000Z`),
      },
    },
  });
  assert.equal(o2After.reservedCount, 1);

  // 2. Mục 7.2.c & 7.2.e: Đặt ĐỒNG THỜI với Hủy đơn (không vượt capacity, không âm reserved_count)
  const rcDate = addDaysIso(todayVn, 15);
  const rcEnd = addDaysIso(todayVn, 16);
  await setCap(baseUrl, adminToken, hotelOptId, rcDate, 2);

  const initialFull = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hotelOptId,
      startDate: rcDate,
      endDate: rcEnd,
      quantity: 2,
      contact: { name: "Đơn Bị Hủy Song Song", phone: "0915000000" },
    },
  });
  assert.equal(initialFull.status, 201);
  const toCancelId: string = initialFull.body.data.id;
  cleanup.tempBookingIds.push(toCancelId);

  const [cancelRes, ...raceBooks] = await Promise.all([
    apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${toCancelId}/cancel`, {
      token: adminToken,
    }),
    ...Array.from({ length: 10 }, (_, i) =>
      apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          optionId: hotelOptId,
          startDate: rcDate,
          endDate: rcEnd,
          quantity: 1,
          contact: {
            name: `RaceCancel ${i}`,
            phone: `09150001${String(i).padStart(2, "0")}`,
          },
        },
      })
    ),
  ]);
  assert.equal(cancelRes.status, 200);
  const wonAfterCancel = raceBooks.filter((r) => r.status === 201);
  for (const w of wonAfterCancel) cleanup.tempBookingIds.push(w.body.data.id);
  assert.ok(wonAfterCancel.length <= 2, "Tổng đơn thắng không vượt capacity 2");

  const rcRow = await prisma.availability.findUniqueOrThrow({
    where: {
      optionId_serviceDate: {
        optionId: hotelOptId,
        serviceDate: new Date(`${rcDate}T00:00:00.000Z`),
      },
    },
  });
  assert.equal(rcRow.reservedCount, wonAfterCancel.length);
  assert.ok(rcRow.reservedCount >= 0 && rcRow.reservedCount <= rcRow.capacity);
}

/**
 * Bước D (Mục 2): Khách vãng lai chưa có X-Booking-Session -> server tạo đơn thành công
 * -> mô phỏng mất phản hồi trước khi client nhận phiên -> gửi lại cùng requestKey không trùng đơn,
 * không trừ tồn lần 2, nhận lại phiên hợp lệ; không cho tra cứu chỉ bằng số điện thoại.
 */
export async function runFirstBookingNoSessionRecoveryCheck(
  baseUrl: string,
  adminToken: string,
  cleanup: Booking72SharedIds
) {
  const todayVn = getTodayVietnamIso();
  const startDate = addDaysIso(todayVn, 9);
  const endDate = addDaysIso(todayVn, 11);

  const svc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
    token: adminToken,
    body: { type: "HOTEL", name: "Khách sạn Fixture Phiên Lần Đầu", area: "Hồ Núi Cốc" },
  });
  assert.equal(svc.status, 201);
  cleanup.tempServiceIds.push(svc.body.data.id);

  const opt = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${svc.body.data.id}/options`,
    {
      token: adminToken,
      body: { name: "Phòng Phiên Lần Đầu", unitPriceVnd: 500000, priceStatus: "REFERENCE" },
    }
  );
  assert.equal(opt.status, 201);
  const optionId: string = opt.body.data.id;
  cleanup.tempOptionIds.push(optionId);

  await setCap(baseUrl, adminToken, optionId, startDate, 5);
  await setCap(baseUrl, adminToken, optionId, addDaysIso(todayVn, 10), 5);

  const firstKey = crypto.randomUUID();
  const payload = {
    optionId,
    startDate,
    endDate,
    quantity: 2,
    expectedTotalVnd: 2000000,
    contact: { name: "Khách Chưa Có Phiên", phone: "0919000111", email: "nosession@test.vn" },
  };

  // Lần 1: Không gửi X-Booking-Session -> server tạo đơn 201 & cấp phiên, giả lập client mất phản hồi
  const firstRes = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": firstKey },
    body: payload,
  });
  assert.equal(firstRes.status, 201);
  const bookingId: string = firstRes.body.data.id;
  const serverIssuedSession: string = firstRes.body.meta.bookingSession;
  assert.ok(serverIssuedSession, "Server phải cấp phiên ẩn danh khi khách chưa có X-Booking-Session");
  cleanup.tempBookingIds.push(bookingId);

  // Chưa có phiên: thử tra cứu chỉ bằng SĐT hoặc không phiên -> 403; GET /bookings/:id -> 401/403
  assert.equal(
    (
      await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
        body: { requestKey: firstKey, optionId, startDate, endDate, quantity: 2, contactPhone: "0919000111" },
      })
    ).status,
    403
  );
  assert.equal((await apiRequest(baseUrl, "GET", `/api/v1/bookings/${bookingId}`)).status, 401);
  assert.equal(
    (
      await apiRequest(baseUrl, "GET", `/api/v1/bookings/${bookingId}`, {
        headers: { "X-Booking-Session": crypto.randomUUID() },
      })
    ).status,
    403
  );

  // Lần 2 (khách thử gửi lại cùng requestKey & payload, vẫn chưa có X-Booking-Session) -> 200 Replay & cấp lại đúng phiên
  const retryRes = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": firstKey },
    body: payload,
  });
  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.body.meta.idempotentReplay, true);
  assert.equal(retryRes.body.data.id, bookingId);
  assert.equal(retryRes.body.meta.bookingSession, serverIssuedSession);

  // Không tạo đơn trùng & không trừ tồn lần thứ hai
  assert.equal(await prisma.booking.count({ where: { requestKey: firstKey } }), 1);
  const rowNight1 = await prisma.availability.findUniqueOrThrow({
    where: { optionId_serviceDate: { optionId, serviceDate: new Date(`${startDate}T00:00:00.000Z`) } },
  });
  assert.equal(rowNight1.reservedCount, 2, "Không được trừ tồn lần thứ hai khi gửi lại");

  // Sau khi nhận lại được phiên từ replay -> tra cứu lookup-by-key & GET /bookings/:id đều 200
  const lookupRecovered = await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
    headers: { "X-Booking-Session": serverIssuedSession },
    body: { requestKey: firstKey, optionId, startDate, endDate, quantity: 2 },
  });
  assert.equal(lookupRecovered.status, 200);
  assert.equal(lookupRecovered.body.data.lookupStatus, "FOUND");
  assert.equal(lookupRecovered.body.data.booking.contact, undefined);

  const detailRecovered = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${bookingId}`, {
    headers: { "X-Booking-Session": serverIssuedSession },
  });
  assert.equal(detailRecovered.status, 200);
  assert.equal(detailRecovered.body.data.id, bookingId);
}

