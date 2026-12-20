import { z } from "zod";

const isoDateString = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Ngày phải có định dạng YYYY-MM-DD (VD: 2027-01-15)."
  );

const nonNegativeVnd = z
  .number({ message: "Giá dự kiến phải là số nguyên không âm." })
  .int("Giá dự kiến phải là số nguyên.")
  .min(0, "Giá dự kiến không được âm.");

export const availabilityCheckSchema = z.object({
  optionId: z.string().uuid("Mã phương án (optionId) phải là UUID hợp lệ."),
  startDate: isoDateString,
  endDate: isoDateString.nullable().optional(),
  quantity: z
    .number()
    .int("Số lượng phải là số nguyên.")
    .min(1, "Số lượng đặt phải lớn hơn hoặc bằng 1."),
});

export const createBookingSchema = z.object({
  optionId: z.string().uuid("Mã phương án (optionId) phải là UUID hợp lệ."),
  startDate: isoDateString,
  endDate: isoDateString.nullable().optional(),
  quantity: z
    .number()
    .int("Số lượng phải là số nguyên.")
    .min(1, "Số lượng đặt phải lớn hơn hoặc bằng 1."),
  expectedTotalVnd: nonNegativeVnd.optional(),
  expectedTotal: nonNegativeVnd.optional(),
  source: z
    .enum(["MANUAL", "CHAT"], {
      message: "Nguồn đặt (source) chỉ chấp nhận MANUAL hoặc CHAT.",
    })
    .default("MANUAL"),
  contact: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Họ tên người liên hệ phải có ít nhất 2 ký tự.")
      .max(120),
    phone: z
      .string()
      .trim()
      .min(8, "Số điện thoại liên hệ không hợp lệ.")
      .max(20)
      .regex(/^[0-9+.\-\s()]+$/, "Số điện thoại chứa ký tự không hợp lệ."),
    email: z
      .string()
      .trim()
      .email("Email liên hệ không hợp lệ.")
      .max(254)
      .nullable()
      .optional(),
  }),
});

export const adminBookingListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  source: z.enum(["MANUAL", "CHAT"]).optional(),
});

export type AvailabilityCheckInput = z.infer<typeof availabilityCheckSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type AdminBookingListQuery = z.infer<typeof adminBookingListQuerySchema>;
