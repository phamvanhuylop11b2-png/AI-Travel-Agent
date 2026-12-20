-- Bổ sung các ràng buộc miền giá trị (CHECK constraints) mức PostgreSQL.
-- Không xóa hay thay đổi dữ liệu hiện có.

ALTER TABLE "users"
  ADD CONSTRAINT "users_role_check"
  CHECK ("role" IN ('CUSTOMER', 'ADMIN'));

ALTER TABLE "services"
  ADD CONSTRAINT "services_type_check"
  CHECK ("type" IN ('TOUR', 'HOTEL'));

ALTER TABLE "service_options"
  ADD CONSTRAINT "service_options_price_non_negative_check"
  CHECK ("unit_price_vnd" IS NULL OR "unit_price_vnd" >= 0),
  ADD CONSTRAINT "service_options_price_status_check"
  CHECK ("price_status" IN ('VERIFIED', 'REFERENCE', 'UNVERIFIED'));

ALTER TABLE "availability"
  ADD CONSTRAINT "availability_capacity_non_negative_check"
  CHECK ("capacity" >= 0),
  ADD CONSTRAINT "availability_reserved_bounds_check"
  CHECK ("reserved_count" >= 0 AND "reserved_count" <= "capacity");

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_source_check"
  CHECK ("source" IN ('MANUAL', 'CHAT')),
  ADD CONSTRAINT "bookings_quantity_positive_check"
  CHECK ("quantity" > 0),
  ADD CONSTRAINT "bookings_amounts_non_negative_check"
  CHECK ("unit_price_vnd" >= 0 AND "total_amount_vnd" >= 0),
  ADD CONSTRAINT "bookings_date_order_check"
  CHECK ("end_date" IS NULL OR "end_date" > "start_date");

