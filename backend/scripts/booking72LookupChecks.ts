import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { prisma } from "../src/config/prisma";
import { addDaysIso, getTodayVietnamIso } from "../src/utils/dateRange";
import type { Booking72SharedIds } from "./booking72HotelPriceChecks";
import { apiRequest } from "./httpTestClient";

export async function runLookupAndRateLimitChecks(
  baseUrl: string,
  adminToken: string,
  customerToken: string,
  cleanup: Booking72SharedIds
) {
  const todayVn = getTodayVietnamIso();
  const startDate = addDaysIso(todayVn, 6);
  const endDate = addDaysIso(todayVn, 8);

  // Tạo tài khoản CUSTOMER thứ 2 tạm thời để kiểm chứng tài khoản khác không xem được đơn
  const otherEmail = `other.customer.${Date.now()}@travelai.local`;
  const otherPassword = "OtherUser@2026";
  const otherUser = await prisma.user.create({
    data: {
      fullName: "Khách Tài Khoản Khác",
      email: otherEmail,
      passwordHash: await bcrypt.hash(otherPassword, 10),
      role: "CUSTOMER",
    },
  });

  try {
    const otherLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: otherEmail, password: otherPassword },
    });
    assert.equal(otherLogin.status, 200);
    const otherCustomerToken: string = otherLogin.body.data.accessToken;

    const svc = await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
      token: adminToken,
      body: { type: "HOTEL", name: "Khách sạn Fixture 7.2.g", area: "Hồ Núi Cốc" },
    });
    assert.equal(svc.status, 201);
    cleanup.tempServiceIds.push(svc.body.data.id);

    const opt = await apiRequest(
      baseUrl,
      "POST",
      `/api/v1/admin/services/${svc.body.data.id}/options`,
      {
        token: adminToken,
        body: { name: "Phòng Lookup 7.2.g", unitPriceVnd: 550000, priceStatus: "REFERENCE" },
      }
    );
    assert.equal(opt.status, 201);
    const optionId: string = opt.body.data.id;
    cleanup.tempOptionIds.push(optionId);

    for (const d of [startDate, addDaysIso(todayVn, 7)]) {
      const cap = await apiRequest(
        baseUrl,
        "PUT",
        `/api/v1/admin/options/${optionId}/availability/${d}`,
        { token: adminToken, body: { capacity: 5, isSimulated: true } }
      );
      assert.equal(cap.status, 200);
    }

    // 1. Đơn khách vãng lai theo X-Booking-Session
    const sessionA = crypto.randomUUID();
    const sessionB = crypto.randomUUID();
    const keyA = crypto.randomUUID();

    const guestBooking = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": keyA, "X-Booking-Session": sessionA },
      body: {
        optionId,
        startDate,
        endDate,
        quantity: 2,
        expectedTotalVnd: 2200000,
        contact: { name: "Nguyễn Bảo Mật", phone: "0916000111", email: "secret@test.vn" },
      },
    });
    assert.equal(guestBooking.status, 201);
    const guestBookingId: string = guestBooking.body.data.id;
    cleanup.tempBookingIds.push(guestBookingId);

    // Chủ phiên xem được cả lookup-by-key (không lộ PII) và GET /bookings/:id
    const lookupOk = await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
      headers: { "X-Booking-Session": sessionA },
      body: { requestKey: keyA, optionId, startDate, endDate, quantity: 2 },
    });
    assert.equal(lookupOk.status, 200);
    assert.equal(lookupOk.body.data.lookupStatus, "FOUND");
    assert.equal(lookupOk.body.data.booking.id, guestBookingId);
    assert.equal(lookupOk.body.data.booking.contact, undefined);
    assert.equal(lookupOk.body.data.booking.userId, undefined);

    const detailOwnerOk = await apiRequest(baseUrl, "GET", `/api/v1/bookings/${guestBookingId}`, {
      headers: { "X-Booking-Session": sessionA },
    });
    assert.equal(detailOwnerOk.status, 200);
    assert.equal(detailOwnerOk.body.data.id, guestBookingId);

    // Phiên khách vãng lai khác, tài khoản khác & ẩn danh bị chặn trên CẢ 2 API
    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
          headers: { "X-Booking-Session": sessionB },
          body: { requestKey: keyA, optionId, startDate, endDate, quantity: 2 },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${guestBookingId}`, {
          headers: { "X-Booking-Session": sessionB },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${guestBookingId}`, {
          token: otherCustomerToken,
        })
      ).status,
      403
    );
    assert.equal(
      (await apiRequest(baseUrl, "GET", `/api/v1/bookings/${guestBookingId}`)).status,
      401
    );

    // Không cho phép xác thực chỉ bằng số điện thoại (kể cả trên bản ghi guest:<phone> cũ)
    const legacyKey = crypto.randomUUID();
    const legacyBooking = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": legacyKey, "X-Booking-Session": sessionA },
      body: {
        optionId,
        startDate,
        endDate,
        quantity: 1,
        contact: { name: "Legacy Phone Test", phone: "0916999888" },
      },
    });
    assert.equal(legacyBooking.status, 201);
    cleanup.tempBookingIds.push(legacyBooking.body.data.id);
    await prisma.booking.update({
      where: { id: legacyBooking.body.data.id },
      data: { requestOwner: "guest:0916999888" },
    });
    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
          body: {
            requestKey: legacyKey,
            optionId,
            startDate,
            endDate,
            quantity: 1,
            contactPhone: "0916999888",
          },
        })
      ).status,
      403,
      "Tuyệt đối không cho phép xác thực chỉ bằng số điện thoại"
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${legacyBooking.body.data.id}`, {
          headers: { "X-Booking-Session": sessionA },
        })
      ).status,
      403
    );

    // 2. Đơn tài khoản CUSTOMER: chủ đơn xem được, tài khoản khác & phiên vãng lai khác bị 403
    const customerKey = crypto.randomUUID();
    const custBooking = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      token: customerToken,
      headers: { "Idempotency-Key": customerKey },
      body: {
        optionId,
        startDate,
        endDate,
        quantity: 1,
        contact: { name: "Khách Đăng Nhập", phone: "0916000222", email: "cust@test.vn" },
      },
    });
    assert.equal(custBooking.status, 201);
    const custBookingId: string = custBooking.body.data.id;
    cleanup.tempBookingIds.push(custBookingId);

    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
          token: customerToken,
          body: { requestKey: customerKey, optionId, startDate, endDate, quantity: 1 },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${custBookingId}`, {
          token: customerToken,
        })
      ).status,
      200
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
          token: otherCustomerToken,
          body: { requestKey: customerKey, optionId, startDate, endDate, quantity: 1 },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${custBookingId}`, {
          token: otherCustomerToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${custBookingId}`, {
          headers: { "X-Booking-Session": sessionA },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await apiRequest(baseUrl, "GET", `/api/v1/bookings/${custBookingId}`, {
          token: adminToken,
        })
      ).status,
      200
    );

    // 3. NOT_FOUND_YET, EXPIRED 24h & Rate limit 429
    const notFoundYet = await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
      headers: { "X-Booking-Session": sessionA },
      body: {
        requestKey: crypto.randomUUID(),
        optionId,
        startDate,
        endDate,
        quantity: 1,
        submittedAt: new Date().toISOString(),
      },
    });
    assert.equal(notFoundYet.status, 200);
    assert.equal(notFoundYet.body.data.lookupStatus, "NOT_FOUND_YET");

    const expiredLookup = await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
      headers: { "X-Booking-Session": sessionA },
      body: {
        requestKey: crypto.randomUUID(),
        optionId,
        startDate,
        endDate,
        quantity: 1,
        submittedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      },
    });
    assert.equal(expiredLookup.status, 200);
    assert.equal(expiredLookup.body.data.lookupStatus, "EXPIRED");
    assert.equal(expiredLookup.body.data.keyExpired, true);

    const rateLimitKey = crypto.randomUUID();
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const res = await apiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
        headers: { "X-Booking-Session": sessionA },
        body: { requestKey: rateLimitKey, optionId, startDate, endDate, quantity: 1 },
      });
      if (res.status === 429) {
        assert.equal(res.body.error.code, "RATE_LIMIT_EXCEEDED");
        hit429 = true;
        break;
      }
      assert.equal(res.status, 200);
    }
    assert.equal(hit429, true);
  } finally {
    await prisma.booking.deleteMany({ where: { userId: otherUser.id } });
    await prisma.user.deleteMany({ where: { id: otherUser.id } });
  }
}
