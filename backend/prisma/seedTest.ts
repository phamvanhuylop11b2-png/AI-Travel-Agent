import "../scripts/setupTestEnv";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import { testDatabaseContext } from "../scripts/setupTestEnv";
import { buildRollingAvailability } from "./availabilityBuilder";
import { readCatalogFile, upsertCatalogServices } from "./catalogSeeder";

const prisma = new PrismaClient();

async function seedTestUsers(): Promise<number> {
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "Admin@2026";
  const customerPassword =
    process.env.SEED_CUSTOMER_PASSWORD?.trim() || adminPassword;

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const customerHash = await bcrypt.hash(customerPassword, 10);

  const users = [
    {
      fullName: process.env.ADMIN_FULL_NAME?.trim() || "Quản trị hệ thống Travel AI",
      email: adminEmail,
      passwordHash: adminHash,
      role: "ADMIN",
    },
    {
      fullName: "Khách hàng kiểm thử",
      email: "customer@travelai.local",
      passwordHash: customerHash,
      role: "CUSTOMER",
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { fullName: user.fullName, passwordHash: user.passwordHash, role: user.role },
      create: user,
    });
  }

  return users.length;
}

/**
 * Seed KIỂM THỬ (CHỈ chạy trên TEST_DATABASE_URL, bị chặn tuyệt đối nếu trỏ vào CSDL demo).
 * Tạo trạng thái sạch chuẩn xác: 5 khách sạn, 2 tour, 12 phương án, đúng 360 dòng lịch từ hôm nay.
 */
async function runSeedTest() {
  const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database()
  `;
  const activeDb = dbRows[0]?.current_database || "";
  assert.equal(
    activeDb,
    testDatabaseContext.testDbName,
    `CẤM chạy seedTest ngoài CSDL test (${testDatabaseContext.testDbName}), hiện tại: ${activeDb}`
  );

  // Dọn sạch CSDL test trước khi nạp bộ fixture chuẩn
  await prisma.booking.deleteMany();
  await prisma.availability.deleteMany();
  await prisma.serviceOption.deleteMany();
  await prisma.service.deleteMany();
  await prisma.user.deleteMany();

  const userCount = await seedTestUsers();
  const catalog = readCatalogFile();
  const allServices = [...catalog.hotels, ...catalog.tours];
  const optionTargets = await upsertCatalogServices(prisma, allServices);

  const { startDateIso, endDateIso, records } =
    buildRollingAvailability(optionTargets);

  await prisma.availability.createMany({ data: records });

  console.log(`=== SEED CSDL KIỂM THỬ (${activeDb}) THÀNH CÔNG ===`);
  console.log(`- Tài khoản kiểm thử (ADMIN + CUSTOMER): ${userCount}`);
  console.log(
    `- Danh mục: ${catalog.hotels.length} khách sạn, ${catalog.tours.length} tour, ${optionTargets.length} phương án`
  );
  console.log(
    `- Lịch mô phỏng 30 ngày: ${records.length} dòng (${startDateIso} → ${endDateIso}, 0 ngày quá khứ)`
  );
}

runSeedTest()
  .catch((error) => {
    console.error("FAIL seedTest:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

