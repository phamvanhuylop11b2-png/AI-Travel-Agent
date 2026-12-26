import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { comparePassword } from "../src/utils/password";
import { createCookieJar, rawApiRequest } from "./authTestHelpers";

const ALLOWED_ORIGIN = "http://127.0.0.1:5174";
const EVIL_ORIGIN = "https://evil-attacker.example";

export interface AuthSecurityCheckResult {
  customerAId: string;
  customerAEmail: string;
  customerAPassword: string;
  customerBId: string;
  customerBEmail: string;
  customerBPassword: string;
  customerAJar: ReturnType<typeof createCookieJar>;
  customerBJar: ReturnType<typeof createCookieJar>;
  adminToken: string;
}

export async function runAuthSecurityChecks(
  baseUrl: string,
  prisma: PrismaClient
): Promise<AuthSecurityCheckResult> {
  const emailA = "khachhang.a@example.com";
  const passA = "DuLichThaiNguyen-HoNuiCoc-2026!";
  const emailB = "khachhang.b@example.com";
  const passB = "KhamPhaATK-DinhHoa-ThaiNguyen-2026!";

  // TC-AUTH-03, 04, 05, 18: Email sai, mật khẩu <15 / khoảng trắng, confirm sai, leo thang ADMIN/isActive
  const invalidPayloads = [
    { fullName: "Email Lỗi", email: "khong-phai-email", password: passA, confirmPassword: passA },
    { fullName: "Pass Ngắn", email: "short@example.com", password: "12345678901234", confirmPassword: "12345678901234" },
    { fullName: "Pass Trống", email: "blank@example.com", password: "                 ", confirmPassword: "                 " },
    { fullName: "Sai Xác Nhận", email: "mismatch@example.com", password: passA, confirmPassword: `${passA}-x` },
    { fullName: "Leo Thang Role", email: "esc1@example.com", password: passA, confirmPassword: passA, role: "ADMIN" },
    { fullName: "Leo Thang Active", email: "esc2@example.com", password: passA, confirmPassword: passA, isActive: false },
  ];
  for (const payload of invalidPayloads) {
    const res = await rawApiRequest(baseUrl, "POST", "/api/v1/auth/register", { body: payload });
    assert.equal(res.status, 400);
  }

  // TC-AUTH-01: Đăng ký thành công, chuẩn hóa email lowercase/trim, không trả passwordHash
  const regARes = await rawApiRequest<{ data: { user: Record<string, unknown> } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/register",
    {
      headers: { Origin: ALLOWED_ORIGIN },
      body: {
        fullName: "Nguyễn Minh Anh",
        email: `  ${emailA.toUpperCase()}  `,
        phone: "0912345678",
        password: passA,
        confirmPassword: passA,
      },
    }
  );
  assert.equal(regARes.status, 201);
  assert.equal(regARes.body.data.user.email, emailA);
  assert.equal(regARes.body.data.user.role, "CUSTOMER");
  assert.equal(regARes.body.data.user.isActive, true);
  assert.equal("passwordHash" in regARes.body.data.user, false);

  const dbUserA = await prisma.user.findUnique({ where: { email: emailA } });
  assert.ok(dbUserA && dbUserA.passwordHash.startsWith("sha256-bcrypt$"));
  assert.equal(await comparePassword(passA, dbUserA.passwordHash), true);

  // TC-AUTH-02: Email trùng (viết hoa) -> 409 EMAIL_ALREADY_EXISTS
  const dupRes = await rawApiRequest<{ error: { code: string } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/register",
    { body: { fullName: "Trùng", email: emailA.toUpperCase(), password: passA, confirmPassword: passA } }
  );
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.error.code, "EMAIL_ALREADY_EXISTS");

  // TC-AUTH-04 (nâng cao): Cụm mật khẩu dài > 72 byte UTF-8 không bị cắt ngắn
  const prefix = "Cum-Mat-Khau-Du-Lich-Thai-Nguyen-Dai-Hon-72-Byte-Khong-Bi-Cat-Ngan-0000000";
  const longPass1 = `${prefix}-PHAN-A`;
  const longPass2 = `${prefix}-PHAN-B`;
  assert.ok(Buffer.byteLength(longPass1, "utf8") > 75);
  assert.equal(
    (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/register", {
      body: { fullName: "Khách Pass Dài", email: "longpass@example.com", password: longPass1, confirmPassword: longPass1 },
    })).status,
    201
  );
  assert.equal(
    (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: "longpass@example.com", password: longPass2 },
    })).status,
    401
  );
  assert.equal(
    (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      body: { email: "longpass@example.com", password: longPass1 },
    })).status,
    200
  );

  // TC-AUTH-27: Đăng ký đồng thời cùng 1 email -> 1 thành công (201), 3 xung đột (409)
  const raceEmail = "dongthoi.race@example.com";
  const raceResponses = await Promise.all(
    Array.from({ length: 4 }, (_, idx) =>
      rawApiRequest(baseUrl, "POST", "/api/v1/auth/register", {
        body: {
          fullName: `Khách Đồng Thời ${idx + 1}`,
          email: idx % 2 === 0 ? raceEmail : raceEmail.toUpperCase(),
          password: passB,
          confirmPassword: passB,
        },
      })
    )
  );
  assert.equal(raceResponses.filter((r) => r.status === 201).length, 1);
  assert.equal(raceResponses.filter((r) => r.status === 409).length, 3);

  // Tạo Khách hàng B
  const regBRes = await rawApiRequest<{ data: { user: { id: string } } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/register",
    {
      body: {
        fullName: "Trần Quốc Bảo",
        email: emailB,
        phone: "0988777666",
        password: passB,
        confirmPassword: passB,
      },
    }
  );
  assert.equal(regBRes.status, 201);

  // TC-AUTH-08: Sai mật khẩu & email không tồn tại trả lỗi giống hệt nhau
  const wrongPassRes = await rawApiRequest<{ error: { code: string; message: string } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/login",
    { body: { email: emailA, password: "MatKhauSaiHoanToan12345" } }
  );
  const missingUserRes = await rawApiRequest<{ error: { code: string; message: string } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/login",
    { body: { email: "khongtontai@example.com", password: "MatKhauSaiHoanToan12345" } }
  );
  assert.equal(wrongPassRes.status, 401);
  assert.equal(missingUserRes.status, 401);
  assert.equal(wrongPassRes.body.error.code, missingUserRes.body.error.code);
  assert.equal(wrongPassRes.body.error.message, missingUserRes.body.error.message);

  // TC-AUTH-06: Đăng nhập CUSTOMER qua web -> HttpOnly Cookie, không lộ accessToken trong JSON
  const customerAJar = createCookieJar();
  const loginARes = await rawApiRequest<{ data: Record<string, unknown> }>(
    baseUrl,
    "POST",
    "/api/v1/auth/login",
    {
      jar: customerAJar,
      headers: { Origin: ALLOWED_ORIGIN, "X-Client-Type": "web" },
      body: { email: emailA, password: passA },
    }
  );
  assert.equal(loginARes.status, 200);
  assert.equal("accessToken" in loginARes.body.data, false);
  const authCookie = loginARes.setCookies.find((c) => c.startsWith("travel_ai_auth="));
  const csrfCookie = loginARes.setCookies.find((c) => c.startsWith("travel_ai_csrf="));
  assert.ok(authCookie && /httponly/i.test(authCookie) && /samesite=lax/i.test(authCookie));
  assert.ok(csrfCookie && !/httponly/i.test(csrfCookie));

  // Kiểm thử CSRF: thiếu token -> 403; sai token -> 403; Origin lạ -> 403
  assert.equal(
    (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", {
      jar: customerAJar,
      autoCsrf: false,
      headers: { Origin: ALLOWED_ORIGIN },
      body: { fullName: "Thiếu CSRF" },
    })).status,
    403
  );
  assert.equal(
    (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", {
      jar: customerAJar,
      csrfToken: "sai-ma-csrf",
      headers: { Origin: ALLOWED_ORIGIN },
      body: { fullName: "Sai CSRF" },
    })).status,
    403
  );
  assert.equal(
    (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", {
      jar: customerAJar,
      headers: { Origin: EVIL_ORIGIN },
      body: { fullName: "Origin Lạ" },
    })).status,
    403
  );

  // TC-AUTH-07: Đăng nhập ADMIN (Postman/API trả accessToken)
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin@travelai.local";
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "Admin@2026";
  const adminLoginRes = await rawApiRequest<{ data: { accessToken: string; user: { role: string } } }>(
    baseUrl,
    "POST",
    "/api/v1/auth/login",
    { body: { email: adminEmail, password: adminPassword } }
  );
  assert.equal(adminLoginRes.status, 200);
  assert.equal(adminLoginRes.body.data.user.role, "ADMIN");
  assert.ok(adminLoginRes.body.data.accessToken);

  const customerBJar = createCookieJar();
  assert.equal(
    (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/login", {
      jar: customerBJar,
      headers: { Origin: ALLOWED_ORIGIN, "X-Client-Type": "web" },
      body: { email: emailB, password: passB },
    })).status,
    200
  );

  return {
    customerAId: dbUserA.id,
    customerAEmail: emailA,
    customerAPassword: passA,
    customerBId: regBRes.body.data.user.id,
    customerBEmail: emailB,
    customerBPassword: passB,
    customerAJar,
    customerBJar,
    adminToken: adminLoginRes.body.data.accessToken,
  };
}
