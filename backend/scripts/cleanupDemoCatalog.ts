import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const POSTMAN_TEST_SERVICE_CODES = ["khach-san-kiem-thu-postman-727456"];

/**
 * Làm sạch an toàn CSDL demo theo Nguyên tắc 7.1:
 * - Ẩn mềm dịch vụ kiểm thử Postman và các service_options liên quan (KHÔNG xóa bookings/availability).
 * - Chỉ gỡ tài khoản kiểm thử customer@travelai.local nếu không gắn đơn đặt nào.
 * - Giữ nguyên toàn bộ lịch sử đơn đặt (gồm cả đơn thử HVG và đơn Postman).
 */
async function cleanupDemoCatalog() {
  const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database()
  `;
  const activeDb = dbRows[0]?.current_database || "unknown";

  const targetServices = await prisma.service.findMany({
    where: { code: { in: POSTMAN_TEST_SERVICE_CODES } },
    include: { options: true },
  });

  for (const svc of targetServices) {
    await prisma.$transaction([
      prisma.serviceOption.updateMany({
        where: { serviceId: svc.id },
        data: { isActive: false },
      }),
      prisma.service.update({
        where: { id: svc.id },
        data: { isActive: false },
      }),
    ]);
    console.log(
      `[DEMO ${activeDb}] Đã ẩn mềm dịch vụ thử '${svc.code}' (${svc.options.length} phương án), giữ nguyên lịch sử bookings & availability.`
    );
  }

  // Không để tài khoản kiểm thử tồn tại trong CSDL demo nếu không gắn đơn đặt nào
  const testUser = await prisma.user.findUnique({
    where: { email: "customer@travelai.local" },
  });
  if (testUser) {
    const linkedBookings = await prisma.booking.count({
      where: { userId: testUser.id },
    });
    if (linkedBookings === 0) {
      await prisma.user.delete({ where: { id: testUser.id } });
      console.log(
        `[DEMO ${activeDb}] Đã gỡ tài khoản kiểm thử customer@travelai.local (0 đơn đặt liên quan).`
      );
    } else {
      console.log(
        `[DEMO ${activeDb}] Giữ nguyên customer@travelai.local vì đang có ${linkedBookings} đơn đặt liên quan.`
      );
    }
  }
}

cleanupDemoCatalog()
  .catch((error) => {
    console.error("FAIL cleanupDemoCatalog:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

