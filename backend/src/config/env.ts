import "dotenv/config";
import { z } from "zod";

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

export const env = parsed.data;
