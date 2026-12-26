import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

const bookingInclude = {
  option: {
    include: {
      service: true,
    },
  },
} satisfies Prisma.BookingInclude;

export interface LockedBookingRow {
  id: string;
  option_id: string;
  status: string;
  start_date: Date;
  end_date: Date | null;
  quantity: number;
  service_type: string;
}

export async function findBookingById(id: string) {
  return prisma.booking.findUnique({
    where: { id },
    include: bookingInclude,
  });
}

export async function lockBookingByIdTx(
  tx: Prisma.TransactionClient,
  id: string
): Promise<LockedBookingRow | null> {
  const rows = await tx.$queryRaw<LockedBookingRow[]>(Prisma.sql`
    SELECT
      b.id::text AS id,
      b.option_id::text AS option_id,
      b.status,
      b.start_date,
      b.end_date,
      b.quantity,
      s.type AS service_type
    FROM bookings b
    INNER JOIN service_options o ON o.id = b.option_id
    INNER JOIN services s ON s.id = o.service_id
    WHERE b.id = ${id}::uuid
    FOR UPDATE OF b
  `);
  return rows[0] ?? null;
}

export async function updateBookingStatusTx(
  tx: Prisma.TransactionClient,
  id: string,
  status: "CONFIRMED" | "CANCELLED"
) {
  return tx.booking.update({
    where: { id },
    data: { status },
    include: bookingInclude,
  });
}

export async function findBookingByRequestKey(requestKey: string) {
  return prisma.booking.findUnique({
    where: { requestKey },
    include: bookingInclude,
  });
}

export async function findBookingByRequestKeyTx(
  tx: Prisma.TransactionClient,
  requestKey: string
) {
  return tx.booking.findUnique({
    where: { requestKey },
    include: bookingInclude,
  });
}

export async function createBookingTx(
  tx: Prisma.TransactionClient,
  data: Prisma.BookingUncheckedCreateInput
) {
  return tx.booking.create({
    data,
    include: bookingInclude,
  });
}

export async function findAdminBookings(filter: {
  page: number;
  limit: number;
  source?: "MANUAL" | "CHAT";
}) {
  const where: Prisma.BookingWhereInput = {
    ...(filter.source ? { source: filter.source } : {}),
  };

  const skip = (filter.page - 1) * filter.limit;

  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: filter.limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return { items, total };
}

/**
 * Chỉ truy vấn đơn đặt gắn trực tiếp với userId của phiên đang đăng nhập.
 * Tuyệt đối không đối chiếu theo email hoặc số điện thoại để tránh liên kết nhầm đơn khách vãng lai.
 */
export async function findUserBookings(
  userId: string,
  filter: {
    page: number;
    limit: number;
    status?: "CONFIRMED" | "CANCELLED";
    type?: "HOTEL" | "TOUR";
  }
) {
  const where: Prisma.BookingWhereInput = {
    userId,
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.type
      ? {
          option: {
            service: {
              type: filter.type,
            },
          },
        }
      : {}),
  };

  const skip = (filter.page - 1) * filter.limit;

  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { createdAt: "desc" },
      skip,
      take: filter.limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return { items, total };
}

