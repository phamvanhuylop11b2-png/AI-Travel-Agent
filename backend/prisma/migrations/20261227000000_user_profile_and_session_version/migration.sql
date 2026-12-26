-- Migration bổ sung cột hồ sơ, trạng thái hoạt động và quản lý phiên cho bảng users
-- Tương thích 100% dữ liệu hiện có (không xóa hoặc thay đổi bản ghi cũ)

ALTER TABLE "users"
  ADD COLUMN "phone" VARCHAR(20),
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "users"
  ADD CONSTRAINT "users_token_version_positive_check"
  CHECK ("token_version" >= 1);

-- Bảo đảm duy nhất email không phân biệt chữ hoa/thường ở mức PostgreSQL
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" (LOWER("email"));

