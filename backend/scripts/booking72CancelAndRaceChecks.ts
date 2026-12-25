import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/config/prisma";
import { addDaysIso, getTodayVietnamIso } from "../src/utils/dateRange";
import type { Booking72SharedIds } from "./booking72HotelPriceChecks";
import {
  assertReplayAfterCancelPreservesStatus,
  runOverlapAndBookCancelRaceChecks,
} from "./booking72RaceChecks";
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

export async function runCancelSnapshotAndRaceChecks(
  baseUrl: string,
  adminToken: string,
  customerToken: string,
  cleanup: Booking72SharedIds
) {
  const todayVn = getTodayVietnamIso();
  const d1 = addDaysIso(todayVn, 4);
  const d2 = addDaysIso(todayVn, 5);
  const d3 = addDaysIso(todayVn, 6);
  const d4 = addDaysIso(todayVn, 7);

  // Tạo khách sạn & tour fixture riêng cho kiểm thử hủy, snapshot giá và tranh chấp ngày giao nhau
  const hSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
    token: adminToken,
    body: { type: "HOTEL", name: "Khách sạn Fixture 7.2.c-e", area: "Hồ Núi Cốc" },
  });
  assert.equal(hSvc.status, 201);
  cleanup.tempServiceIds.push(hSvc.body.data.id);

  const hOpt = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${hSvc.body.data.id}/options`,
    {
      token: adminToken,
      body: { name: "Phòng Cancel & Race", unitPriceVnd: 500000, priceStatus: "REFERENCE" },
    }
  );
  assert.equal(hOpt.status, 201);
  const hotelOptId: string = hOpt.body.data.id;
  cleanup.tempOptionIds.push(hotelOptId);

  const tSvc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
    token: adminToken,
    body: { type: "TOUR", name: "Tour Fixture 7.2.c-e", area: "Hồ Núi Cốc", durationDays: 1 },
  });
  assert.equal(tSvc.status, 201);
  cleanup.tempServiceIds.push(tSvc.body.data.id);

  const tOpt = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${tSvc.body.data.id}/options`,
    {
      token: adminToken,
      body: { name: "Suất Tour Cancel & Race", unitPriceVnd: 600000, priceStatus: "REFERENCE" },
    }
  );
  assert.equal(tOpt.status, 201);
  const tourOptId: string = tOpt.body.data.id;
  cleanup.tempOptionIds.push(tourOptId);

  for (const d of [todayVn, d1, d2, d3, d4]) {
    await setCap(baseUrl, adminToken, hotelOptId, d, 5);
    await setCap(baseUrl, adminToken, tourOptId, d, 10);
  }

  // 1. Tạo đơn khách sạn 3 đêm (d1, d2, d3; trả phòng d4) x 2 phòng -> 3.000.000
  const hotelKey = crypto.randomUUID();
  const hotelSession = crypto.randomUUID();
  const hotelPayload = {
    optionId: hotelOptId,
    startDate: d1,
    endDate: d4,
    quantity: 2,
    contact: { name: "Khách Hủy Phòng", phone: "0913000111", email: "cancelh@test.vn" },
  };
  const hotelBook = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": hotelKey, "X-Booking-Session": hotelSession },
    body: hotelPayload,
  });
  assert.equal(hotelBook.status, 201);
  const hotelBookingId: string = hotelBook.body.data.id;
  cleanup.tempBookingIds.push(hotelBookingId);

  // 2. Tạo đơn tour ngày d2 x 4 người -> 2.400.000
  const tourKey = crypto.randomUUID();
  const tourSession = crypto.randomUUID();
  const tourPayload = {
    optionId: tourOptId,
    startDate: d2,
    quantity: 4,
    contact: { name: "Khách Hủy Tour", phone: "0913000112", email: "cancelt@test.vn" },
  };
  const tourBook = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": tourKey, "X-Booking-Session": tourSession },
    body: tourPayload,
  });
  assert.equal(tourBook.status, 201);
  const tourBookingId: string = tourBook.body.data.id;
  cleanup.tempBookingIds.push(tourBookingId);

  // 3. Kiểm tra 7.2.d: Admin đổi giá phòng & tour, đơn cũ vẫn giữ nguyên đơn giá & tổng tiền lịch sử
  assert.equal(
    (
      await apiRequest(baseUrl, "PATCH", `/api/v1/admin/options/${hotelOptId}`, {
        token: adminToken,
        body: { unitPriceVnd: 850000 },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await apiRequest(baseUrl, "PATCH", `/api/v1/admin/options/${tourOptId}`, {
        token: adminToken,
        body: { unitPriceVnd: 900000 },
      })
    ).status,
    200
  );

  const fetchedHotelOld = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${hotelBookingId}`, {
    headers: { "X-Booking-Session": hotelSession },
  });
  assert.equal(fetchedHotelOld.status, 200);
  assert.equal(fetchedHotelOld.body.data.unitPriceVnd, 500000);
  assert.equal(fetchedHotelOld.body.data.totalAmountVnd, 3000000);

  const fetchedTourOld = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${tourBookingId}`, {
    headers: { "X-Booking-Session": tourSession },
  });
  assert.equal(fetchedTourOld.status, 200);
  assert.equal(fetchedTourOld.body.data.unitPriceVnd, 600000);
  assert.equal(fetchedTourOld.body.data.totalAmountVnd, 2400000);

  // 4. Phân quyền hủy đơn: chưa đăng nhập (401), CUSTOMER (403)
  assert.equal(
    (await apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${hotelBookingId}/cancel`)).status,
    401
  );
  assert.equal(
    (
      await apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${hotelBookingId}/cancel`, {
        token: customerToken,
      })
    ).status,
    403
  );

  // 5. Hủy đơn phòng 3 đêm ĐỒNG THỜI 2 yêu cầu -> đúng 1 thành công (200), 1 bị từ chối (409), hoàn tồn 1 lần
  const [cancelA, cancelB] = await Promise.all([
    apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${hotelBookingId}/cancel`, {
      token: adminToken,
    }),
    apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${hotelBookingId}/cancel`, {
      token: adminToken,
    }),
  ]);
  assert.deepEqual([cancelA.status, cancelB.status].sort((a, b) => a - b), [200, 409]);
  const cancelWin = cancelA.status === 200 ? cancelA : cancelB;
  const cancelDup = cancelA.status === 409 ? cancelA : cancelB;
  assert.equal(cancelWin.body.data.status, "CANCELLED");
  assert.equal(cancelWin.body.data.unitPriceVnd, 500000);
  assert.equal(cancelWin.body.data.totalAmountVnd, 3000000);
  assert.deepEqual(cancelWin.body.meta.restoredDates, [d1, d2, d3]);
  assert.equal(cancelDup.body.error.code, "BOOKING_ALREADY_CANCELLED");

  for (const d of [d1, d2, d3, d4]) {
    const row = await prisma.availability.findUniqueOrThrow({
      where: { optionId_serviceDate: { optionId: hotelOptId, serviceDate: new Date(`${d}T00:00:00.000Z`) } },
    });
    assert.equal(row.reservedCount, 0, `Ngày ${d} phải trở về reserved_count = 0 (không âm)`);
  }

  // Bước C (Mục 3): Gửi lại yêu cầu đặt phòng cũ với requestKey ban đầu sau khi đã hủy
  await assertReplayAfterCancelPreservesStatus({
    baseUrl,
    label: "HOTEL_REPLAY_AFTER_CANCEL",
    bookingId: hotelBookingId,
    requestKey: hotelKey,
    bookingSession: hotelSession,
    optionId: hotelOptId,
    checkDate: d1,
    payload: hotelPayload,
  });

  // Hủy đơn tour -> hoàn đúng 4 chỗ; hủy lại lần 2 -> 409; gửi lại requestKey ban đầu -> 200 CANCELLED & không trừ tồn
  const cancelTour1 = await apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${tourBookingId}/cancel`, { token: adminToken });
  assert.equal(cancelTour1.status, 200);
  assert.equal(cancelTour1.body.data.status, "CANCELLED");
  assert.equal(cancelTour1.body.data.totalAmountVnd, 2400000);
  const cancelTour2 = await apiRequest(baseUrl, "POST", `/api/v1/admin/bookings/${tourBookingId}/cancel`, { token: adminToken });
  assert.equal(cancelTour2.status, 409);
  assert.equal(cancelTour2.body.error.code, "BOOKING_ALREADY_CANCELLED");

  await assertReplayAfterCancelPreservesStatus({
    baseUrl,
    label: "TOUR_REPLAY_AFTER_CANCEL",
    bookingId: tourBookingId,
    requestKey: tourKey,
    bookingSession: tourSession,
    optionId: tourOptId,
    checkDate: d2,
    payload: tourPayload,
  });

  // 6 & 7. Không cho hủy đơn đến ngày nhận phòng hôm nay & rollback nếu thiếu/hỏng tồn
  const todayBook = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hotelOptId,
      startDate: todayVn,
      endDate: addDaysIso(todayVn, 1),
      quantity: 1,
      contact: { name: "Khách Hôm Nay", phone: "0913000113" },
    },
  });
  assert.equal(todayBook.status, 201);
  cleanup.tempBookingIds.push(todayBook.body.data.id);

  const cancelToday = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/bookings/${todayBook.body.data.id}/cancel`,
    { token: adminToken }
  );
  assert.equal(cancelToday.status, 409);
  assert.equal(cancelToday.body.error.code, "BOOKING_ALREADY_STARTED");

  const corruptBook = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hotelOptId,
      startDate: d1,
      endDate: d3,
      quantity: 2,
      contact: { name: "Khách Test Rollback Hủy", phone: "0913000114" },
    },
  });
  assert.equal(corruptBook.status, 201);
  cleanup.tempBookingIds.push(corruptBook.body.data.id);

  await prisma.availability.update({
    where: { optionId_serviceDate: { optionId: hotelOptId, serviceDate: new Date(`${d2}T00:00:00.000Z`) } },
    data: { reservedCount: 1 },
  });
  const corruptCancel = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/bookings/${corruptBook.body.data.id}/cancel`,
    { token: adminToken }
  );
  assert.equal(corruptCancel.status, 409);
  assert.equal(corruptCancel.body.error.code, "AVAILABILITY_RESTORE_FAILED");
  assert.equal(
    (await prisma.booking.findUniqueOrThrow({ where: { id: corruptBook.body.data.id } })).status,
    "CONFIRMED"
  );
  assert.equal(
    (
      await prisma.availability.findUniqueOrThrow({
        where: { optionId_serviceDate: { optionId: hotelOptId, serviceDate: new Date(`${d1}T00:00:00.000Z`) } },
      })
    ).reservedCount,
    2,
    "Rollback hủy phải giữ nguyên đêm 1"
  );

  // 8 & 9. Chạy kiểm thử tranh chấp ngày giao nhau & đặt đồng thời với hủy
  await runOverlapAndBookCancelRaceChecks(
    baseUrl,
    adminToken,
    hotelOptId,
    cleanup
  );
}
