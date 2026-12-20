import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

interface SeedOptionInput {
  code: string;
  name: string;
  unitPriceVnd: number | null;
  priceStatus: "VERIFIED" | "REFERENCE" | "UNVERIFIED";
  priceNote: string | null;
  sourceUrl: string | null;
  isActive: boolean;
}

interface SeedServiceInput {
  code: string;
  type: "HOTEL" | "TOUR";
  name: string;
  area: string;
  address: string | null;
  addressNote: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  latitude: number | null;
  longitude: number | null;
  coordinatesVerified: boolean;
  amenities?: string[];
  destinations?: string[];
  durationDays?: number;
  itinerary?: Array<{ time: string; activity: string }>;
  conditions?: string;
  description: string | null;
  imageUrl: string | null;
  imageAttribution: Record<string, unknown> | null;
  sourceUrls: Array<{ label: string; url: string }>;
  isActive: boolean;
  options: SeedOptionInput[];
}

interface CatalogFile {
  hotels: SeedServiceInput[];
  tours: SeedServiceInput[];
}

interface AvailabilityRecordInput {
  optionCode: string;
  serviceDate: string;
  capacity: number;
  reservedCount: number;
  isSimulated: boolean;
  note: string;
}

interface AvailabilityFile {
  records: AvailabilityRecordInput[];
}

function readJsonFile<T>(relativePath: string): T {
  const fullPath = path.resolve(__dirname, relativePath);
  return JSON.parse(readFileSync(fullPath, "utf8")) as T;
}

async function seedDefaultUsers(): Promise<number> {
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@travelai.local";
  const adminPassword =
    process.env.ADMIN_PASSWORD?.trim() || process.env.SEED_DEFAULT_PASSWORD;
  const adminFullName =
    process.env.ADMIN_FULL_NAME?.trim() || "Quản trị hệ thống Travel AI";

  if (!adminPassword) {
    throw new Error(
      "Thiếu ADMIN_PASSWORD (hoặc SEED_DEFAULT_PASSWORD) trong file .env để tạo tài khoản mẫu."
    );
  }

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const customerPassword =
    process.env.SEED_CUSTOMER_PASSWORD?.trim() || adminPassword;
  const customerHash = await bcrypt.hash(customerPassword, 10);

  const users = [
    {
      fullName: adminFullName,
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
      update: {
        fullName: user.fullName,
        passwordHash: user.passwordHash,
        role: user.role,
      },
      create: user,
    });
  }

  return users.length;
}

async function seedCatalogServices(
  services: SeedServiceInput[]
): Promise<Map<string, string>> {
  const optionIdByCode = new Map<string, string>();

  for (const svc of services) {
    const serviceData = {
      type: svc.type,
      name: svc.name,
      area: svc.area,
      address: svc.address,
      addressNote: svc.addressNote,
      contactPhone: svc.contactPhone,
      contactEmail: svc.contactEmail,
      latitude: svc.latitude,
      longitude: svc.longitude,
      coordinatesVerified: svc.coordinatesVerified,
      description: svc.description,
      amenities: svc.amenities ?? Prisma.DbNull,
      destinations: svc.destinations ?? Prisma.DbNull,
      durationDays: svc.durationDays ?? null,
      itinerary: svc.itinerary ?? Prisma.DbNull,
      conditions: svc.conditions ?? null,
      imageUrl: svc.imageUrl,
      imageAttribution: (svc.imageAttribution ?? Prisma.DbNull) as Prisma.InputJsonValue,
      sourceUrls: svc.sourceUrls as Prisma.InputJsonValue,
      isActive: svc.isActive,
    };

    const savedService = await prisma.service.upsert({
      where: { code: svc.code },
      update: serviceData,
      create: { code: svc.code, ...serviceData },
    });

    for (const opt of svc.options) {
      const optionData = {
        serviceId: savedService.id,
        name: opt.name,
        unitPriceVnd: opt.unitPriceVnd === null ? null : BigInt(opt.unitPriceVnd),
        priceStatus: opt.priceStatus,
        priceNote: opt.priceNote,
        sourceUrl: opt.sourceUrl,
        isActive: opt.isActive,
      };

      const savedOption = await prisma.serviceOption.upsert({
        where: { code: opt.code },
        update: optionData,
        create: { code: opt.code, ...optionData },
      });

      optionIdByCode.set(opt.code, savedOption.id);
    }
  }

  return optionIdByCode;
}

async function seedSimulatedAvailability(
  records: AvailabilityRecordInput[],
  optionIdByCode: Map<string, string>
): Promise<number> {
  const operations = records.map((row) => {
    const optionId = optionIdByCode.get(row.optionCode);
    if (!optionId) {
      throw new Error(`Không tìm thấy phương án với mã: ${row.optionCode}`);
    }
    const serviceDate = new Date(`${row.serviceDate}T00:00:00.000Z`);

    return prisma.availability.upsert({
      where: {
        optionId_serviceDate: { optionId, serviceDate },
      },
      update: {
        capacity: row.capacity,
        reservedCount: row.reservedCount,
        isSimulated: row.isSimulated,
        note: row.note,
      },
      create: {
        optionId,
        serviceDate,
        capacity: row.capacity,
        reservedCount: row.reservedCount,
        isSimulated: row.isSimulated,
        note: row.note,
      },
    });
  });

  await prisma.$transaction(operations);
  return operations.length;
}

async function main() {
  const catalog = readJsonFile<CatalogFile>("data/thaiNguyenCatalog.json");
  const availabilityFile = readJsonFile<AvailabilityFile>(
    "data/simulatedAvailability.json"
  );

  const userCount = await seedDefaultUsers();
  const allServices = [...catalog.hotels, ...catalog.tours];
  const optionIdByCode = await seedCatalogServices(allServices);
  const availabilityCount = await seedSimulatedAvailability(
    availabilityFile.records,
    optionIdByCode
  );

  console.log("=== NẠP DỮ LIỆU SEED THÀNH CÔNG ===");
  console.log(`- Tài khoản kiểm thử: ${userCount}`);
  console.log(`- Khách sạn: ${catalog.hotels.length} | Tour: ${catalog.tours.length}`);
  console.log(`- Tổng phương án (loại phòng & suất tour): ${optionIdByCode.size}`);
  console.log(`- Tổng dòng lịch tồn chỗ mô phỏng: ${availabilityCount}`);
}

main()
  .catch((error) => {
    console.error("Lỗi khi chạy seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

