import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/config/prisma";
import { createBooking } from "../src/services/booking.service";
import { addDaysIso, getTodayVietnamIso } from "../src/utils/dateRange";
import { apiRequest } from "./httpTestClient";

export interface Booking72SharedIds {
  tempServiceIds: string[];
  tempOptionIds: string[];
  tempBookingIds: string[];
}

async function seedFixtureDates(
  optionId: string,
  startIso: string,
  days: number,
  capacity: number
) {
  const rows = Array.from({ length: days }, (_, idx) => ({
    optionId,
    serviceDate: new Date(`${addDaysIso(startIso, idx)}T00:00:00.000Z`),
    capacity,
    reservedCount: 0,
    isSimulated: true,
    note: "Fixture kiểm thử tự động 7.2.a",
  }));
  await prisma.availability.createMany({ data: rows });
}

async function getReserved(optionId: string, dateIso: string): Promise<number> {
  const row = await prisma.availability.findUniqueOrThrow({
    where: {
      optionId_serviceDate: {
        optionId,
        serviceDate: new Date(`${dateIso}T00:00:00.000Z`),
      },
    },
  });
  return row.reservedCount;
}

export async function runHotelPriceAndSourceChecks(
  baseUrl: string,
  adminToken: string,
  cleanup: Booking72SharedIds
) {
  const todayVn = getTodayVietnamIso();
  const baseStart = addDaysIso(todayVn, 2);

  // Tạo khách sạn & hạng phòng fixture riêng trên DB test (không đụng lịch 30 ngày demo)
  const svcRes = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
    token: adminToken,
    body: {
      type: "HOTEL",
      name: "Khách sạn Fixture 7.2.a",
      area: "Hồ Núi Cốc",
      address: "Fixture kiểm thử 7.2",
    },
  });
  assert.equal(svcRes.status, 201);
  cleanup.tempServiceIds.push(svcRes.body.data.id);

  const unitPrice = 500000;
  const optRes = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${svcRes.body.data.id}/options`,
    {
      token: adminToken,
      body: {
        name: "Phòng Tiêu chuẩn 7.2.a",
        unitPriceVnd: unitPrice,
        priceStatus: "REFERENCE",
      },
    }
  );
  assert.equal(optRes.status, 201);
  const optionId: string = optRes.body.data.id;
  cleanup.tempOptionIds.push(optionId);

  // Mở 63 ngày liên tục (đủ kiểm thử biên 60 đêm & 61 đêm) với sức chứa 20 phòng
  await seedFixtureDates(optionId, baseStart, 63, 20);

  // 1. Ma trận tổ hợp phòng × đêm (gửi kèm totalAmountVnd giả = 1 để chứng minh server tự tính)
  const combos = [
    { rooms: 1, nights: 1, offset: 0 },
    { rooms: 1, nights: 2, offset: 3 },
    { rooms: 2, nights: 2, offset: 7 },
    { rooms: 3, nights: 1, offset: 11 },
    { rooms: 3, nights: 5, offset: 14 },
  ];

  for (const c of combos) {
    const startDate = addDaysIso(baseStart, c.offset);
    const endDate = addDaysIso(startDate, c.nights);
    const expectedTotal = unitPrice * c.rooms * c.nights;

    const quote = await apiRequest(baseUrl, "POST", "/api/v1/availability/check", {
      body: { optionId, startDate, endDate, quantity: c.rooms },
    });
    assert.equal(quote.status, 200);
    assert.equal(quote.body.data.available, true);
    assert.equal(quote.body.data.nights, c.nights);
    assert.equal(quote.body.data.totalAmountVnd, expectedTotal);

    const book = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId,
        startDate,
        endDate,
        quantity: c.rooms,
        expectedTotalVnd: expectedTotal,
        totalAmountVnd: 1,
        contact: {
          name: `Khách ${c.rooms}p-${c.nights}d`,
          phone: "0912000111",
          email: "hotel72a@test.vn",
        },
      },
    });
    assert.equal(book.status, 201, `Tổ hợp ${c.rooms}p x ${c.nights}đ phải tạo thành công`);
    assert.equal(book.body.data.source, "MANUAL");
    assert.equal(book.body.data.nights, c.nights);
    assert.equal(book.body.data.totalAmountVnd, expectedTotal);
    cleanup.tempBookingIds.push(book.body.data.id);

    // Kiểm tra từng đêm lưu trú bị trừ đúng c.rooms và ngày trả phòng KHÔNG bị trừ
    for (let n = 0; n < c.nights; n += 1) {
      const d = addDaysIso(startDate, n);
      assert.equal(await getReserved(optionId, d), c.rooms, `Đêm ${d} phải trừ đúng ${c.rooms}`);
    }
    assert.equal(await getReserved(optionId, endDate), 0, `Ngày trả phòng ${endDate} không được trừ tồn`);
  }

  // 2. Các ca dữ liệu sai: số phòng = 0, số phòng âm, ngày trả == nhận, ngày trả < nhận
  const invalidPayloads = [
    { label: "quantity=0", startDate: baseStart, endDate: addDaysIso(baseStart, 1), quantity: 0 },
    { label: "quantity=-2", startDate: baseStart, endDate: addDaysIso(baseStart, 1), quantity: -2 },
    { label: "end==start", startDate: baseStart, endDate: baseStart, quantity: 1 },
    { label: "end<start", startDate: addDaysIso(baseStart, 2), endDate: addDaysIso(baseStart, 1), quantity: 1 },
  ];
  for (const tc of invalidPayloads) {
    const res = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: {
        optionId,
        startDate: tc.startDate,
        endDate: tc.endDate,
        quantity: tc.quantity,
        contact: { name: "Test Invalid", phone: "0912000112" },
      },
    });
    assert.equal(res.status, 400, `Ca ${tc.label} phải trả 400`);
  }

  // 3. Biên 60 đêm (201) và 61 đêm (400 INVALID_DATE) trên fixture riêng
  const opt60Res = await apiRequest(
    baseUrl,
    "POST",
    `/api/v1/admin/services/${svcRes.body.data.id}/options`,
    {
      token: adminToken,
      body: { name: "Phòng Biên 60 Đêm", unitPriceVnd: 400000, priceStatus: "REFERENCE" },
    }
  );
  assert.equal(opt60Res.status, 201);
  const opt60Id: string = opt60Res.body.data.id;
  cleanup.tempOptionIds.push(opt60Id);
  await seedFixtureDates(opt60Id, baseStart, 62, 5);

  const stay60 = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: opt60Id,
      startDate: baseStart,
      endDate: addDaysIso(baseStart, 60),
      quantity: 1,
      contact: { name: "Khách 60 Đêm", phone: "0912000113" },
    },
  });
  assert.equal(stay60.status, 201);
  assert.equal(stay60.body.data.nights, 60);
  assert.equal(stay60.body.data.totalAmountVnd, 24000000);
  cleanup.tempBookingIds.push(stay60.body.data.id);

  assert.equal(await getReserved(opt60Id, addDaysIso(baseStart, 60)), 0, "Ngày trả phòng sau 60 đêm không bị trừ");

  const stay61 = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: opt60Id,
      startDate: baseStart,
      endDate: addDaysIso(baseStart, 61),
      quantity: 1,
      contact: { name: "Khách 61 Đêm", phone: "0912000113" },
    },
  });
  assert.equal(stay61.status, 400);
  assert.equal(stay61.body.error.code, "INVALID_DATE");

  // 4. Thiếu lịch ở giữa kỳ lưu trú & 1 đêm giữa không đủ phòng (đều phải rollback toàn bộ)
  const gapStart = addDaysIso(baseStart, 22);
  const gapMiddle = addDaysIso(baseStart, 23);
  await prisma.availability.delete({
    where: {
      optionId_serviceDate: {
        optionId,
        serviceDate: new Date(`${gapMiddle}T00:00:00.000Z`),
      },
    },
  });
  const missingMid = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId,
      startDate: gapStart,
      endDate: addDaysIso(gapStart, 3),
      quantity: 2,
      contact: { name: "Khách Thiếu Lịch Giữa", phone: "0912000114" },
    },
  });
  assert.equal(missingMid.status, 409);
  assert.equal(missingMid.body.error.code, "SCHEDULE_NOT_OPEN");
  assert.equal(await getReserved(optionId, gapStart), 0);

  const shortStart = addDaysIso(baseStart, 26);
  const shortMid = addDaysIso(baseStart, 27);
  await prisma.availability.update({
    where: {
      optionId_serviceDate: {
        optionId,
        serviceDate: new Date(`${shortMid}T00:00:00.000Z`),
      },
    },
    data: { capacity: 1 },
  });
  const shortMidRes = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId,
      startDate: shortStart,
      endDate: addDaysIso(shortStart, 3),
      quantity: 2,
      contact: { name: "Khách Đêm Giữa Hết", phone: "0912000115" },
    },
  });
  assert.equal(shortMidRes.status, 409);
  assert.equal(shortMidRes.body.error.code, "INSUFFICIENT_AVAILABILITY");
  assert.equal(await getReserved(optionId, shortStart), 0);

  // 5. Mục 8 - Kiểm soát nguồn đơn: POST công khai chặn CHAT, lớp nghiệp vụ hỗ trợ CHAT nội bộ
  const spoofChat = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId,
      startDate: addDaysIso(baseStart, 32),
      endDate: addDaysIso(baseStart, 33),
      quantity: 1,
      source: "CHAT",
      contact: { name: "Khách Giả Mạo CHAT", phone: "0912000116" },
    },
  });
  assert.equal(spoofChat.status, 400, "Endpoint công khai không được cho client tự tạo source=CHAT");

  const internalChatBooking = await createBooking(
    {
      optionId,
      startDate: addDaysIso(baseStart, 32),
      endDate: addDaysIso(baseStart, 33),
      quantity: 1,
      contact: { name: "Đơn Nội Bộ Chuẩn Bị AI", phone: "0912000117" },
    },
    { source: "CHAT", idempotencyKeyHeader: crypto.randomUUID() }
  );
  assert.equal(internalChatBooking.booking.source, "CHAT");
  cleanup.tempBookingIds.push(internalChatBooking.booking.id);
}
