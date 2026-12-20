# Travel AI Agent — Backend API

Backend Node.js + ExpressJS + TypeScript + Prisma ORM + PostgreSQL cho hệ thống tư vấn và đặt dịch vụ du lịch thông minh ứng dụng AI Agent.

## Cấu trúc thư mục
```text
backend/
├── prisma/
│   └── schema.prisma            # 5 bảng theo ERD Tuần 3 (users, services, service_options, availability, bookings)
├── src/
│   ├── ai/                      # Tích hợp LLM & Function Calling Tools
│   ├── config/
│   │   ├── env.ts               # Đọc & kiểm tra biến môi trường bằng dotenv + Zod
│   │   └── prisma.ts            # PrismaClient kết nối PostgreSQL
│   ├── controllers/
│   │   └── health.controller.ts # Kiểm tra server & kết nối DB
│   ├── middlewares/
│   │   ├── auth.middleware.ts   # Xác thực JWT & phân quyền CUSTOMER / ADMIN
│   │   ├── error.middleware.ts  # Xử lý lỗi tập trung chuẩn /api/v1
│   │   └── validate.middleware.ts # Kiểm tra đầu vào bằng Zod
│   ├── routes/
│   │   ├── index.ts
│   │   └── health.routes.ts
│   ├── services/                # Business logic
│   ├── utils/
│   │   ├── appError.ts
│   │   ├── jwt.ts
│   │   └── password.ts          # Hash & so sánh mật khẩu bằng bcrypt
│   ├── validators/              # Zod schemas
│   ├── app.ts
│   └── server.ts
├── .env                         # Không đẩy lên Git (đã khai báo trong .gitignore)
├── .env.example
├── .gitignore
├── package.json
└── tsconfig.json
```

## Lệnh chạy
```powershell
# Chạy chế độ phát triển (tự reload khi sửa code)
npm run dev

# Kiểm tra schema Prisma & sinh Prisma Client
npm run prisma:validate
npm run prisma:generate

# Biên dịch TypeScript sang dist/ và chạy bản build
npm run build
npm start
```

## Endpoint kiểm tra nhanh
- `GET http://localhost:5000/` — Thông tin dịch vụ Backend.
- `GET http://localhost:5000/api/v1/health` — Kiểm tra server và trạng thái kết nối PostgreSQL (`database: "connected"`).

