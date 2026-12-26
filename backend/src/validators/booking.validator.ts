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
  // Endpoint công khai chỉ hỗ trợ nguồn MANUAL; không cho client tự chỉ định nguồn CHAT
  source: z
    .enum(["MANUAL"], {
      message:
        "Endpoint đặt dịch vụ công khai chỉ hỗ trợ nguồn MANUAL; không cho phép tự chỉ định nguồn CHAT hoặc nguồn khác.",
    })
    .optional(),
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

export const lookupBookingByKeySchema = z.object({
  requestKey: z.string().uuid("Mã giao dịch (requestKey) phải là UUID hợp lệ."),
  optionId: z.string().uuid("Mã phương án (optionId) phải là UUID hợp lệ."),
  startDate: isoDateString,
  endDate: isoDateString.nullable().optional(),
  quantity: z
    .number()
    .int("Số lượng phải là số nguyên.")
    .min(1, "Số lượng đặt phải lớn hơn hoặc bằng 1."),
  submittedAt: z
    .string()
    .datetime({ message: "Thời điểm gửi (submittedAt) phải đúng định dạng ISO." })
    .optional(),
});

export const adminBookingListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  source: z.enum(["MANUAL", "CHAT"]).optional(),
});

export const myBookingListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
  type: z.enum(["HOTEL", "TOUR"]).optional(),
});

export type AvailabilityCheckInput = z.infer<typeof availabilityCheckSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type LookupBookingByKeyInput = z.infer<typeof lookupBookingByKeySchema>;
export type AdminBookingListQuery = z.infer<typeof adminBookingListQuerySchema>;
export type MyBookingListQuery = z.infer<typeof myBookingListQuerySchema>;
