import assert from "node:assert/strict";

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

async function measurePageLayout(page, viewportWidth) {
  return page.evaluate((vw) => {
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const chatFab = document.querySelector(".chat-fab-button")?.getBoundingClientRect();
    let chatOverlapsPrimaryBtn = false;

    const primaryButtons = Array.from(
      document.querySelectorAll('main button[type="submit"], main a[href*="/bookings/"]')
    );
    if (chatFab && primaryButtons.length > 0) {
      for (const el of primaryButtons) {
        el.scrollIntoView({ block: "center" });
        const rect = el.getBoundingClientRect();
        const intersects =
          rect.width > 0 &&
          rect.height > 0 &&
          rect.left < chatFab.right &&
          rect.right > chatFab.left &&
          rect.top < chatFab.bottom &&
          rect.bottom > chatFab.top;
        if (intersects) {
          chatOverlapsPrimaryBtn = true;
          break;
        }
      }
      window.scrollTo(0, 0);
    }

    let minMobileTapHeight = 999;
    if (vw <= 390) {
      const mobileControls = Array.from(
        document.querySelectorAll(
          'main button[type="submit"], header button[aria-label*="menu"], .password-toggle-btn'
        )
      );
      for (const el of mobileControls) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          minMobileTapHeight = Math.min(minMobileTapHeight, rect.height);
        }
      }
    }

    return {
      overflow,
      chatOverlapsPrimaryBtn,
      minMobileTapHeight: minMobileTapHeight === 999 ? null : Math.round(minMobileTapHeight),
    };
  }, viewportWidth);
}

export async function runStepCResponsiveMatrix({
  browser,
  webUrl,
  emailA,
  passA,
  adminEmail,
  adminPassword,
  bookingId,
  shotSaver,
}) {
  const matrix = [];

  // 1. Guest views ở đủ 5 viewport
  const guestCtx = await browser.newContext({ viewport: VIEWPORTS[4] });
  const gPage = await guestCtx.newPage();
  for (const vp of VIEWPORTS) {
    await gPage.setViewportSize(vp);
    for (const [label, path] of [
      ["Trang chủ (Guest)", "/"],
      ["Đăng nhập", "/login"],
      ["Đăng ký", "/register"],
    ]) {
      await gPage.goto(`${webUrl}${path}`, { waitUntil: "networkidle" });
      if (path === "/login" && vp.width === 360) {
        await gPage.getByRole("button", { name: "Hiện mật khẩu" }).first().click();
        assert.equal(await gPage.locator("#login-password").getAttribute("type"), "text");
        await gPage.getByRole("button", { name: "Ẩn mật khẩu" }).first().click();
        assert.equal(await gPage.locator("#login-password").getAttribute("type"), "password");
        await shotSaver.savePage(gPage, "15_responsive_360_login.png", false);
      }
      const m = await measurePageLayout(gPage, vp.width);
      assert.ok(m.overflow <= 1, `${label} @ ${vp.width}px tràn ngang ${m.overflow}px`);
      assert.equal(m.chatOverlapsPrimaryBtn, false, `${label} @ ${vp.width}px bị ChatWidget che nút`);
      if (vp.width <= 390 && m.minMobileTapHeight !== null) {
        assert.ok(m.minMobileTapHeight >= 44, `${label} @ ${vp.width}px tap target ${m.minMobileTapHeight}px < 44px`);
      }
      matrix.push({ viewport: vp.width, page: label, status: "PASS", ...m });
    }
  }
  await guestCtx.close();

  // 2. Customer views ở đủ 5 viewport + kiểm tra trạng thái Error trên /my-bookings
  const custCtx = await browser.newContext({ viewport: VIEWPORTS[4] });
  const cPage = await custCtx.newPage();
  await cPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await cPage.fill("#login-email", emailA);
  await cPage.fill("#login-password", passA);
  await cPage.getByTestId("login-submit-button").click();
  await cPage.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 10000 });

  // Kiểm tra trạng thái Error + nút Thử lại trên /my-bookings
  await cPage.route("**/api/v1/bookings/my*", (route) => route.abort("failed"));
  await cPage.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await cPage.getByText("Không thể tải dữ liệu").waitFor({ state: "visible" });
  await cPage.unroute("**/api/v1/bookings/my*");
  await cPage.getByRole("button", { name: "Thử lại" }).click();
  await cPage.getByTestId("my-bookings-list").waitFor({ state: "visible" });

  for (const vp of VIEWPORTS) {
    await cPage.setViewportSize(vp);
    for (const [label, path] of [
      ["Thông tin cá nhân", "/profile"],
      ["Đổi mật khẩu", "/profile#change-password"],
      ["Đơn đặt của tôi", "/my-bookings"],
      ["Chi tiết đơn đặt", `/bookings/${bookingId}`],
      ["Trang 403 (CUSTOMER -> /admin)", "/admin"],
    ]) {
      await cPage.goto(`${webUrl}${path}`, { waitUntil: "networkidle" });
      if (path === "/admin") {
        await cPage.getByTestId("admin-forbidden-page").waitFor({ state: "visible" });
        assert.equal(await cPage.getByTestId("admin-dashboard-page").count(), 0);
      }
      if (vp.width === 768 && path === "/profile") {
        await shotSaver.savePage(cPage, "16_responsive_768_profile.png", false);
      }
      if (vp.width === 1024 && path === "/my-bookings") {
        await shotSaver.savePage(cPage, "17_responsive_1024_my_bookings.png", false);
      }
      const m = await measurePageLayout(cPage, vp.width);
      assert.ok(m.overflow <= 1, `${label} @ ${vp.width}px tràn ngang ${m.overflow}px`);
      assert.equal(m.chatOverlapsPrimaryBtn, false, `${label} @ ${vp.width}px bị ChatWidget che nút`);
      if (vp.width <= 390 && m.minMobileTapHeight !== null) {
        assert.ok(m.minMobileTapHeight >= 44, `${label} @ ${vp.width}px tap target ${m.minMobileTapHeight}px < 44px`);
      }
      matrix.push({ viewport: vp.width, page: label, status: "PASS", ...m });
    }
  }
  await custCtx.close();

  // 3. Admin view ở đủ 5 viewport
  const adminCtx = await browser.newContext({ viewport: VIEWPORTS[4] });
  const aPage = await adminCtx.newPage();
  await aPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await aPage.fill("#login-email", adminEmail);
  await aPage.fill("#login-password", adminPassword);
  await aPage.getByTestId("login-submit-button").click();
  await aPage.waitForURL("**/admin", { timeout: 10000 });
  await aPage.getByTestId("admin-dashboard-page").waitFor({ state: "visible" });

  for (const vp of VIEWPORTS) {
    await aPage.setViewportSize(vp);
    await aPage.waitForTimeout(100);
    const m = await measurePageLayout(aPage, vp.width);
    assert.ok(m.overflow <= 1, `Trang quản trị @ ${vp.width}px tràn ngang ${m.overflow}px`);
    matrix.push({ viewport: vp.width, page: "Trang quản trị (ADMIN)", status: "PASS", ...m });
  }
  await adminCtx.close();

  return matrix;
}
