import { z } from "zod";

const serviceTypeEnum = z.enum(["TOUR", "HOTEL"]);
const priceStatusEnum = z.enum(["VERIFIED", "REFERENCE", "UNVERIFIED"]);

const sourceUrlItemSchema = z.object({
  label: z.string().trim().min(1).max(120),
  url: z.string().trim().url("Đường dẫn nguồn phải là URL hợp lệ."),
});

const itineraryItemSchema = z.object({
  time: z.string().trim().min(1).max(20),
  activity: z.string().trim().min(1).max(500),
});

export const uuidParamSchema = z.object({
  id: z.string().uuid("Mã định danh phải là UUID hợp lệ."),
});

export const optionDateParamSchema = z.object({
  id: z.string().uuid("Mã phương án phải là UUID hợp lệ."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải đúng định dạng YYYY-MM-DD."),
});

export const publicServiceListQuerySchema = z
  .object({
    keyword: z.string().trim().max(120).optional(),
    type: serviceTypeEnum.optional(),
    area: z.string().trim().max(100).optional(),
    minPriceVnd: z.coerce
      .number()
      .int("Giá tối thiểu phải là số nguyên.")
      .min(0, "Giá tối thiểu không được âm.")
      .optional(),
    maxPriceVnd: z.coerce
      .number()
      .int("Giá tối đa phải là số nguyên.")
      .min(0, "Giá tối đa không được âm.")
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
  })
  .refine(
    (q) =>
      q.minPriceVnd === undefined ||
      q.maxPriceVnd === undefined ||
      q.minPriceVnd <= q.maxPriceVnd,
    {
      message: "Giá tối thiểu (minPriceVnd) không được lớn hơn giá tối đa (maxPriceVnd).",
      path: ["minPriceVnd"],
    }
  );

export const adminServiceListQuerySchema = z.object({
  keyword: z.string().trim().max(120).optional(),
  type: serviceTypeEnum.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createServiceSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .regex(/^[a-z0-9-]+$/, "Mã code chỉ gồm chữ thường, số và dấu gạch ngang.")
      .optional(),
    type: serviceTypeEnum,
    name: z.string().trim().min(2, "Tên dịch vụ phải có ít nhất 2 ký tự.").max(160),
    area: z.string().trim().min(2, "Khu vực phải có ít nhất 2 ký tự.").max(100),
    address: z.string().trim().max(255).nullable().optional(),
    addressNote: z.string().trim().max(500).nullable().optional(),
    contactPhone: z.string().trim().max(30).nullable().optional(),
    contactEmail: z.string().trim().email().max(254).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    coordinatesVerified: z.boolean().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    amenities: z.array(z.string().trim().min(1).max(80)).nullable().optional(),
    destinations: z.array(z.string().trim().min(1).max(100)).nullable().optional(),
    durationDays: z.number().int().min(1).max(30).nullable().optional(),
    itinerary: z.array(itineraryItemSchema).nullable().optional(),
    conditions: z.string().trim().max(1500).nullable().optional(),
    imageUrl: z.string().trim().max(1000).nullable().optional(),
    imageAttribution: z.record(z.string(), z.unknown()).nullable().optional(),
    sourceUrls: z.array(sourceUrlItemSchema).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) =>
      (data.latitude == null && data.longitude == null) ||
      (data.latitude != null && data.longitude != null),
    {
      message: "Tọa độ latitude và longitude phải cung cấp đủ cả cặp hoặc cùng để trống.",
      path: ["latitude"],
    }
  );

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    area: z.string().trim().min(2).max(100).optional(),
    address: z.string().trim().max(255).nullable().optional(),
    addressNote: z.string().trim().max(500).nullable().optional(),
    contactPhone: z.string().trim().max(30).nullable().optional(),
    contactEmail: z.string().trim().email().max(254).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    coordinatesVerified: z.boolean().optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    amenities: z.array(z.string().trim().min(1).max(80)).nullable().optional(),
    destinations: z.array(z.string().trim().min(1).max(100)).nullable().optional(),
    durationDays: z.number().int().min(1).max(30).nullable().optional(),
    itinerary: z.array(itineraryItemSchema).nullable().optional(),
    conditions: z.string().trim().max(1500).nullable().optional(),
    imageUrl: z.string().trim().max(1000).nullable().optional(),
    imageAttribution: z.record(z.string(), z.unknown()).nullable().optional(),
    sourceUrls: z.array(sourceUrlItemSchema).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Cần cung cấp ít nhất một trường để cập nhật.",
  })
  .refine(
    (data) =>
      (data.latitude === undefined && data.longitude === undefined) ||
      (data.latitude === null && data.longitude === null) ||
      (typeof data.latitude === "number" && typeof data.longitude === "number"),
    {
      message: "Khi cập nhật tọa độ cần truyền đủ cả latitude và longitude.",
      path: ["latitude"],
    }
  );

export const createOptionSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9-]+$/, "Mã code phương án chỉ gồm chữ thường, số và dấu gạch ngang.")
      .optional(),
    name: z.string().trim().min(2, "Tên phương án phải có ít nhất 2 ký tự.").max(120),
    unitPriceVnd: z
      .number()
      .int("Đơn giá phải là số nguyên VNĐ.")
      .min(0, "Đơn giá không được nhỏ hơn 0.")
      .nullable(),
    priceStatus: priceStatusEnum.default("REFERENCE"),
    priceNote: z.string().trim().max(500).nullable().optional(),
    sourceUrl: z.string().trim().url().max(1000).nullable().optional(),
    minGuests: z.number().int().min(1).default(1),
    maxGuests: z.number().int().min(1).nullable().optional(),
    bookingRules: z.record(z.string(), z.unknown()).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (opt) =>
      opt.maxGuests === undefined ||
      opt.maxGuests === null ||
      opt.maxGuests >= opt.minGuests,
    {
      message: "maxGuests phải lớn hơn hoặc bằng minGuests.",
      path: ["maxGuests"],
    }
  )
  .refine(
    (opt) =>
      (opt.priceStatus === "UNVERIFIED" && opt.unitPriceVnd === null) ||
      (opt.priceStatus !== "UNVERIFIED" && opt.unitPriceVnd !== null),
    {
      message:
        "Nếu priceStatus là UNVERIFIED thì unitPriceVnd phải để null; ngược lại bắt buộc có giá >= 0.",
      path: ["unitPriceVnd"],
    }
  );

export const updateOptionSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    unitPriceVnd: z
      .number()
      .int("Đơn giá phải là số nguyên VNĐ.")
      .min(0, "Đơn giá không được nhỏ hơn 0.")
      .nullable()
      .optional(),
    priceStatus: priceStatusEnum.optional(),
    priceNote: z.string().trim().max(500).nullable().optional(),
    sourceUrl: z.string().trim().url().max(1000).nullable().optional(),
    minGuests: z.number().int().min(1).optional(),
    maxGuests: z.number().int().min(1).nullable().optional(),
    bookingRules: z.record(z.string(), z.unknown()).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Cần cung cấp ít nhất một trường để cập nhật phương án.",
  });

export const upsertAvailabilitySchema = z.object({
  capacity: z
    .number()
    .int("Sức chứa phải là số nguyên.")
    .min(0, "Sức chứa không được nhỏ hơn 0."),
  isSimulated: z.boolean().optional(),
  note: z.string().trim().max(160).nullable().optional(),
});

export type PublicServiceListQuery = z.infer<typeof publicServiceListQuerySchema>;
export type AdminServiceListQuery = z.infer<typeof adminServiceListQuerySchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type CreateOptionInput = z.infer<typeof createOptionSchema>;
export type UpdateOptionInput = z.infer<typeof updateOptionSchema>;
export type UpsertAvailabilityInput = z.infer<typeof upsertAvailabilitySchema>;

