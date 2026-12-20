import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { getTodayVietnamIso, parseCalendarDate } from "../utils/dateRange";

export interface PublicServiceFilter {
  keyword?: string;
  type?: "TOUR" | "HOTEL";
  area?: string;
  minPriceVnd?: number;
  maxPriceVnd?: number;
  page: number;
  limit: number;
}

export interface AdminServiceFilter {
  keyword?: string;
  type?: "TOUR" | "HOTEL";
  isActive?: boolean;
  page: number;
  limit: number;
}

function buildOptionPriceFilter(
  minPriceVnd?: number,
  maxPriceVnd?: number
): Prisma.ServiceOptionWhereInput {
  const optionWhere: Prisma.ServiceOptionWhereInput = { isActive: true };
  if (minPriceVnd !== undefined || maxPriceVnd !== undefined) {
    optionWhere.unitPriceVnd = {
      ...(minPriceVnd !== undefined ? { gte: BigInt(minPriceVnd) } : {}),
      ...(maxPriceVnd !== undefined ? { lte: BigInt(maxPriceVnd) } : {}),
    };
  }
  return optionWhere;
}

export async function findPublicServices(filter: PublicServiceFilter) {
  const optionWhere = buildOptionPriceFilter(
    filter.minPriceVnd,
    filter.maxPriceVnd
  );

  const where: Prisma.ServiceWhereInput = {
    isActive: true,
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.area
      ? { area: { contains: filter.area, mode: "insensitive" } }
      : {}),
    ...(filter.keyword
      ? {
          OR: [
            { name: { contains: filter.keyword, mode: "insensitive" } },
            { area: { contains: filter.keyword, mode: "insensitive" } },
            { description: { contains: filter.keyword, mode: "insensitive" } },
            { address: { contains: filter.keyword, mode: "insensitive" } },
          ],
        }
      : {}),
    options: { some: optionWhere },
  };

  const skip = (filter.page - 1) * filter.limit;

  const [items, total] = await prisma.$transaction([
    prisma.service.findMany({
      where,
      include: {
        options: {
          where: optionWhere,
          orderBy: [{ unitPriceVnd: "asc" }, { name: "asc" }],
        },
      },
      orderBy: [{ type: "asc" }, { name: "asc" }],
      skip,
      take: filter.limit,
    }),
    prisma.service.count({ where }),
  ]);

  return { items, total };
}

export async function findPublicServiceById(id: string) {
  const todayDate = parseCalendarDate(getTodayVietnamIso(), "today");
  return prisma.service.findFirst({
    where: { id, isActive: true },
    include: {
      options: {
        where: { isActive: true },
        orderBy: [{ unitPriceVnd: "asc" }, { name: "asc" }],
        include: {
          availability: {
            where: { serviceDate: { gte: todayDate } },
            orderBy: { serviceDate: "asc" },
            take: 60,
          },
        },
      },
    },
  });
}

export async function findAdminServices(filter: AdminServiceFilter) {
  const where: Prisma.ServiceWhereInput = {
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.isActive !== undefined ? { isActive: filter.isActive } : {}),
    ...(filter.keyword
      ? {
          OR: [
            { name: { contains: filter.keyword, mode: "insensitive" } },
            { area: { contains: filter.keyword, mode: "insensitive" } },
            { code: { contains: filter.keyword, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filter.page - 1) * filter.limit;

  const [items, total] = await prisma.$transaction([
    prisma.service.findMany({
      where,
      include: {
        options: { orderBy: [{ name: "asc" }] },
      },
      orderBy: [{ isActive: "desc" }, { type: "asc" }, { name: "asc" }],
      skip,
      take: filter.limit,
    }),
    prisma.service.count({ where }),
  ]);

  return { items, total };
}

export async function findServiceById(id: string) {
  return prisma.service.findUnique({
    where: { id },
    include: {
      options: { orderBy: [{ name: "asc" }] },
    },
  });
}

export async function createService(data: Prisma.ServiceCreateInput) {
  return prisma.service.create({
    data,
    include: { options: true },
  });
}

export async function updateService(
  id: string,
  data: Prisma.ServiceUpdateInput
) {
  return prisma.service.update({
    where: { id },
    data,
    include: {
      options: { orderBy: [{ name: "asc" }] },
    },
  });
}

export async function createServiceOption(
  data: Prisma.ServiceOptionUncheckedCreateInput
) {
  return prisma.serviceOption.create({
    data,
    include: { service: true },
  });
}

export async function findOptionById(id: string) {
  return prisma.serviceOption.findUnique({
    where: { id },
    include: { service: true },
  });
}

export async function updateServiceOption(
  id: string,
  data: Prisma.ServiceOptionUpdateInput
) {
  return prisma.serviceOption.update({
    where: { id },
    data,
    include: { service: true },
  });
}

