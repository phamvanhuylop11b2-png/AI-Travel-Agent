import { z } from "zod";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../utils/password";

const normalizedEmailSchema = z
  .string({ message: "Vui lòng nhập địa chỉ email." })
  .trim()
  .toLowerCase()
  .email("Địa chỉ email không hợp lệ.")
  .max(254, "Địa chỉ email không được vượt quá 254 ký tự.");

const fullNameSchema = z
  .string({ message: "Vui lòng nhập họ và tên." })
  .trim()
  .min(2, "Họ và tên phải có ít nhất 2 ký tự.")
  .max(120, "Họ và tên không được vượt quá 120 ký tự.");

const optionalPhoneSchema = z
  .string()
  .nullable()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  })
  .refine(
    (value) => {
      if (value === undefined || value === null) return true;
      if (value.length < 8 || value.length > 20) return false;
      if (!/^[0-9+.\-\s()]+$/.test(value)) return false;
      const digitsOnly = value.replace(/\D/g, "");
      return digitsOnly.length >= 8 && digitsOnly.length <= 15;
    },
    {
      message:
        "Số điện thoại không hợp lệ (cần từ 8 đến 15 chữ số, tối đa 20 ký tự).",
    }
  );

const newPasswordPolicySchema = z
  .string({ message: "Vui lòng nhập mật khẩu." })
  .min(
    PASSWORD_MIN_LENGTH,
    `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự (khuyến nghị dùng cụm mật khẩu dễ nhớ).`
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`
  )
  .refine((value) => value.trim().length > 0, {
    message: "Mật khẩu không được chỉ gồm khoảng trắng.",
  });

export const loginSchema = z
  .object({
    email: normalizedEmailSchema,
    password: z
      .string({ message: "Vui lòng nhập mật khẩu." })
      .min(1, "Vui lòng nhập mật khẩu.")
      .max(PASSWORD_MAX_LENGTH, "Mật khẩu vượt quá độ dài cho phép."),
  })
  .strict();

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    email: normalizedEmailSchema,
    phone: optionalPhoneSchema,
    password: newPasswordPolicySchema,
    confirmPassword: z.string().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.confirmPassword !== undefined &&
      data.confirmPassword !== data.password
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Xác nhận mật khẩu không khớp.",
      });
    }
  });

export const updateProfileSchema = z
  .object({
    fullName: fullNameSchema.optional(),
    phone: optionalPhoneSchema,
  })
  .strict()
  .refine(
    (data) => data.fullName !== undefined || data.phone !== undefined,
    {
      message: "Cần cung cấp ít nhất họ tên hoặc số điện thoại để cập nhật.",
    }
  );

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ message: "Vui lòng nhập mật khẩu hiện tại." })
      .min(1, "Vui lòng nhập mật khẩu hiện tại.")
      .max(PASSWORD_MAX_LENGTH, "Mật khẩu hiện tại vượt quá độ dài cho phép."),
    newPassword: newPasswordPolicySchema,
    confirmNewPassword: z.string().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.confirmNewPassword !== undefined &&
      data.confirmNewPassword !== data.newPassword
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmNewPassword"],
        message: "Xác nhận mật khẩu mới không khớp.",
      });
    }
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
      });
    }
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
