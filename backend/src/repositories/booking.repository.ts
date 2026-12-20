import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

const bookingInclude = {
  option: {
    include: {
      service: true,
    },
  },
} satisfies Prisma.BookingInclude;

export async function findBookingById(id: string) {
  return prisma.booking.findUnique({
    where: { id },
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

