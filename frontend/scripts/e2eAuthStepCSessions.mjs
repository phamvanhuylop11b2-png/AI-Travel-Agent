import assert from "node:assert/strict";

async function loginViaUi(page, webUrl, email, password) {
  await page.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.getByTestId("login-submit-button").click();
  await page.getByTestId("navbar-user-menu").waitFor({ state: "visible", timeout: 10000 });
}

export async function runStepCSessionScenarios({
  browser,
  webUrl,
  email,
  password,
}) {
  const report = {};

  // 1. Hai trình duyệt độc lập (2 BrowserContext): đăng nhập cùng tài khoản -> đăng xuất trình duyệt 1
  const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p1 = await ctx1.newPage();
  const p2 = await ctx2.newPage();

  await loginViaUi(p1, webUrl, email, password);
  await loginViaUi(p2, webUrl, email, password);

  // Mở tab mới trong Browser 1 + kiểm tra F5
  const p1Tab2 = await ctx1.newPage();
  await p1Tab2.goto(webUrl, { waitUntil: "networkidle" });
  await p1Tab2.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  await p1Tab2.reload({ waitUntil: "networkidle" });
  await p1Tab2.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  report.newTabAndF5 = "PASS";

  // Đóng & mở lại trình duyệt (giữ cookie phiên bền vững qua storageState)
  const savedState = await ctx1.storageState();
  const reopenedCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    storageState: savedState,
  });
  const reopenedPage = await reopenedCtx.newPage();
  await reopenedPage.goto(webUrl, { waitUntil: "networkidle" });
  await reopenedPage.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  report.reopenBrowserPersistence = "PASS";

  // Mất mạng lúc tải /auth/me trên trang /profile -> KHÔNG coi là phiên hết hạn, Navbar không hiện Guest
  await reopenedPage.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  await reopenedPage.route("**/api/v1/auth/me", (route) => route.abort("failed"));
  await reopenedPage.reload({ waitUntil: "domcontentloaded" });
  await reopenedPage.getByTestId("auth-network-error-state").waitFor({ state: "visible", timeout: 10000 });
  assert.ok(reopenedPage.url().includes("/profile"), "Lỗi mạng /auth/me không được đẩy sang /login");
  assert.equal(await reopenedPage.getByTestId("navbar-auth-retry").isVisible(), true);
  assert.equal(await reopenedPage.getByTestId("navbar-login-link").isVisible(), false);
  await reopenedPage.unroute("**/api/v1/auth/me");
  await reopenedPage.getByTestId("navbar-auth-retry").click();
  await reopenedPage.getByTestId("navbar-user-menu").waitFor({ state: "visible", timeout: 10000 });
  report.networkFailureOnAuthMe = "PASS";

  // Mất mạng lúc đăng xuất -> báo lỗi rõ ràng, KHÔNG giả vờ đã đăng xuất trên Navbar
  await reopenedPage.route("**/api/v1/auth/logout", (route) => route.abort("failed"));
  await reopenedPage.getByTestId("user-menu-trigger").click();
  await reopenedPage.getByTestId("user-menu-logout").click();
  await reopenedPage.getByTestId("navbar-logout-error").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await reopenedPage.getByTestId("navbar-user-menu").isVisible(), true);
  await reopenedPage.unroute("**/api/v1/auth/logout");
  await reopenedCtx.close();
  report.networkFailureOnLogout = "PASS";

  // Đồng bộ giữa các tab khi đăng xuất trong Browser 1 (p1 đăng xuất -> p1Tab2 tự về Guest KHÔNG cần F5)
  await p1.getByTestId("user-menu-trigger").click();
  await p1.getByTestId("user-menu-logout").click();
  await p1.getByTestId("navbar-login-link").waitFor({ state: "visible", timeout: 10000 });
  await p1Tab2.getByTestId("navbar-login-link").waitFor({ state: "visible", timeout: 10000 });
  report.crossTabLogoutSync = "PASS";

  // Kiểm tra Browser 2 (thiết bị thứ hai): token_version đã tăng nên phiên Browser 2 bị thu hồi khi kiểm tra lại
  await p2.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  await p2.waitForURL("**/login", { timeout: 10000 });
  report.multiDeviceLogoutBehavior =
    "PASS (token_version tăng toàn cục => đăng xuất trình duyệt 1 cũng thu hồi phiên trình duyệt 2)";

  await ctx1.close();
  await ctx2.close();
  return report;
}

