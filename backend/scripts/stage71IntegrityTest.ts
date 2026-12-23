import "./setupTestEnv";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "../src/config/prisma";
import { computeMsUntilNextDailyRunVietnam } from "../src/services/availabilityScheduler";
import { ensureRollingAvailability } from "../src/services/rollingAvailability.service";
import { addDaysIso, formatIsoDate, getTodayVietnamIso } from "../src/utils/dateRange";
import { testDatabaseContext } from "./setupTestEnv";

async function assertCheckViolation(
  label: string,
  expectedConstraint: string,
  runViolatingSql: (tx: Prisma.TransactionClient) => Promise<unknown>
) {
  let caughtCode = "";
  let caughtMsg = "";
  try {
    await prisma.$transaction(async (tx) => {
      await runViolatingSql(tx);
      throw new Error(`UNEXPECTED_SUCCESS:${label}`);
    });
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (rawMsg.startsWith("UNEXPECTED_SUCCESS:")) throw new Error(`[FAIL ${label}] Không bị CHECK chặn!`);
    const meta = (error as { meta?: { code?: string; message?: string } })?.meta;
    caughtCode = meta?.code || (rawMsg.includes("23514") ? "23514" : "");
    caughtMsg = meta?.message || rawMsg;
  }
  assert.equal(caughtCode, "23514", `[${label}] Mong đợi SQLSTATE 23514, thực tế: ${caughtCode}`);
  assert.ok(caughtMsg.includes(expectedConstraint), `[${label}] Mong đợi '${expectedConstraint}', thực tế: ${caughtMsg}`);
}

function testSchedulerTiming() {
  assert.equal(computeMsUntilNextDailyRunVietnam(new Date("2026-12-23T17:02:00.000Z")), 3 * 60 * 1000);
  assert.equal(computeMsUntilNextDailyRunVietnam(new Date("2026-12-23T17:05:00.000Z")), 24 * 60 * 60 * 1000);
  assert.equal(computeMsUntilNextDailyRunVietnam(new Date("2026-12-24T16:55:00.000Z")), 10 * 60 * 1000);
}

async function testRollingDayRollover() {
  const todayIso = getTodayVietnamIso();
  const tomorrowIso = addDaysIso(todayIso, 1);
  const newDay30Iso = addDaysIso(todayIso, 30);

  const hiddenSvc = await prisma.service.create({
    data: {
      code: "test-hidden-postman-rollover",
      type: "HOTEL",
      name: "Khách sạn Ẩn Kiểm thử Rollover",
      area: "Hồ Núi Cốc",
      isActive: false,
      options: {
        create: {
          code: "test-hidden-postman-opt",
          name: "Phòng Ẩn",
          unitPriceVnd: 500000n,
          priceStatus: "REFERENCE",
          isActive: false,
          availability: {
            create: { serviceDate: new Date(`${todayIso}T00:00:00.000Z`), capacity: 1, reservedCount: 1, isSimulated: true },
          },
        },
      },
    },
    include: { options: true },
  });

  const nonSimSvc = await prisma.service.create({
    data: {
      code: "test-manual-only-rollover",
      type: "HOTEL",
      name: "Khách sạn Lịch Thực Không Mô Phỏng",
      area: "Hồ Núi Cốc",
      isActive: true,
      options: {
        create: {
          code: "test-manual-only-opt",
          name: "Phòng Mở Tay",
          unitPriceVnd: 700000n,
          priceStatus: "VERIFIED",
          isActive: true,
          availability: {
            create: { serviceDate: new Date(`${todayIso}T00:00:00.000Z`), capacity: 3, reservedCount: 0, isSimulated: false },
          },
        },
      },
    },
    include: { options: true },
  });

  try {
    const sampleOpt = await prisma.serviceOption.findUniqueOrThrow({ where: { code: "dulichcongdoan-twin" } });
    const beforeRow = await prisma.availability.findUniqueOrThrow({
      where: { optionId_serviceDate: { optionId: sampleOpt.id, serviceDate: new Date(`${tomorrowIso}T00:00:00.000Z`) } },
    });

    const run1 = await ensureRollingAvailability(tomorrowIso);
    assert.equal(run1.eligibleOptionCount, 12, "Chỉ 12 phương án chính đang bật được phép sinh lịch");
    assert.equal(run1.insertedCount, 12, "Sang ngày mới phải thêm đúng 12 dòng ngày thứ 30");

    const run2 = await ensureRollingAvailability(tomorrowIso);
    assert.equal(run2.insertedCount, 0, "Chạy lặp không được tạo trùng");

    const afterRow = await prisma.availability.findUniqueOrThrow({
      where: { optionId_serviceDate: { optionId: sampleOpt.id, serviceDate: new Date(`${tomorrowIso}T00:00:00.000Z`) } },
    });
    assert.equal(afterRow.reservedCount, beforeRow.reservedCount, "Không được ghi đè reserved_count");
    assert.equal(await prisma.availability.count({ where: { optionId: hiddenSvc.options[0].id } }), 1);
    assert.equal(await prisma.availability.count({ where: { optionId: nonSimSvc.options[0].id } }), 1);

    const mainOptions = await prisma.serviceOption.findMany({
      where: { isActive: true, service: { isActive: true }, availability: { some: { isSimulated: true } } },
    });
    assert.equal(mainOptions.length, 12);
    for (const opt of mainOptions) {
      const rows = await prisma.availability.findMany({
        where: {
          optionId: opt.id,
          serviceDate: { gte: new Date(`${tomorrowIso}T00:00:00.000Z`), lte: new Date(`${newDay30Iso}T00:00:00.000Z`) },
        },
        orderBy: { serviceDate: "asc" },
      });
      assert.equal(rows.length, 30, `Phương án ${opt.code} phải đủ 30 ngày liên tục`);
      for (let i = 0; i < 30; i += 1) {
        assert.equal(formatIsoDate(rows[i].serviceDate), addDaysIso(tomorrowIso, i));
      }
    }
  } finally {
    await prisma.availability.deleteMany({ where: { serviceDate: new Date(`${newDay30Iso}T00:00:00.000Z`) } });
    await prisma.serviceOption.deleteMany({ where: { serviceId: { in: [hiddenSvc.id, nonSimSvc.id] } } });
    await prisma.service.deleteMany({ where: { id: { in: [hiddenSvc.id, nonSimSvc.id] } } });
  }
}

async function testPostgresChecksInRollback() {
  const habanaOpt = await prisma.serviceOption.findUniqueOrThrow({ where: { code: "habana-double" } });
  const hvgOpt = await prisma.serviceOption.findUniqueOrThrow({ where: { code: "hvg-standard" } });
  const hvgSvc = await prisma.service.findUniqueOrThrow({ where: { code: "hvg" } });
  const todayIso = getTodayVietnamIso();

  // 4 CHECK mới của migration 7.1 (trong transaction và rollback)
  await assertCheckViolation("bookings_status_check", "bookings_status_check", (tx) => tx.$executeRaw`
    INSERT INTO bookings (id, option_id, source, start_date, quantity, contact_name, contact_phone, unit_price_vnd, total_amount_vnd, status, request_key, request_owner)
    VALUES (${crypto.randomUUID()}::uuid, ${hvgOpt.id}::uuid, 'MANUAL', ${todayIso}::date, 31, 'Test', '0900000000', 580000, 17980000, 'INVALID_STATUS', ${crypto.randomUUID()}::uuid, 'guest:0900000000')
  `);
  await assertCheckViolation("UNVERIFIED + non-null price", "service_options_price_status_consistency_check", (tx) => tx.$executeRaw`
    UPDATE service_options SET unit_price_vnd = 500000 WHERE id = ${habanaOpt.id}::uuid
  `);
  await assertCheckViolation("REFERENCE + null price", "service_options_price_status_consistency_check", (tx) => tx.$executeRaw`
    UPDATE service_options SET unit_price_vnd = NULL WHERE id = ${hvgOpt.id}::uuid
  `);
  await assertCheckViolation("duration_days = 0", "services_duration_days_positive_check", (tx) => tx.$executeRaw`
    UPDATE services SET duration_days = 0 WHERE id = ${hvgSvc.id}::uuid
  `);
  await assertCheckViolation("min_guests = 0", "service_options_guest_bounds_check", (tx) => tx.$executeRaw`
    UPDATE service_options SET min_guests = 0 WHERE id = ${hvgOpt.id}::uuid
  `);
  await assertCheckViolation("max_guests < min_guests", "service_options_guest_bounds_check", (tx) => tx.$executeRaw`
    UPDATE service_options SET min_guests = 10, max_guests = 5 WHERE id = ${hvgOpt.id}::uuid
  `);

  // CHECK giá âm, reserved > capacity, quantity <= 0
  await assertCheckViolation("negative price", "service_options_price_non_negative_check", (tx) => tx.$executeRaw`
    UPDATE service_options SET unit_price_vnd = -1 WHERE id = ${hvgOpt.id}::uuid
  `);
  await assertCheckViolation("reserved > capacity", "availability_reserved_bounds_check", (tx) => tx.$executeRaw`
    UPDATE availability SET reserved_count = capacity + 1 WHERE option_id = ${hvgOpt.id}::uuid AND service_date = ${todayIso}::date
  `);
  await assertCheckViolation("quantity = 0", "bookings_quantity_positive_check", (tx) => tx.$executeRaw`
    INSERT INTO bookings (id, option_id, source, start_date, quantity, contact_name, contact_phone, unit_price_vnd, total_amount_vnd, status, request_key, request_owner)
    VALUES (${crypto.randomUUID()}::uuid, ${hvgOpt.id}::uuid, 'MANUAL', ${todayIso}::date, 0, 'Test', '0900000000', 580000, 0, 'CONFIRMED', ${crypto.randomUUID()}::uuid, 'guest:0900000000')
  `);
}

async function main() {
  const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`SELECT current_database()`;
  assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);
  testSchedulerTiming();
  await testRollingDayRollover();
  await testPostgresChecksInRollback();
  assert.equal(await prisma.availability.count(), 360);
  console.log(`PASS 7.1 Integrity (${testDatabaseContext.testDbName}): Scheduler 00:05 Asia/Ho_Chi_Minh, rollover 30 ngày liên tục & 9 ca vi phạm PostgreSQL CHECK (ROLLBACK) đều đạt!`);
}

main().catch((error) => {
  console.error("FAIL stage71IntegrityTest:", error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
