import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import type { CookieJar } from "./authTestHelpers";
import { rawApiRequest } from "./authTestHelpers";

const ALLOWED_ORIGIN = "http://127.0.0.1:5174";

export interface BookingIsolationContext {
  customerAId: string;
  customerAEmail: string;
  customerBId: string;
  customerAJar: CookieJar;
  customerBJar: CookieJar;
}

/**
 * Kiểm thử TC-AUTH-19, 20, 21, 22, 26 trên Backend API + PostgreSQL:
 * - Khách vãng lai đặt dịch vụ trùng email/SĐT KHÔNG được tự liên kết vào tài khoản.
 * - Tài khoản đăng nhập đặt dịch vụ được gắn đúng user_id và xuất hiện trong GET /bookings/my.
 * - Tài khoản B không xem được đơn của tài khoản A qua /bookings/my, /bookings/:id hay lookup-by-key.
 */
export async function runBookingIsolationChecks(
  baseUrl: string,
  prisma: PrismaClient,
  ctx: BookingIsolationContext
): Promise<void> {
  const servicesRes = await rawApiRequest<{
    data: Array<{ id: string; type: string; fromPriceVnd: number | null }>;
  }>(baseUrl, "GET", "/api/v1/services?limit=20");
  assert.equal(servicesRes.status, 200);
  const hotelSvc = servicesRes.body.data.find(
    (s) => s.type === "HOTEL" && s.fromPriceVnd !== null
  )!;
  const hotelDetail = await rawApiRequest<{
    data: { options: Array<{ id: string; unitPriceVnd: number | null }> };
  }>(baseUrl, "GET", `/api/v1/services/${hotelSvc.id}`);
  const hotelOption = hotelDetail.body.data.options.find(
    (o) => o.unitPriceVnd !== null
  )!;
  const hotelAvail = await prisma.availability.findMany({
    where: { optionId: hotelOption.id },
    orderBy: { serviceDate: "asc" },
    take: 4,
  });
  const d1 = hotelAvail[1].serviceDate.toISOString().slice(0, 10);
  const d2 = hotelAvail[2].serviceDate.toISOString().slice(0, 10);

  // TC-AUTH-21 & TC-AUTH-26: Khách vãng lai đặt trùng email/SĐT Khách A -> userId = null, KHÔNG liên kết
  const guestBookRes = await rawApiRequest<{
    data: { id: string; userId: string | null };
  }>(baseUrl, "POST", "/api/v1/bookings", {
    headers: {
      "Idempotency-Key": crypto.randomUUID(),
      "X-Booking-Session": crypto.randomUUID(),
    },
    body: {
      optionId: hotelOption.id,
      startDate: d1,
      endDate: d2,
      quantity: 1,
      source: "MANUAL",
      contact: {
        name: "Khách Vãng Lai Trùng Email",
        phone: "0912345999",
        email: ctx.customerAEmail,
      },
    },
  });
  assert.equal(guestBookRes.status, 201);
  assert.equal(guestBookRes.body.data.userId, null);

  const myBefore = await rawApiRequest<{ meta: { total: number } }>(
    baseUrl,
    "GET",
    "/api/v1/bookings/my",
    { jar: ctx.customerAJar }
  );
  assert.equal(myBefore.status, 200);
  assert.equal(myBefore.body.meta.total, 0);

  // TC-AUTH-22 & TC-AUTH-19: Khách A đặt phòng -> gắn đúng userId và hiện ở /bookings/my
  const authBookingKey = crypto.randomUUID();
  const authBookRes = await rawApiRequest<{
    data: { id: string; userId: string };
  }>(baseUrl, "POST", "/api/v1/bookings", {
    jar: ctx.customerAJar,
    headers: { Origin: ALLOWED_ORIGIN, "Idempotency-Key": authBookingKey },
    body: {
      optionId: hotelOption.id,
      startDate: d1,
      endDate: d2,
      quantity: 1,
      source: "MANUAL",
      contact: {
        name: "Nguyễn Minh Anh",
        phone: "0912345999",
        email: ctx.customerAEmail,
      },
    },
  });
  assert.equal(authBookRes.status, 201);
  assert.equal(authBookRes.body.data.userId, ctx.customerAId);
  const userABookingId = authBookRes.body.data.id;

  const myAfter = await rawApiRequest<{
    data: Array<{ id: string }>;
    meta: { total: number };
  }>(
    baseUrl,
    "GET",
    `/api/v1/bookings/my?type=HOTEL&status=CONFIRMED&userId=${ctx.customerBId}`,
    { jar: ctx.customerAJar }
  );
  assert.equal(myAfter.status, 200);
  assert.equal(myAfter.body.meta.total, 1);
  assert.equal(myAfter.body.data[0].id, userABookingId);

  // TC-AUTH-20: Khách B không xem được đơn của Khách A
  const myB = await rawApiRequest<{ meta: { total: number } }>(
    baseUrl,
    "GET",
    `/api/v1/bookings/my?userId=${ctx.customerAId}`,
    { jar: ctx.customerBJar }
  );
  assert.equal(myB.status, 200);
  assert.equal(myB.body.meta.total, 0);
  assert.equal(
    (await rawApiRequest(baseUrl, "GET", `/api/v1/bookings/${userABookingId}`, {
      jar: ctx.customerBJar,
    })).status,
    403
  );
  assert.equal(
    (await rawApiRequest(baseUrl, "POST", "/api/v1/bookings/lookup-by-key", {
      jar: ctx.customerBJar,
      headers: { Origin: ALLOWED_ORIGIN },
      body: {
        requestKey: authBookingKey,
        optionId: hotelOption.id,
        startDate: d1,
        endDate: d2,
        quantity: 1,
      },
    })).status,
    403
  );
}

