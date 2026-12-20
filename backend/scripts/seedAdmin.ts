import "dotenv/config";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/utils/password";

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  const fullName =
    process.env.ADMIN_FULL_NAME?.trim() || "Quản trị hệ thống Travel AI";

  if (!email || !password) {
    throw new Error(
      "Thiếu ADMIN_EMAIL hoặc ADMIN_PASSWORD trong biến môi trường (.env)."
    );
  }

  if (password.length < 6) {
    throw new Error("ADMIN_PASSWORD phải có ít nhất 6 ký tự.");
  }

  const passwordHash = await hashPassword(password);

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      fullName,
      passwordHash,
      role: "ADMIN",
    },
    create: {
      fullName,
      email,
      passwordHash,
      role: "ADMIN",
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  console.log("=== SEED TÀI KHOẢN ADMIN THÀNH CÔNG ===");
  console.log(`- ID: ${admin.id}`);
  console.log(`- Email: ${admin.email}`);
  console.log(`- Role: ${admin.role}`);
}

seedAdmin()
  .catch((error) => {
    console.error("Lỗi seed ADMIN:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

