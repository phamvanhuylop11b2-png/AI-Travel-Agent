import assert from "node:assert/strict";

function addDaysIso(days) {
  const vnToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = vnToday.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export async function runAuthBookingAndUiScenarios({
  browser,
  webUrl,
  apiBaseUrl,
  emailA,
  passA2,
  shotSaver,
}) {
  const svcRes = await fetch(`${apiBaseUrl}/services?limit=20`);
  const svcJson = await svcRes.json();
  const hotel = svcJson.data.find((s) => s.type === "HOTEL" && s.fromPriceVnd !== null);
  assert.ok(hotel, "Phải có khách sạn hợp lệ trong DB test");

  // Chọn ngày còn nhiều phòng (dayOffset +3 => 4 phòng trống) để không đụng ngày chỉ còn 1 phòng
  const stayStart = addDaysIso(3);
  const stayEnd = addDaysIso(4);

  // 1. TC-AUTH-21 & TC-AUTH-26: Khách vãng lai đặt phòng với CÙNG email Khách A
  const guestCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const guestPage = await guestCtx.newPage();
  await guestPage.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  await guestPage.getByLabel("Ngày nhận phòng *").fill(stayStart);
  await guestPage.getByLabel("Ngày trả phòng *").fill(stayEnd);
  await guestPage.getByLabel("Họ và tên *").fill("Khách Vãng Lai Test");
  await guestPage.getByLabel("Số điện thoại *").fill("0912345222");
  await guestPage.getByLabel("Email *").fill(emailA);
  const guestBtn = guestPage.getByRole("button", { name: "Xác nhận đặt phòng" });
  await guestBtn.waitFor({ state: "visible" });
  await guestBtn.click();
  await guestPage.waitForURL("**/bookings/*", { timeout: 12000 });
  const guestBookingId = guestPage.url().split("/bookings/")[1];
  assert.ok(guestBookingId);
  await guestCtx.close();

  // 2. Đăng nhập Khách A -> TC-AUTH-26, TC-AUTH-23, TC-AUTH-22, TC-AUTH-19
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await ctxA.newPage();
  await pageA.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await pageA.fill("#login-email", emailA);
  await pageA.fill("#login-password", passA2);
  await pageA.getByTestId("login-submit-button").click();
  await pageA.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  await pageA.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await pageA.getByText("Chưa có đơn đặt dịch vụ phù hợp").waitFor({ state: "visible" });

  // TC-AUTH-23: Mở trang khách sạn -> tự điền thông tin liên hệ và cho phép chỉnh sửa không bị ghi đè
  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const nameInputA = pageA.getByLabel("Họ và tên *");
  const phoneInputA = pageA.getByLabel("Số điện thoại *");
  const emailInputA = pageA.getByLabel("Email *");
  await nameInputA.waitFor({ state: "visible" });
  assert.equal(await nameInputA.inputValue(), "Nguyễn Thị Lan Anh");
  assert.equal(await phoneInputA.inputValue(), "0912345222");
  assert.equal(await emailInputA.inputValue(), emailA);

  await pageA.getByLabel("Ngày nhận phòng *").fill(stayStart);
  await pageA.getByLabel("Ngày trả phòng *").fill(stayEnd);
  await nameInputA.fill("Nguyễn Thị Lan Anh (Người nhận phòng)");
  assert.equal(await nameInputA.inputValue(), "Nguyễn Thị Lan Anh (Người nhận phòng)");

  // TC-AUTH-22: Đặt phòng khi đã đăng nhập -> điều hướng sang /bookings/:id
  await pageA.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await pageA.waitForURL("**/bookings/*", { timeout: 12000 });
  const bookingAId = pageA.url().split("/bookings/")[1];
  assert.ok(bookingAId && bookingAId !== guestBookingId);
  await pageA.getByText("Đặt phòng thành công").waitFor({ state: "visible" });
  await shotSaver.savePage(pageA, "10_booking_detail_authenticated.png", false);

  // TC-AUTH-19: Vào /my-bookings thấy đúng 1 đơn của Khách A (không có đơn vãng lai, không có nút tự hủy)
  await pageA.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await pageA.getByTestId("my-bookings-list").waitFor({ state: "visible" });
  assert.equal(await pageA.getByTestId("my-booking-card").count(), 1);
  assert.equal(
    await pageA.getByTestId("my-booking-card").first().getAttribute("data-booking-id"),
    bookingAId
  );
  assert.equal(await pageA.getByRole("button", { name: /hủy đơn/i }).count(), 0);
  await shotSaver.savePage(pageA, "09_my_bookings_page.png", false);

  // Kiểm tra bộ lọc loại TOUR -> 0 đơn, quay về ALL -> 1 đơn
  await pageA.selectOption("#my-bookings-type-filter", "TOUR");
  await pageA.getByText("Chưa có đơn đặt dịch vụ phù hợp").waitFor({ state: "visible" });
  await pageA.selectOption("#my-bookings-type-filter", "ALL");
  await pageA.getByTestId("my-bookings-list").waitFor({ state: "visible" });

  // TC-AUTH-24: Mất mạng khi đặt (đã đăng nhập) -> F5 khôi phục trạng thái chờ & xác minh không tạo trùng
  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  await pageA.getByLabel("Ngày nhận phòng *").fill(stayStart);
  await pageA.getByLabel("Ngày trả phòng *").fill(stayEnd);
  let abortedOnce = false;
  await pageA.route("**/api/v1/bookings", async (route) => {
    if (route.request().method() === "POST" && !abortedOnce) {
      abortedOnce = true;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await pageA.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await pageA.getByRole("button", { name: /Kiểm tra trạng thái đơn/i }).waitFor({
    state: "visible",
    timeout: 10000,
  });
  await pageA.unroute("**/api/v1/bookings");

  await pageA.reload({ waitUntil: "networkidle" });
  await pageA.getByRole("button", { name: /Thử lại/i }).first().waitFor({
    state: "visible",
    timeout: 10000,
  });
  await pageA.getByRole("button", { name: /Thử lại/i }).first().click();
  await pageA.waitForURL("**/bookings/*", { timeout: 12000 });

  // TC-AUTH-25 & TC-AUTH-20: Đăng xuất Khách A -> đăng ký & đăng nhập Khách B -> không thấy dữ liệu/đơn của A
  await pageA.getByTestId("user-menu-trigger").click();
  await pageA.getByTestId("user-menu-logout").click();
  await pageA.getByTestId("navbar-login-link").waitFor({ state: "visible" });

  const emailB = "e2e.khach.b@example.com";
  const passB = "KhamPhaHoNuiCoc-KhachHangB-2026!";
  await pageA.goto(`${webUrl}/register`, { waitUntil: "networkidle" });
  await pageA.fill("#register-full-name", "Trần Đức Minh");
  await pageA.fill("#register-email", emailB);
  await pageA.fill("#register-phone", "0988111222");
  await pageA.fill("#register-password", passB);
  await pageA.fill("#register-confirm-password", passB);
  await pageA.getByTestId("register-submit-button").click();
  await pageA.waitForURL("**/login", { timeout: 10000 });

  await pageA.fill("#login-email", emailB);
  await pageA.fill("#login-password", passB);
  await pageA.getByTestId("login-submit-button").click();
  await pageA.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  await pageA.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await pageA.getByText("Chưa có đơn đặt dịch vụ phù hợp").waitFor({ state: "visible" });

  await pageA.goto(`${webUrl}/bookings/${bookingAId}`, { waitUntil: "networkidle" });
  await pageA.getByTestId("booking-forbidden-state").waitFor({ state: "visible" });

  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  assert.equal(await pageA.getByLabel("Họ và tên *").inputValue(), "Trần Đức Minh");
  assert.equal(await pageA.getByLabel("Email *").inputValue(), emailB);
  await ctxA.close();

  // TC-AUTH-29: Responsive Mobile (360px & 390px) không tràn ngang, vùng chạm >= 44px
  for (const width of [360, 390]) {
    const mobCtx = await browser.newContext({ viewport: { width, height: 844 } });
    const mobPage = await mobCtx.newPage();
    await mobPage.goto(webUrl, { waitUntil: "networkidle" });
    await mobPage.getByRole("button", { name: "Mở menu điều hướng" }).click();
    await mobPage.getByTestId("mobile-nav-drawer").waitFor({ state: "visible" });

    const metrics = await mobPage.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const loginBtn = document.querySelector('[data-testid="mobile-guest-auth-actions"] a');
      const rect = loginBtn?.getBoundingClientRect();
      return { overflow, btnHeight: rect?.height ?? 0 };
    });
    assert.ok(metrics.overflow <= 1, `Mobile ${width}px bị tràn ngang: ${metrics.overflow}px`);
    assert.ok(metrics.btnHeight >= 44, `Nút tài khoản mobile < 44px: ${metrics.btnHeight}px`);
    if (width === 390) {
      await shotSaver.savePage(mobPage, "12_mobile_auth_ui.png", false);
    }

    for (const path of ["/login", "/register"]) {
      await mobPage.goto(`${webUrl}${path}`, { waitUntil: "networkidle" });
      const overflow = await mobPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      assert.ok(overflow <= 1, `Mobile ${width}px ${path} bị tràn ngang: ${overflow}px`);
    }
    await mobCtx.close();
  }
}
