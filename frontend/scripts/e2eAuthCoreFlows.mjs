import assert from "node:assert/strict";

export async function runAuthCoreFlowScenarios({
  browser,
  webUrl,
  adminEmail,
  adminPassword,
  shotSaver,
}) {
  const emailA = "e2e.khach.a@example.com";
  const passA1 = "DuLichThaiNguyen-E2E-MatKhau1!";
  const passA2 = "DuLichThaiNguyen-E2E-MatKhau2!";

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Navbar chưa đăng nhập + TC-AUTH-14 (chưa đăng nhập bị chuyển về /login khi vào /profile)
  await page.goto(webUrl, { waitUntil: "networkidle" });
  await page.getByTestId("navbar-login-link").waitFor({ state: "visible" });
  await page.getByTestId("navbar-register-link").waitFor({ state: "visible" });
  await shotSaver.savePage(page, "01_navbar_guest.png", false);

  await page.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  assert.ok(page.url().includes("/login"), "TC-AUTH-14: Khách chưa đăng nhập phải chuyển về /login");
  await shotSaver.savePage(page, "02_login_page.png", false);

  // 2. Trang đăng ký + TC-AUTH-03, TC-AUTH-04, TC-AUTH-05 (lỗi từng trường)
  await page.goto(`${webUrl}/register`, { waitUntil: "networkidle" });
  await shotSaver.savePage(page, "03_register_page.png", false);

  await page.fill("#register-full-name", "Nguyễn Thị Lan");
  await page.fill("#register-email", "sai-dinh-dang");
  await page.fill("#register-password", "ngan123");
  await page.fill("#register-confirm-password", "khac123");
  await page.getByTestId("register-submit-button").click();
  await page.getByText("Địa chỉ email không hợp lệ.").waitFor({ state: "visible" });
  await page.getByText(/ít nhất 15 ký tự/i).waitFor({ state: "visible" });
  await page.getByText("Xác nhận mật khẩu không khớp.").waitFor({ state: "visible" });

  // TC-AUTH-01: Đăng ký thành công -> chuyển sang /login kèm banner xanh
  await page.fill("#register-email", emailA);
  await page.fill("#register-phone", "0912345111");
  await page.fill("#register-password", passA1);
  await page.fill("#register-confirm-password", passA1);
  await page.getByTestId("register-submit-button").click();
  await page.waitForURL("**/login", { timeout: 10000 });
  const noticeText = await page.getByTestId("login-notice-banner").textContent();
  assert.ok(noticeText && /thành công/i.test(noticeText), "TC-AUTH-01: Phải hiện thông báo đăng ký thành công");
  await shotSaver.savePage(page, "04_register_success.png", false);

  // TC-AUTH-02: Đăng ký trùng email báo lỗi trên UI
  await page.goto(`${webUrl}/register`, { waitUntil: "networkidle" });
  await page.fill("#register-full-name", "Người Trùng");
  await page.fill("#register-email", emailA.toUpperCase());
  await page.fill("#register-password", passA1);
  await page.fill("#register-confirm-password", passA1);
  await page.getByTestId("register-submit-button").click();
  await page.getByTestId("register-error-banner").waitFor({ state: "visible" });

  // TC-AUTH-08: Sai mật khẩu
  await page.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", emailA);
  await page.fill("#login-password", "MatKhauSaiHoanToan12345!");
  await page.getByTestId("login-submit-button").click();
  await page.getByTestId("login-error-banner").waitFor({ state: "visible" });

  // TC-AUTH-06: Đăng nhập CUSTOMER thành công + kiểm tra KHÔNG có JWT trong localStorage/document.cookie
  await page.fill("#login-password", passA1);
  await page.getByTestId("login-submit-button").click();
  await page.getByTestId("navbar-user-menu").waitFor({ state: "visible", timeout: 10000 });

  const storageAudit = await page.evaluate(() => ({
    localStorageKeys: Object.keys(window.localStorage),
    localStorageRaw: JSON.stringify(window.localStorage),
    documentCookie: document.cookie,
  }));
  assert.equal(storageAudit.localStorageKeys.includes("travel_ai_access_token"), false);
  assert.equal(storageAudit.localStorageRaw.includes("eyJ"), false, "Không được lưu JWT trong localStorage");
  assert.equal(storageAudit.documentCookie.includes("travel_ai_auth="), false, "HttpOnly cookie không được lộ ra document.cookie");
  assert.equal(storageAudit.documentCookie.includes("travel_ai_csrf="), true, "CSRF cookie phải đọc được bởi client");

  // TC-AUTH-10: F5 vẫn duy trì phiên đăng nhập & không nhấp nháy sai vai trò
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("user-menu-trigger").waitFor({ state: "visible" });

  // TC-AUTH-30: Kiểm tra UserMenu CUSTOMER + đóng bằng Escape & click ngoài
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
  const customerMenuText = await page.getByTestId("user-menu-dropdown").textContent();
  assert.ok(customerMenuText?.includes("Thông tin cá nhân"));
  assert.ok(customerMenuText?.includes("Đơn đặt của tôi"));
  assert.ok(customerMenuText?.includes("Đổi mật khẩu"));
  assert.ok(customerMenuText?.includes("Đăng xuất"));
  assert.equal(customerMenuText?.includes("Trang quản trị"), false);
  await shotSaver.savePage(page, "05_customer_logged_in.png", false);

  await page.keyboard.press("Escape");
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "hidden" });

  // Đóng dropdown khi click ra ngoài
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
  await page.locator("main").click({ position: { x: 20, y: 20 } });
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "hidden" });

  // Kiểm tra lỗi mạng trên API công khai KHÔNG làm mất phiên đăng nhập
  await page.route("**/api/v1/services*", (route) => route.abort("failed"));
  await page.goto(`${webUrl}/hotels`, { waitUntil: "domcontentloaded" });
  await page.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  await page.unroute("**/api/v1/services*");

  // TC-AUTH-13: CUSTOMER truy cập /admin -> hiển thị 403
  await page.goto(`${webUrl}/admin`, { waitUntil: "networkidle" });
  await page.getByTestId("admin-forbidden-page").waitFor({ state: "visible" });
  await shotSaver.savePage(page, "11_customer_blocked_admin_403.png", false);

  // TC-AUTH-15: Cập nhật hồ sơ trên /profile + nút Hủy chỉnh sửa
  await page.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  await page.getByTestId("profile-edit-button").click();
  await page.fill("#profile-full-name", "Tên Tạm Sẽ Hủy");
  await page.getByTestId("profile-cancel-button").click();
  assert.equal(await page.inputValue("#profile-full-name"), "Nguyễn Thị Lan");

  await page.getByTestId("profile-edit-button").click();
  await page.fill("#profile-full-name", "Nguyễn Thị Lan Anh");
  await page.fill("#profile-phone", "0912345222");
  await page.getByTestId("profile-save-button").click();
  await page.getByTestId("profile-success-banner").waitFor({ state: "visible" });
  await shotSaver.savePage(page, "07_profile_page.png", false);

  // Ảnh khu vực Đổi mật khẩu (trống, không lộ mật khẩu thật)
  const pwdSection = page.locator("#change-password");
  await pwdSection.scrollIntoViewIfNeeded();
  await shotSaver.saveLocator(pwdSection, "08_change_password_section.png");

  // TC-AUTH-17: Sai mật khẩu hiện tại
  await page.fill("#current-password", "MatKhauHienTaiBiSai123!");
  await page.fill("#new-password", passA2);
  await page.fill("#confirm-new-password", passA2);
  await page.getByTestId("change-password-submit").click();
  await page.getByTestId("change-password-error").waitFor({ state: "visible" });

  // Mở browser context thứ 2 cùng tài khoản để xác minh TC-AUTH-28 (phiên cũ vô hiệu sau đổi mật khẩu)
  const secondCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const secondPage = await secondCtx.newPage();
  await secondPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await secondPage.fill("#login-email", emailA);
  await secondPage.fill("#login-password", passA1);
  await secondPage.getByTestId("login-submit-button").click();
  await secondPage.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  // TC-AUTH-16: Đổi mật khẩu thành công -> chuyển về /login
  await page.fill("#current-password", passA1);
  await page.fill("#new-password", passA2);
  await page.fill("#confirm-new-password", passA2);
  await page.getByTestId("change-password-submit").click();
  await page.waitForURL("**/login", { timeout: 10000 });

  // TC-AUTH-28 & TC-AUTH-12: Phiên ở tab thứ 2 bị thu hồi -> khi vào /profile tự đẩy về /login không lặp
  await secondPage.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  await secondPage.waitForURL("**/login", { timeout: 10000 });
  await secondCtx.close();

  // TC-AUTH-07 & TC-AUTH-30: Đăng nhập ADMIN -> tự chuyển về /admin, hiển thị nhãn Quản trị
  await page.fill("#login-email", adminEmail);
  await page.fill("#login-password", adminPassword);
  await page.getByTestId("login-submit-button").click();
  await page.waitForURL("**/admin", { timeout: 10000 });
  await page.getByTestId("admin-dashboard-page").waitFor({ state: "visible" });
  await page.getByTestId("user-menu-trigger").click();
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
  const adminMenuText = await page.getByTestId("user-menu-dropdown").textContent();
  assert.ok(adminMenuText?.includes("Trang quản trị"));
  await shotSaver.savePage(page, "06_admin_logged_in.png", false);

  // TC-AUTH-11: Đăng xuất thành công
  await page.getByTestId("user-menu-logout").click();
  await page.getByTestId("navbar-login-link").waitFor({ state: "visible", timeout: 10000 });

  await context.close();
  return { emailA, passA2 };
}

