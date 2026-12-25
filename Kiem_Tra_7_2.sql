-- Kiem_Tra_7_2.sql
-- Bo cau truy van SELECT chi doc de doi chieu muc 7.2 truc tiep tren pgAdmin.
-- Chi su dung SELECT, khong thay doi du lieu va khong chua ky tu escape Markdown.

-- 1. Kiem tra pham vi 30 ngay lien tuc (tu hom nay den het hom nay + 29) theo mui gio Asia/Ho_Chi_Minh
--    Su dung LEFT JOIN de phat hien phuong an thieu lich va COUNT(DISTINCT service_date).
WITH today_vn AS (
  SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d0
)
SELECT
  s.code AS service_code,
  s.type AS service_type,
  o.code AS option_code,
  COUNT(DISTINCT a.service_date) AS distinct_days_in_30d_window,
  MIN(a.service_date) AS first_day_in_window,
  MAX(a.service_date) AS last_day_in_window,
  CASE
    WHEN COUNT(DISTINCT a.service_date) = 30 THEN 'DU_30_NGAY'
    ELSE 'THIEU_LICH'
  END AS schedule_check
FROM service_options o
INNER JOIN services s ON s.id = o.service_id
CROSS JOIN today_vn t
LEFT JOIN availability a
  ON a.option_id = o.id
  AND a.service_date >= t.d0
  AND a.service_date <= (t.d0 + 29)
WHERE s.is_active = true
  AND o.is_active = true
GROUP BY s.code, s.type, o.code
ORDER BY s.type, o.code;

-- 2. Doi chieu tong hop lich qua khu, lich trong cua so 30 ngay (hom nay -> hom nay + 29),
--    lich vuot qua 30 ngay va so dong lich cua dich vu da an (Postman).
WITH today_vn AS (
  SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d0
)
SELECT
  s.is_active,
  COUNT(a.service_date) AS total_rows,
  COUNT(a.service_date) FILTER (WHERE a.service_date < t.d0) AS past_rows,
  COUNT(a.service_date) FILTER (WHERE a.service_date >= t.d0 AND a.service_date <= (t.d0 + 29)) AS window_30d_rows,
  COUNT(a.service_date) FILTER (WHERE a.service_date > (t.d0 + 29)) AS beyond_30d_rows,
  SUM(a.reserved_count) AS total_reserved_count,
  MIN(a.service_date) AS min_date,
  MAX(a.service_date) AS max_date
FROM services s
INNER JOIN service_options o ON o.service_id = s.id
LEFT JOIN availability a ON a.option_id = o.id
CROSS JOIN today_vn t
GROUP BY s.is_active
ORDER BY s.is_active DESC;

-- 3. Kiem tra toan ven du lieu dat dich vu va ton cho:
--    tong tien khop cong thuc server, khong trung request_key, khong am hoac vuot capacity.
SELECT
  (
    SELECT COUNT(*)
    FROM bookings b
    INNER JOIN service_options o ON o.id = b.option_id
    INNER JOIN services s ON s.id = o.service_id
    WHERE b.total_amount_vnd <> (
      b.unit_price_vnd
      * b.quantity
      * CASE WHEN s.type = 'HOTEL' THEN (b.end_date - b.start_date) ELSE 1 END
    )
  ) AS mismatched_totals,
  (
    SELECT COUNT(*)
    FROM (
      SELECT request_key
      FROM bookings
      GROUP BY request_key
      HAVING COUNT(*) > 1
    ) dup
  ) AS duplicate_request_keys,
  (
    SELECT COUNT(*)
    FROM availability
    WHERE reserved_count < 0
  ) AS negative_reserved,
  (
    SELECT COUNT(*)
    FROM availability
    WHERE reserved_count > capacity
  ) AS over_capacity;

-- 4. Kiem tra danh sach don dat (CONFIRMED / CANCELLED), nguon dat, chu so huu va gia lich su.
SELECT
  b.id,
  s.code AS service_code,
  s.type AS service_type,
  o.code AS option_code,
  b.status,
  b.source,
  b.start_date,
  b.end_date,
  CASE
    WHEN s.type = 'HOTEL' THEN (b.end_date - b.start_date)
    ELSE NULL
  END AS nights,
  b.quantity,
  b.unit_price_vnd,
  b.total_amount_vnd,
  b.request_key,
  b.request_owner,
  b.created_at
FROM bookings b
INNER JOIN service_options o ON o.id = b.option_id
INNER JOIN services s ON s.id = o.service_id
ORDER BY b.created_at DESC;

-- 5. Kiem tra danh muc dich vu dang hoat dong va dich vu da an mem (khong de lot du lieu thu).
SELECT
  COUNT(*) FILTER (WHERE is_active = true AND type = 'HOTEL') AS active_hotels,
  COUNT(*) FILTER (WHERE is_active = true AND type = 'TOUR') AS active_tours,
  COUNT(*) FILTER (WHERE is_active = false) AS hidden_services,
  (SELECT COUNT(*) FROM bookings) AS total_bookings,
  (SELECT COUNT(*) FROM bookings WHERE status = 'CONFIRMED') AS confirmed_bookings,
  (SELECT COUNT(*) FROM bookings WHERE status = 'CANCELLED') AS cancelled_bookings
FROM services;

