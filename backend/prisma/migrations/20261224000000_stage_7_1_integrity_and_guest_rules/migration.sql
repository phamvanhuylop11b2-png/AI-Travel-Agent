-- Giai đoạn 7.1: Bổ sung quy tắc số khách cấu hình trên service_options và siết CHECK toàn vẹn PostgreSQL.
-- Không reset hay xóa dữ liệu hiện có.

ALTER TABLE "service_options"
  ADD COLUMN "min_guests" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "max_guests" INTEGER,
  ADD COLUMN "booking_rules" JSONB;

ALTER TABLE "service_options"
  ADD CONSTRAINT "service_options_guest_bounds_check"
  CHECK ("min_guests" >= 1 AND ("max_guests" IS NULL OR "max_guests" >= "min_guests")),
  ADD CONSTRAINT "service_options_price_status_consistency_check"
  CHECK (
    ("price_status" = 'UNVERIFIED' AND "unit_price_vnd" IS NULL)
    OR ("price_status" IN ('VERIFIED', 'REFERENCE') AND "unit_price_vnd" IS NOT NULL)
  );

ALTER TABLE "services"
  ADD CONSTRAINT "services_duration_days_positive_check"
  CHECK ("duration_days" IS NULL OR "duration_days" > 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_status_check"
  CHECK ("status" IN ('CONFIRMED', 'CANCELLED'));

