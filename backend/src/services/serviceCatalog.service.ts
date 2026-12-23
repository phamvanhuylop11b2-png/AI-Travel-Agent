import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import {
  lockAvailabilityRowsTx,
  upsertAvailabilityRowTx,
} from "../repositories/availability.repository";
import {
  createService,
  createServiceOption,
  findAdminServices,
  findOptionById,
  findPublicServiceById,
  findPublicServices,
  findServiceById,
  updateService,
  updateServiceOption,
} from "../repositories/service.repository";
import { AppError } from "../utils/appError";
import { parseCalendarDate } from "../utils/dateRange";
import {
  serializeAvailability,
  serializeOption,
  serializeServiceDetail,
  serializeServiceSummary,
} from "../utils/jsonFormat";
import type {
  AdminServiceListQuery,
  CreateOptionInput,
  CreateServiceInput,
  PublicServiceListQuery,
  UpdateOptionInput,
  UpdateServiceInput,
  UpsertAvailabilityInput,
} from "../validators/service.validator";

function generateCodeSlug(name: string, maxLength: number): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, Math.max(8, maxLength - 7));
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "item"}-${suffix}`;
}

function toJsonField(
  value: unknown
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

export async function listPublicServices(query: PublicServiceListQuery) {
  const limit = query.limit ?? query.pageSize ?? 12;
  const { items, total } = await findPublicServices({
    keyword: query.keyword,
    type: query.type,
    area: query.area,
    minPriceVnd: query.minPriceVnd,
    maxPriceVnd: query.maxPriceVnd,
    page: query.page,
    limit,
  });

  return {
    data: items.map(serializeServiceSummary),
    meta: {
      page: query.page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPublicServiceDetail(id: string) {
  const service = await findPublicServiceById(id);
  if (!service) {
    throw new AppError(
      404,
      "SERVICE_NOT_FOUND",
      "Không tìm thấy dịch vụ hoặc dịch vụ đã ngừng cung cấp."
    );
  }
  return serializeServiceDetail(service);
}

export async function listAdminServices(query: AdminServiceListQuery) {
  const { items, total } = await findAdminServices(query);
  return {
    data: items.map(serializeServiceDetail),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function createAdminService(input: CreateServiceInput) {
  const code = input.code ?? generateCodeSlug(input.name, 60);
  const created = await createService({
    code,
    type: input.type,
    name: input.name,
    area: input.area,
    address: input.address ?? null,
    addressNote: input.addressNote ?? null,
    contactPhone: input.contactPhone ?? null,
    contactEmail: input.contactEmail ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    coordinatesVerified: input.coordinatesVerified ?? false,
    description: input.description ?? null,
    amenities: toJsonField(input.amenities),
    destinations: toJsonField(input.destinations),
    durationDays: input.durationDays ?? null,
    itinerary: toJsonField(input.itinerary),
    conditions: input.conditions ?? null,
    imageUrl: input.imageUrl ?? null,
    imageAttribution: toJsonField(input.imageAttribution),
    sourceUrls: toJsonField(input.sourceUrls),
    isActive: input.isActive,
  });

  return serializeServiceDetail(created);
}

export async function updateAdminService(
  id: string,
  input: UpdateServiceInput
) {
  const existing = await findServiceById(id);
  if (!existing) {
    throw new AppError(404, "SERVICE_NOT_FOUND", "Không tìm thấy dịch vụ cần cập nhật.");
  }

  const updated = await updateService(id, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.area !== undefined ? { area: input.area } : {}),
    ...(input.address !== undefined ? { address: input.address } : {}),
    ...(input.addressNote !== undefined ? { addressNote: input.addressNote } : {}),
    ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
    ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
    ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
    ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
    ...(input.coordinatesVerified !== undefined
      ? { coordinatesVerified: input.coordinatesVerified }
      : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.amenities !== undefined ? { amenities: toJsonField(input.amenities) } : {}),
    ...(input.destinations !== undefined
      ? { destinations: toJsonField(input.destinations) }
      : {}),
    ...(input.durationDays !== undefined ? { durationDays: input.durationDays } : {}),
    ...(input.itinerary !== undefined ? { itinerary: toJsonField(input.itinerary) } : {}),
    ...(input.conditions !== undefined ? { conditions: input.conditions } : {}),
    ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    ...(input.imageAttribution !== undefined
      ? { imageAttribution: toJsonField(input.imageAttribution) }
      : {}),
    ...(input.sourceUrls !== undefined ? { sourceUrls: toJsonField(input.sourceUrls) } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  return serializeServiceDetail(updated);
}

export async function createAdminOption(
  serviceId: string,
  input: CreateOptionInput
) {
  const service = await findServiceById(serviceId);
  if (!service) {
    throw new AppError(404, "SERVICE_NOT_FOUND", "Không tìm thấy dịch vụ để thêm phương án.");
  }

  const code = input.code ?? generateCodeSlug(`${service.code}-${input.name}`, 80);
  const created = await createServiceOption({
    code,
    serviceId,
    name: input.name,
    unitPriceVnd: input.unitPriceVnd === null ? null : BigInt(input.unitPriceVnd),
    priceStatus: input.priceStatus,
    priceNote: input.priceNote ?? null,
    sourceUrl: input.sourceUrl ?? null,
    minGuests: input.minGuests,
    maxGuests: input.maxGuests ?? null,
    bookingRules: toJsonField(input.bookingRules),
    isActive: input.isActive,
  });

  return serializeOption(created, created.service.type);
}

export async function updateAdminOption(
  optionId: string,
  input: UpdateOptionInput
) {
  const existing = await findOptionById(optionId);
  if (!existing) {
    throw new AppError(404, "OPTION_NOT_FOUND", "Không tìm thấy phương án đặt.");
  }

  const nextPriceStatus = input.priceStatus ?? existing.priceStatus;
  const nextPrice =
    input.unitPriceVnd !== undefined
      ? input.unitPriceVnd
      : existing.unitPriceVnd === null
        ? null
        : Number(existing.unitPriceVnd);

  if (nextPriceStatus === "UNVERIFIED" && nextPrice !== null) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Trạng thái UNVERIFIED yêu cầu unitPriceVnd phải là null."
    );
  }
  if (nextPriceStatus !== "UNVERIFIED" && nextPrice === null) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Phương án có giá xác nhận/tham khảo phải có unitPriceVnd >= 0."
    );
  }

  const nextMinGuests = input.minGuests ?? existing.minGuests;
  const nextMaxGuests =
    input.maxGuests !== undefined ? input.maxGuests : existing.maxGuests;
  if (nextMaxGuests !== null && nextMaxGuests < nextMinGuests) {
    throw new AppError(
      400,
      "INVALID_INPUT",
      "Số khách tối đa (maxGuests) phải lớn hơn hoặc bằng số khách tối thiểu (minGuests)."
    );
  }

  const updated = await updateServiceOption(optionId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.unitPriceVnd !== undefined
      ? {
          unitPriceVnd:
            input.unitPriceVnd === null ? null : BigInt(input.unitPriceVnd),
        }
      : {}),
    ...(input.priceStatus !== undefined ? { priceStatus: input.priceStatus } : {}),
    ...(input.priceNote !== undefined ? { priceNote: input.priceNote } : {}),
    ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
    ...(input.minGuests !== undefined ? { minGuests: input.minGuests } : {}),
    ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
    ...(input.bookingRules !== undefined
      ? { bookingRules: toJsonField(input.bookingRules) }
      : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  return serializeOption(updated, updated.service.type);
}

export async function upsertAdminAvailability(
  optionId: string,
  dateStr: string,
  input: UpsertAvailabilityInput
) {
  const serviceDate = parseCalendarDate(dateStr, "date");
  const existingOption = await findOptionById(optionId);
  if (!existingOption) {
    throw new AppError(404, "OPTION_NOT_FOUND", "Không tìm thấy phương án đặt.");
  }

  const saved = await prisma.$transaction(async (tx) => {
    const locked = await lockAvailabilityRowsTx(tx, optionId, [dateStr]);
    if (locked.length > 0 && input.capacity < locked[0].reserved_count) {
      throw new AppError(
        409,
        "CAPACITY_BELOW_RESERVED",
        `Sức chứa mới (${input.capacity}) không được nhỏ hơn số lượng đã đặt (${locked[0].reserved_count}).`
      );
    }

    return upsertAvailabilityRowTx(tx, {
      optionId,
      serviceDate,
      capacity: input.capacity,
      isSimulated: input.isSimulated ?? false,
      note: input.note ?? null,
    });
  });

  return serializeAvailability(saved);
}

