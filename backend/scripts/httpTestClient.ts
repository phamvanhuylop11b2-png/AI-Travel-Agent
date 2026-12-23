import assert from "node:assert/strict";

export interface ApiResponse<T = any> {
  status: number;
  body: T;
}

export async function apiRequest<T = any>(
  baseUrl: string,
  method: string,
  path: string,
  options?: { body?: unknown; token?: string; headers?: Record<string, string> }
): Promise<ApiResponse<T>> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options?.headers ?? {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

export async function runAuthAndCatalogChecks(
  baseUrl: string,
  adminEmail: string,
  adminPassword: string
): Promise<{ adminToken: string; customerToken: string }> {
  // 4.1 Auth: sai mật khẩu (401), sai định dạng (400), đăng nhập ADMIN & CUSTOMER (200)
  const badLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
    body: { email: adminEmail, password: "wrong_password" },
  });
  assert.equal(badLogin.status, 401);
  assert.equal(badLogin.body.error.code, "INVALID_CREDENTIALS");

  const invalidLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
    body: { email: "not-an-email", password: "" },
  });
  assert.equal(invalidLogin.status, 400);

  const adminLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
    body: { email: adminEmail, password: adminPassword },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken: string = adminLogin.body.data.accessToken;
  assert.equal(adminLogin.body.data.user.role, "ADMIN");

  const customerLogin = await apiRequest(baseUrl, "POST", "/api/v1/auth/login", {
    body: { email: "customer@travelai.local", password: adminPassword },
  });
  assert.equal(customerLogin.status, 200);
  const customerToken: string = customerLogin.body.data.accessToken;
  assert.equal(customerLogin.body.data.user.role, "CUSTOMER");

  assert.equal((await apiRequest(baseUrl, "GET", "/api/v1/auth/me")).status, 401);
  assert.equal(
    (await apiRequest(baseUrl, "GET", "/api/v1/auth/me", { token: adminToken })).status,
    200
  );

  // 4.2 Public Services: phân trang, lọc, lỗi 400 và 404
  const listAll = await apiRequest(baseUrl, "GET", "/api/v1/services?page=1&limit=10");
  assert.equal(listAll.status, 200);
  assert.equal(listAll.body.meta.total, 7, "CSDL test phải có đúng 7 dịch vụ hoạt động");
  const habanaSummary = listAll.body.data.find((s: { code: string }) => s.code === "habana");
  assert.equal(habanaSummary?.fromPriceStatus, "UNVERIFIED");

  const filtered = await apiRequest(
    baseUrl,
    "GET",
    "/api/v1/services?type=HOTEL&area=H%E1%BB%93%20N%C3%BAi%20C%E1%BB%91c&maxPriceVnd=600000"
  );
  assert.equal(filtered.status, 200);
  const congDoan = filtered.body.data.find((s: { code: string }) => s.code === "dulichcongdoan");
  assert.ok(congDoan, "Phải tìm thấy Khách sạn Công Đoàn Hồ Núi Cốc");
  assert.equal(congDoan.fromPriceStatus, "REFERENCE");

  assert.equal(
    (await apiRequest(baseUrl, "GET", "/api/v1/services?minPriceVnd=900000&maxPriceVnd=300000"))
      .status,
    400
  );
  assert.equal(
    (await apiRequest(baseUrl, "GET", "/api/v1/services/00000000-0000-4000-8000-000000000000"))
      .status,
    404
  );

  const detail = await apiRequest(baseUrl, "GET", `/api/v1/services/${congDoan.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.options.length, 2);

  // 4.2 RBAC: không token (401), token CUSTOMER (403)
  assert.equal(
    (await apiRequest(baseUrl, "POST", "/api/v1/admin/services", { body: {} })).status,
    401
  );
  assert.equal(
    (
      await apiRequest(baseUrl, "POST", "/api/v1/admin/services", {
        token: customerToken,
        body: { type: "HOTEL", name: "Unauthorized", area: "Thái Nguyên" },
      })
    ).status,
    403
  );

  return { adminToken, customerToken };
}

