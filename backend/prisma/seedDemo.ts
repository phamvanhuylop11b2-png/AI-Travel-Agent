import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";
import { buildRollingAvailability } from "./availabilityBuilder";
import { readCatalogFile, upsertCatalogServices } from "./catalogSeeder";

const prisma = new PrismaClient();

async function seedDemoAdmin(): Promise<string> {
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  const adminFullName =
    process.env.ADMIN_FULL_NAME?.trim() || "Quản trị hệ thống Travel AI";

  if (!adminPassword) {
    throw new Error("Thiếu ADMIN_PASSWORD trong .env để khởi tạo quản trị viên demo.");
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { fullName: adminFullName, passwordHash, role: "ADMIN" },
    create: {
      fullName: adminFullName,
      email: adminEmail,
      passwordHash,
      role: "ADMIN",
    },
  });

  return adminEmail;
}

/**
 * Seed DEMO idempotent:
 * - Chỉ tạo 1 tài khoản ADMIN (KHÔNG tạo tài khoản kiểm thử trong CSDL demo).
 * - Cập nhật chuẩn hóa 5 khách sạn + 2 tour + 12 phương án.
 * - Bổ sung lịch 30 ngày tới theo Asia/Ho_Chi_Minh bằng skipDuplicates (KHÔNG ghi đè reserved_count, KHÔNG xóa lịch sử).
 */
export async function runSeedDemo(): Promise<void> {
  try {
    const catalog = readCatalogFile();
    const adminEmail = await seedDemoAdmin();

    const allServices = [...catalog.hotels, ...catalog.tours];
    const optionTargets = await upsertCatalogServices(prisma, allServices);

    const { startDateIso, endDateIso, records } =
      buildRollingAvailability(optionTargets);

    const inserted = await prisma.availability.createMany({
      data: records,
      skipDuplicates: true,
    });

    console.log("=== SEED CSDL DEMO THÀNH CÔNG (IDEMPOTENT, KHÔNG MẤT DỮ LIỆU) ===");
    console.log(`- Quản trị viên demo: ${adminEmail} (không tạo tài khoản test)`);
    console.log(
      `- Danh mục: ${catalog.hotels.length} khách sạn, ${catalog.tours.length} tour, ${optionTargets.length} phương án`
    );
    console.log(
      `- Cửa sổ lịch mô phỏng 30 ngày: ${startDateIso} → ${endDateIso} | Thêm mới: ${inserted.count} dòng (giữ nguyên các ngày đã có & reserved_count)`
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runSeedDemo().catch((error) => {
    console.error("Lỗi khi chạy seedDemo:", error);
    process.exitCode = 1;
  });
}
