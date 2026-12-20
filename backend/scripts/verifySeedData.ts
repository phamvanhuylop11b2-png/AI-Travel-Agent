import assert from "node:assert/strict";
import { prisma } from "../src/config/prisma";
import { signAccessToken, verifyAccessToken } from "../src/utils/jwt";
import { comparePassword, hashPassword } from "../src/utils/password";

async function verifySeedData() {
  const services = await prisma.service.findMany({
    include: { options: true },
    orderBy: [{ type: "asc" }, { code: "asc" }],
  });

  const hotels = services.filter((s) => s.type === "HOTEL");
  const tours = services.filter((s) => s.type === "TOUR");

  assert.equal(hotels.length, 5, "Phải có đúng 5 khách sạn");
  assert.equal(tours.length, 2, "Phải có đúng 2 tour");

  const hotelOptions = hotels.flatMap((h) => h.options);
  const tourOptions = tours.flatMap((t) => t.options);
  assert.equal(hotelOptions.length, 10, "Phải có đúng 10 loại phòng khách sạn");
  assert.equal(tourOptions.length, 2, "Phải có đúng 2 phương án tour");

  // Kiểm tra nguồn minh chứng, giấy phép ảnh và không tự bịa tọa độ
  for (const svc of services) {
    const sources = svc.sourceUrls as Array<{ url: string }> | null;
    assert.ok(
      Array.isArray(sources) && sources.length > 0,
      `Dịch vụ ${svc.code} thiếu nguồn minh chứng`
    );
    assert.ok(svc.imageUrl, `Dịch vụ ${svc.code} thiếu đường dẫn ảnh`);
    assert.ok(svc.imageAttribution, `Dịch vụ ${svc.code} thiếu thông tin bản quyền ảnh`);
    assert.equal(svc.coordinatesVerified, false);
    assert.equal(svc.latitude, null);
    assert.equal(svc.longitude, null);
  }

  // Kiểm tra đánh dấu giá chưa xác minh (Khách sạn Habana)
  const unverifiedOptions = hotelOptions.filter(
    (o) => o.priceStatus === "UNVERIFIED"
  );
  assert.equal(
    unverifiedOptions.length,
    2,
    "Phải có đúng 2 hạng phòng giá chưa xác minh (Habana)"
  );
  for (const opt of unverifiedOptions) {
    assert.equal(opt.unitPriceVnd, null, "Giá chưa xác minh phải lưu null");
    assert.ok(opt.priceNote?.includes("Chưa xác minh"));
  }

  // Kiểm tra lịch trình của 2 tour
  for (const tour of tours) {
    const itinerary = tour.itinerary as Array<{ time: string; activity: string }> | null;
    assert.ok(
      Array.isArray(itinerary) && itinerary.length >= 5,
      `Tour ${tour.code} phải có đầy đủ lịch trình theo giờ`
    );
  }

  // Kiểm tra 360 dòng tồn chỗ mô phỏng (300 phòng + 60 tour)
  const availability = await prisma.availability.findMany({
    include: { option: { include: { service: true } } },
  });
  assert.equal(availability.length, 360, "Phải có đủ 360 dòng tồn chỗ 30 ngày");

  const hotelAvail = availability.filter((a) => a.option.service.type === "HOTEL");
  const tourAvail = availability.filter((a) => a.option.service.type === "TOUR");
  assert.equal(hotelAvail.length, 300, "Phải có 300 dòng lịch phòng");
  assert.equal(tourAvail.length, 60, "Phải có 60 dòng chỗ tour");

  let soldOutHotelDays = 0;
  let soldOutTourDays = 0;

  for (const row of availability) {
    assert.equal(row.isSimulated, true, "Tất cả tồn chỗ kiểm thử phải đánh dấu isSimulated=true");
    assert.ok(
      row.reservedCount >= 0 && row.reservedCount <= row.capacity,
      `Vi phạm ràng buộc 0 <= reservedCount <= capacity tại ${row.option.code}`
    );
    if (row.reservedCount === row.capacity) {
      if (row.option.service.type === "HOTEL") soldOutHotelDays += 1;
      else soldOutTourDays += 1;
    }
  }

  assert.ok(soldOutHotelDays > 0, "Cần có ngày hết phòng (remaining = 0) để kiểm thử");
  assert.ok(soldOutTourDays > 0, "Cần có ngày hết chỗ tour (remaining = 0) để kiểm thử");

  // Kiểm tra tài khoản mẫu + bcrypt + JWT
  const users = await prisma.user.findMany();
  assert.ok(users.some((u) => u.role === "ADMIN"), "Phải có tài khoản ADMIN");
  assert.ok(users.some((u) => u.role === "CUSTOMER"), "Phải có tài khoản CUSTOMER");

  const hash = await hashPassword("verify_test_123");
  assert.equal(await comparePassword("verify_test_123", hash), true);
  const token = signAccessToken({ userId: "test", email: "a@b.vn", role: "ADMIN" });
  assert.equal(verifyAccessToken(token).role, "ADMIN");

  console.log("=== KẾT QUẢ KIỂM TRA DỮ LIỆU POSTGRESQL SAU SEED ===");
  console.log(`- Khách sạn: ${hotels.length} (10 hạng phòng, trong đó ${unverifiedOptions.length} hạng giá UNVERIFIED)`);
  console.log(`- Tour: ${tours.length} (2 phương án kèm lịch trình chi tiết)`);
  console.log(`- Tồn chỗ mô phỏng (isSimulated=true): ${availability.length} dòng (${hotelAvail.length} phòng + ${tourAvail.length} tour)`);
  console.log(`- Ngày hết chỗ mô phỏng để test: ${soldOutHotelDays} dòng phòng, ${soldOutTourDays} dòng tour`);
  console.log(`- Tài khoản mẫu: ${users.length} (ADMIN & CUSTOMER)`);
  console.log("PASS: Toàn bộ dữ liệu PostgreSQL, ràng buộc và auth utilities đều hợp lệ!");
}

verifySeedData()
  .catch((error) => {
    console.error("FAIL:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

