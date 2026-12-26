import "dotenv/config";
import { z } from "zod";

const booleanFlagSchema = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      return value.trim().toLowerCase() === "true";
    }
    return undefined;
  });

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1, "Thiếu biến môi trường DATABASE_URL"),
  TEST_DATABASE_URL: z.string().optional(),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET phải có ít nhất 16 ký tự"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  COOKIE_SECURE: booleanFlagSchema,
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(24 * 60 * 60 * 1000)
    .default(15 * 60 * 1000),
  AUTH_LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(1000).default(10),
  AUTH_REGISTER_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(1000).default(5),
  AUTH_PASSWORD_CHANGE_MAX_ATTEMPTS: z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .default(10),
  ADMIN_FULL_NAME: z.string().default("Quản trị hệ thống Travel AI"),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(6).optional(),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.1-flash-lite"),
  SEARCH_API_KEY: z.string().optional().default(""),
  MAX_ADVANCE_BOOKING_DAYS: z.coerce.number().int().min(30).max(730).default(180),
  IDEMPOTENCY_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  BOOKING_TX_MAX_RETRIES: z.coerce.number().int().min(1).max(10).default(3),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Cấu hình biến môi trường (.env) không hợp lệ:");
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

const resolvedCookieSecure =
  parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === "production";

export const env = {
  ...parsed.data,
  COOKIE_SECURE: resolvedCookieSecure,
};
