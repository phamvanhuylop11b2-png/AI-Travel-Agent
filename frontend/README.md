# Travel AI Agent — Frontend Khách hàng

Giao diện Web khách hàng ReactJS + Vite + TypeScript + Tailwind CSS + React Router DOM + Axios + Lucide React + shadcn/ui cho hệ thống tư vấn và đặt dịch vụ du lịch Thái Nguyên & Hồ Núi Cốc.

## Quy ước cấu trúc (Lệnh AI số 1)
- Toàn bộ CSS gom trong `src/styles/` (`index.css`, `base.css`, `layout.css`, `components.css`, `chat.css`, `admin.css`) và chỉ import **một nơi duy nhất** tại `src/main.tsx`.
- Một lớp gọi API duy nhất trong `src/api/httpClient.ts` + `src/api/serviceApi.ts`; component không gọi `fetch`/`axios` trực tiếp.
- Kiểm tra độ dài file code bằng `npm run check:size` (giới hạn <= 500 dòng, mục tiêu < 300 dòng).

## Chạy frontend

### 1. Điều kiện tiên quyết
- Cài đặt **Node.js >= 20**.
- Khởi chạy **Backend API** trước tại `http://localhost:5000`:
  ```powershell
  cd d:\bao_cao_do_an\backend
  npm run dev
  ```

### 2. Cấu hình biến môi trường
Sao chép `.env.example` thành `.env` (mặc định đã trỏ về Backend cục bộ):
```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

### 3. Lệnh cài đặt & chạy
```powershell
cd d:\bao_cao_do_an\frontend
npm install

# Chạy máy chủ phát triển tại http://localhost:5173
npm run dev

# Kiểm tra kích thước file & build production
npm run check:size
npm run build
```

## Danh sách Route (Giai đoạn 5)
- `/` — Trang chủ (Banner, tìm kiếm, địa điểm nổi bật, khách sạn & tour nổi bật, nút mở vỏ khung chat AI)
- `/hotels` — Danh sách khách sạn (tìm kiếm, lọc khu vực/giá, phân trang)
- `/tours` — Danh sách tour du lịch (tìm kiếm, lọc khu vực/giá, phân trang)
- `/services` — Kết quả tìm kiếm tổng hợp (hỗ trợ lọc theo loại, khu vực, khoảng giá)
- `/services/:id` — Chi tiết khách sạn / tour kèm danh sách phương án đặt (options), đặt phòng khách sạn (6.1) và đặt tour (6.2)
- `/bookings/:id` — Trang xác nhận & hiển thị mã đơn đặt phòng / đặt tour thành công (lấy từ Backend API)
