import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/config/prisma";
import { apiRequest } from "./httpTestClient";

export interface ConcurrencySummary {
  label: string;
  rounds: number;
  requestsPerRound: number;
  totalSuccess: number;
  totalRejected409: number;
}

export async function runIdempotencySuite(
  baseUrl: string,
  hotelOptionId: string,
  bookingIdsToCleanup: string[]
): Promise<{ replayAttempts: number; dbBookingsCreated: number; reservedCount: number }> {
  const sameKey = crypto.randomUUID();
  const sameSession = crypto.randomUUID();
  const payload = {
    optionId: hotelOptionId,
    startDate: "2027-01-20",
    endDate: "2027-01-21",
    quantity: 2,
    expectedTotalVnd: 1500000,
    source: "MANUAL",
    contact: {
      name: "Khách Nhấn Nhiều Lần",
      phone: "0912345001",
      email: "idempotent@example.com",
    },
  };

  // 2 yêu cầu song song đầu tiên + 3 yêu cầu gửi lại nối tiếp = tổng 5 lần cùng 1 Idempotency-Key & X-Booking-Session
  const parallelTwo = await Promise.all([
    apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
      body: payload,
    }),
    apiRequest(baseUrl, "POST", "/api/v1/bookings", {
      headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
      body: payload,
    }),
  ]);

  const sequentialThree = [];
  for (let i = 0; i < 3; i += 1) {
    sequentialThree.push(
      await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
        headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
        body: payload,
      })
    );
  }

  const allFive = [...parallelTwo, ...sequentialThree];
  const statuses = allFive.map((r) => r.status).sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 200, 200, 200, 201]);

  const uniqueIds = new Set(allFive.map((r) => r.body.data.id as string));
  assert.equal(uniqueIds.size, 1, "Cả 5 lần gửi cùng key phải trả về đúng 1 mã đơn duy nhất");

  const bookingId = [...uniqueIds][0];
  bookingIdsToCleanup.push(bookingId);

  const dbBookings = await prisma.booking.count({ where: { requestKey: sameKey } });
  assert.equal(dbBookings, 1, "CSDL chỉ được phép có đúng 1 đơn");

  const availRow = await prisma.availability.findUniqueOrThrow({
    where: {
      optionId_serviceDate: {
        optionId: hotelOptionId,
        serviceDate: new Date("2027-01-20T00:00:00.000Z"),
      },
    },
  });
  assert.equal(availRow.reservedCount, 2, "Số phòng chỉ được trừ đúng 1 lần (2 phòng, không phải 10)");

  // Cùng key nhưng đổi số lượng hoặc đổi tên liên hệ -> 409 IDEMPOTENCY_KEY_REUSED
  const reusedDiffQty = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
    body: { ...payload, quantity: 3, expectedTotalVnd: 2250000 },
  });
  assert.equal(reusedDiffQty.status, 409);
  assert.equal(reusedDiffQty.body.error.code, "IDEMPOTENCY_KEY_REUSED");

  const reusedDiffName = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
    body: {
      ...payload,
      contact: { ...payload.contact, name: "Khách Đổi Tên" },
    },
  });
  assert.equal(reusedDiffName.status, 409);
  assert.equal(reusedDiffName.body.error.code, "IDEMPOTENCY_KEY_REUSED");

  // Mô phỏng key đã quá hạn TTL (> 24 giờ) -> 409 IDEMPOTENCY_KEY_EXPIRED
  await prisma.booking.update({
    where: { id: bookingId },
    data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
  });
  const expiredRes = await apiRequest(baseUrl, "POST", "/api/v1/bookings", {
    headers: { "Idempotency-Key": sameKey, "X-Booking-Session": sameSession },
    body: payload,
  });
  assert.equal(expiredRes.status, 409);
  assert.equal(expiredRes.body.error.code, "IDEMPOTENCY_KEY_EXPIRED");

  return {
    replayAttempts: 5,
    dbBookingsCreated: dbBookings,
    reservedCount: availRow.reservedCount,
  };
}

export async function runParallelRaceRounds(params: {
  baseUrl: string;
  label: string;
  optionId: string;
  dates: string[];
  endDate: string | null;
  rounds: number;
  requestsPerRound: number;
}): Promise<ConcurrencySummary> {
  let totalSuccess = 0;
  let totalRejected409 = 0;

  for (let round = 1; round <= params.rounds; round += 1) {
    // Đặt lại sức chứa = 1, reserved = 0 trước mỗi vòng chạy lặp
    await prisma.booking.deleteMany({ where: { optionId: params.optionId } });
    for (const d of params.dates) {
      await prisma.availability.upsert({
        where: {
          optionId_serviceDate: {
            optionId: params.optionId,
            serviceDate: new Date(`${d}T00:00:00.000Z`),
          },
        },
        update: { capacity: 1, reservedCount: 0, isSimulated: true },
        create: {
          optionId: params.optionId,
          serviceDate: new Date(`${d}T00:00:00.000Z`),
          capacity: 1,
          reservedCount: 0,
          isSimulated: true,
        },
      });
    }

    const requests = Array.from({ length: params.requestsPerRound }, (_, idx) =>
      apiRequest(params.baseUrl, "POST", "/api/v1/bookings", {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          optionId: params.optionId,
          startDate: params.dates[0],
          ...(params.endDate ? { endDate: params.endDate } : {}),
          quantity: 1,
          source: "MANUAL",
          contact: {
            name: `Khách Song Song ${round}-${idx + 1}`,
            phone: `0900${String(round).padStart(2, "0")}${String(idx + 10).padStart(4, "0")}`,
            email: `race_${round}_${idx}@example.com`,
          },
        },
      })
    );

    const responses = await Promise.all(requests);
    const createdCount = responses.filter((r) => r.status === 201).length;
    const conflictCount = responses.filter(
      (r) =>
        r.status === 409 && r.body?.error?.code === "INSUFFICIENT_AVAILABILITY"
    ).length;

    assert.equal(
      createdCount,
      1,
      `[${params.label} - Vòng ${round}] Phải có đúng 1 đơn 201, thực tế: ${createdCount}`
    );
    assert.equal(
      conflictCount,
      params.requestsPerRound - 1,
      `[${params.label} - Vòng ${round}] Phải có đúng ${params.requestsPerRound - 1} ca 409 INSUFFICIENT_AVAILABILITY, thực tế: ${conflictCount}`
    );

    const dbCount = await prisma.booking.count({
      where: { optionId: params.optionId },
    });
    assert.equal(dbCount, 1, "CSDL phải ghi nhận đúng 1 đơn trong mỗi vòng");

    const rows = await prisma.availability.findMany({
      where: {
        optionId: params.optionId,
        serviceDate: {
          in: params.dates.map((d) => new Date(`${d}T00:00:00.000Z`)),
        },
      },
    });
    for (const row of rows) {
      assert.equal(row.reservedCount, 1);
      assert.ok(row.reservedCount <= row.capacity);
    }

    totalSuccess += createdCount;
    totalRejected409 += conflictCount;
  }

  await prisma.booking.deleteMany({ where: { optionId: params.optionId } });

  return {
    label: params.label,
    rounds: params.rounds,
    requestsPerRound: params.requestsPerRound,
    totalSuccess,
    totalRejected409,
  };
}

