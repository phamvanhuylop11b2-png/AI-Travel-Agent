import "./setupTestEnv";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { PrismaClient } from "@prisma/client";
import { runBookingIsolationChecks } from "./authBookingIsolationChecks";
import { runAuthSecurityChecks } from "./authSecurityChecks";
import { createCookieJar, rawApiRequest } from "./authTestHelpers";
import { testDatabaseContext } from "./setupTestEnv";

const ALLOWED_ORIGIN = "http://127.0.0.1:5174";
process.env.CORS_ORIGIN = ALLOWED_ORIGIN;

const prisma = new PrismaClient();

async function runAccountAndSessionTests() {
  const { createApp } = await import("../src/app");
  const { signAccessToken } = await import("../src/utils/jwt");

  const dbRows = await prisma.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database()
  `;
  assert.equal(dbRows[0]?.current_database, testDatabaseContext.testDbName);

  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const ctx = await runAuthSecurityChecks(baseUrl, prisma);

    // TC-AUTH-14: Chưa đăng nhập không gọi được các API tài khoản / đơn của tôi
    assert.equal((await rawApiRequest(baseUrl, "GET", "/api/v1/auth/me")).status, 401);
    assert.equal(
      (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", { body: { fullName: "No Auth" } })).status,
      401
    );
    assert.equal((await rawApiRequest(baseUrl, "GET", "/api/v1/bookings/my")).status, 401);

    // TC-AUTH-13: CUSTOMER không truy cập được API Admin; ADMIN truy cập được
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/admin/bookings", { jar: ctx.customerAJar })).status,
      403
    );
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/admin/bookings", { token: ctx.adminToken })).status,
      200
    );

    // TC-AUTH-15: Cập nhật hồ sơ hợp lệ + chặn sửa trường nhạy cảm
    assert.equal(
      (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", {
        jar: ctx.customerAJar,
        headers: { Origin: ALLOWED_ORIGIN },
        body: { fullName: "Hack Role", role: "ADMIN" },
      })).status,
      400
    );
    assert.equal(
      (await rawApiRequest(baseUrl, "PATCH", "/api/v1/auth/me", {
        jar: ctx.customerAJar,
        headers: { Origin: ALLOWED_ORIGIN },
        body: { email: "other@example.com" },
      })).status,
      400
    );
    const patchOk = await rawApiRequest<{ data: { fullName: string; phone: string | null } }>(
      baseUrl,
      "PATCH",
      "/api/v1/auth/me",
      {
        jar: ctx.customerAJar,
        headers: { Origin: ALLOWED_ORIGIN },
        body: { fullName: "Nguyễn Minh Anh (Đã cập nhật)", phone: "0912345999" },
      }
    );
    assert.equal(patchOk.status, 200);
    assert.equal(patchOk.body.data.fullName, "Nguyễn Minh Anh (Đã cập nhật)");
    assert.equal(patchOk.body.data.phone, "0912345999");

    // TC-AUTH-12: Token hết hạn bị từ chối 401
    const expiredToken = signAccessToken(
      { userId: ctx.customerAId, email: ctx.customerAEmail, role: "CUSTOMER", tokenVersion: 1 },
      "-10s"
    );
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/auth/me", { token: expiredToken })).status,
      401
    );

    // TC-AUTH-19, 20, 21, 22, 26: Cô lập đơn đặt tài khoản & khách vãng lai
    await runBookingIsolationChecks(baseUrl, prisma, ctx);

    // TC-AUTH-17, TC-AUTH-16 & TC-AUTH-28: Đổi mật khẩu & vô hiệu hóa mọi phiên cũ
    const staleTokenA = ctx.customerAJar.cookies.travel_ai_auth;
    const wrongCurPass = await rawApiRequest<{ error: { code: string } }>(
      baseUrl,
      "POST",
      "/api/v1/auth/change-password",
      {
        jar: ctx.customerAJar,
        headers: { Origin: ALLOWED_ORIGIN },
        body: {
          currentPassword: "SaiMatKhauHienTai123",
          newPassword: "MatKhauMoiAnToan-ThaiNguyen-2027!",
          confirmNewPassword: "MatKhauMoiAnToan-ThaiNguyen-2027!",
        },
      }
    );
    assert.equal(wrongCurPass.status, 401);
    assert.equal(wrongCurPass.body.error.code, "INVALID_CURRENT_PASSWORD");

    const newPassA = "MatKhauMoiAnToan-ThaiNguyen-2027!";
    const changeOk = await rawApiRequest(baseUrl, "POST", "/api/v1/auth/change-password", {
      jar: ctx.customerAJar,
      headers: { Origin: ALLOWED_ORIGIN },
      body: {
        currentPassword: ctx.customerAPassword,
        newPassword: newPassA,
        confirmNewPassword: newPassA,
      },
    });
    assert.equal(changeOk.status, 200);
    assert.equal(ctx.customerAJar.cookies.travel_ai_auth, undefined);
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/auth/me", { token: staleTokenA })).status,
      401
    );
    assert.equal(
      (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/login", {
        body: { email: ctx.customerAEmail, password: ctx.customerAPassword },
      })).status,
      401
    );

    const reloginJar = createCookieJar();
    assert.equal(
      (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/login", {
        jar: reloginJar,
        headers: { Origin: ALLOWED_ORIGIN, "X-Client-Type": "web" },
        body: { email: ctx.customerAEmail, password: newPassA },
      })).status,
      200
    );
    const tokenBeforeLogout = reloginJar.cookies.travel_ai_auth;

    // TC-AUTH-11: Đăng xuất xóa cookie & vô hiệu hóa token cũ phía máy chủ
    assert.equal(
      (await rawApiRequest(baseUrl, "POST", "/api/v1/auth/logout", {
        jar: reloginJar,
        headers: { Origin: ALLOWED_ORIGIN },
      })).status,
      200
    );
    assert.equal(reloginJar.cookies.travel_ai_auth, undefined);
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/auth/me", { token: tokenBeforeLogout })).status,
      401
    );

    // TC-AUTH-09: Tài khoản bị vô hiệu hóa -> 403 khi đúng pass, 401 khi dùng phiên cũ
    await prisma.user.update({ where: { id: ctx.customerBId }, data: { isActive: false } });
    assert.equal(
      (await rawApiRequest(baseUrl, "GET", "/api/v1/auth/me", { jar: ctx.customerBJar })).status,
      401
    );
    const disabledLoginRes = await rawApiRequest<{ error: { code: string } }>(
      baseUrl,
      "POST",
      "/api/v1/auth/login",
      { body: { email: ctx.customerBEmail, password: ctx.customerBPassword } }
    );
    assert.equal(disabledLoginRes.status, 403);
    assert.equal(disabledLoginRes.body.error.code, "ACCOUNT_DISABLED");

    // Rate limit đăng nhập & đăng ký -> 429 + Retry-After
    let login429 = false;
    for (let i = 0; i < 12; i += 1) {
      const r = await rawApiRequest<{ error?: { code?: string } }>(
        baseUrl,
        "POST",
        "/api/v1/auth/login",
        { body: { email: "ratelimit.login@example.com", password: "WrongPassword123456!" } }
      );
      if (r.status === 429) {
        assert.equal(r.body.error?.code, "RATE_LIMIT_EXCEEDED");
        assert.ok(r.headers.get("retry-after"));
        login429 = true;
        break;
      }
    }
    assert.equal(login429, true);

    let reg429 = false;
    for (let i = 0; i < 8; i += 1) {
      const r = await rawApiRequest<{ error?: { code?: string } }>(
        baseUrl,
        "POST",
        "/api/v1/auth/register",
        { body: { fullName: "Rate Limit", email: "ratelimit.reg@example.com", password: "short" } }
      );
      if (r.status === 429) {
        assert.equal(r.body.error?.code, "RATE_LIMIT_EXCEEDED");
        assert.ok(r.headers.get("retry-after"));
        reg429 = true;
        break;
      }
    }
    assert.equal(reg429, true);

    console.log("=== PASS: Toàn bộ kiểm thử Backend Authentication & Account (test:auth) ===");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  }
}

runAccountAndSessionTests().catch((error) => {
  console.error("FAIL test:auth:", error);
  process.exitCode = 1;
});
