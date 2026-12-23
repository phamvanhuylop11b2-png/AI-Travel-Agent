import "./setupTestEnv";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/config/prisma";
import { formatIsoDate, getTodayVietnamIso } from "../src/utils/dateRange";
import { signAccessToken, verifyAccessToken } from "../src/utils/jwt";
import { comparePassword, hashPassword } from "../src/utils/password";
import { testDatabaseContext } from "./setupTestEnv";

async function verifySeedData() {
  const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database()
  `;
  assert.equal(
    dbRows[0]?.current_database,
    testDatabaseContext.testDbName,
    "verifySeedData phải chạy trên CSDL kiểm thử tách riêng"
  );

  const services = await prisma.service.findMany({
    include: { options: true },
    orderBy: [{ type: "asc" }, { code: "asc" }],
  });

  const hotels = services.filter((s) => s.type === "HOTEL");
  const tours = services.filter((s) => s.type === "TOUR");

  assert.equal(hotels.length, 5, "CSDL test vừa seed phải có đúng 5 khách sạn");
  assert.equal(tours.length, 2, "CSDL test vừa seed phải có đúng 2 tour");

  const hotelOptions = hotels.flatMap((h) => h.options);
  const tourOptions = tours.flatMap((t) => t.options);
  assert.equal(hotelOptions.length, 10, "Phải có đúng 10 loại phòng khách sạn");
  assert.equal(tourOptions.length, 2, "Phải có đúng 2 phương án tour");

  // Kiểm tra chuẩn hóa Công Đoàn, Dạ Hương, Habana, HVG, ATK
  const congDoan = hotels.find((h) => h.code === "dulichcongdoan");
  assert.ok(congDoan?.address?.includes("xã Đại Phúc"), "Công Đoàn phải dùng xã Đại Phúc");
  assert.equal(congDoan?.contactPhone, "0208 3825 312", "Công Đoàn phải dùng đầu số 0208");

  const daHuong = hotels.find((h) => h.code === "dahuong");
  assert.equal(daHuong?.address, "02 Lê Quý Đôn, Thái Nguyên");
  assert.ok(daHuong?.addressNote?.includes("Cần xác minh"), "Dạ Hương phải đánh dấu cần xác minh");

  const hvgOpt = tourOptions.find((o) => o.code === "hvg-standard");
  assert.equal(hvgOpt?.unitPriceVnd, 580000n);
  assert.equal(hvgOpt?.minGuests, 31, "HVG phải áp dụng từ 31 khách");
  assert.equal(hvgOpt?.maxGuests, null);

  const atkOpt = tourOptions.find((o) => o.code === "atk-standard");
  assert.equal(atkOpt?.unitPriceVnd, 950000n);
  assert.equal(atkOpt?.minGuests, 1);
  assert.equal(atkOpt?.maxGuests, null, "ATK không tự đặt giới hạn tối đa 30 khách");

  // Kiểm tra nguồn minh chứng, ảnh riêng từng dịch vụ & không trùng nội dung SHA-256
  const imageUrls = new Set<string>();
  const imageHashes = new Set<string>();
  const frontendPublicDir = path.resolve(__dirname, "../../frontend/public");

  for (const svc of services) {
    const sources = svc.sourceUrls as Array<{ url: string }> | null;
    assert.ok(Array.isArray(sources) && sources.length > 0, `${svc.code} thiếu nguồn minh chứng`);
    assert.ok(svc.imageUrl, `${svc.code} thiếu đường dẫn ảnh`);
    assert.ok(svc.imageAttribution, `${svc.code} thiếu nguồn/bản quyền ảnh`);
    assert.equal(imageUrls.has(svc.imageUrl), false, `Trùng đường dẫn ảnh tại ${svc.code}`);
    imageUrls.add(svc.imageUrl);

    const diskPath = path.join(frontendPublicDir, svc.imageUrl.replace(/^\/+/, ""));
    assert.ok(existsSync(diskPath), `Không tìm thấy tệp ảnh trên đĩa: ${diskPath}`);
    const hash = crypto.createHash("sha256").update(readFileSync(diskPath)).digest("hex");
    assert.equal(imageHashes.has(hash), false, `Phát hiện tệp ảnh trùng nội dung SHA-256 tại ${svc.code}`);
    imageHashes.add(hash);

    assert.equal(svc.coordinatesVerified, false);
    assert.equal(svc.latitude, null);
    assert.equal(svc.longitude, null);
  }

  // Kiểm tra 2 hạng phòng giá UNVERIFIED của Habana
  const unverifiedOptions = hotelOptions.filter((o) => o.priceStatus === "UNVERIFIED");
  assert.equal(unverifiedOptions.length, 2, "Phải có đúng 2 hạng phòng UNVERIFIED (Habana)");
  for (const opt of unverifiedOptions) {
    assert.equal(opt.unitPriceVnd, null);
  }

  // Kiểm tra đúng 360 dòng lịch mô phỏng 30 ngày từ hôm nay (0 ngày quá khứ)
  const todayIso = getTodayVietnamIso();
  const availability = await prisma.availability.findMany({
    include: { option: { include: { service: true } } },
  });
  assert.equal(availability.length, 360, "CSDL test vừa seed phải có đúng 360 dòng lịch (12 x 30)");

  const hotelAvail = availability.filter((a) => a.option.service.type === "HOTEL");
  const tourAvail = availability.filter((a) => a.option.service.type === "TOUR");
  assert.equal(hotelAvail.length, 300);
  assert.equal(tourAvail.length, 60);

  let soldOutHotelDays = 0;
  let soldOutTourDays = 0;
  for (const row of availability) {
    assert.equal(row.isSimulated, true, "Lịch mô phỏng phải giữ isSimulated = true");
    assert.ok(
      formatIsoDate(row.serviceDate) >= todayIso,
      `Phát hiện ngày quá khứ ${formatIsoDate(row.serviceDate)} < ${todayIso}`
    );
    assert.ok(row.reservedCount >= 0 && row.reservedCount <= row.capacity);
    if (row.reservedCount === row.capacity) {
      if (row.option.service.type === "HOTEL") soldOutHotelDays += 1;
      else soldOutTourDays += 1;
    }
  }
  assert.ok(soldOutHotelDays > 0 && soldOutTourDays > 0);

  // Kiểm tra tài khoản kiểm thử + bcrypt + JWT
  const users = await prisma.user.findMany();
  assert.ok(users.some((u) => u.role === "ADMIN"));
  assert.ok(users.some((u) => u.role === "CUSTOMER"));

  const hash = await hashPassword("verify_test_123");
  assert.equal(await comparePassword("verify_test_123", hash), true);
  const token = signAccessToken({ userId: "test", email: "a@b.vn", role: "ADMIN" });
  assert.equal(verifyAccessToken(token).role, "ADMIN");

  console.log(`=== PASS verifySeedData (${testDatabaseContext.testDbName}) ===`);
  console.log(`- 5 khách sạn, 2 tour, 12 phương án, 360 dòng lịch (>= ${todayIso}, 0 quá khứ)`);
  console.log(`- 7 ảnh riêng biệt (7/7 SHA-256 duy nhất), HVG minGuests=31, ATK minGuests=1/maxGuests=null`);
}

verifySeedData()
  .catch((error) => {
    console.error("FAIL verifySeedData:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
