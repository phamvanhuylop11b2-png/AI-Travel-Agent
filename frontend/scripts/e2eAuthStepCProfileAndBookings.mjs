import assert from "node:assert/strict";
import { loginRole } from "./e2eBooking72Helpers.mjs";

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

export async function runStepCProfileBookingsCompat({
  browser,
  webUrl,
  apiBaseUrl,
  adminEmail,
  adminPassword,
  emailA,
  passA,
  shotSaver,
}) {
  const report = {};
  const adminToken = await loginRole(apiBaseUrl, adminEmail, adminPassword);

  const svcRes = await fetch(`${apiBaseUrl}/services?limit=20`);
  const services = (await svcRes.json()).data;
  const hotel = services.find((s) => s.type === "HOTEL" && s.fromPriceVnd !== null);
  const tour = services.find((s) => s.type === "TOUR" && s.fromPriceVnd !== null);
  assert.ok(hotel && tour);

  // 1. Mục 4: Kiểm tra thông tin cá nhân (tiếng Việt có dấu, khoảng trắng, tên dài, SĐT lỗi/rỗng, hủy, F5, updated_at)
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await ctxA.newPage();
  await pageA.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await pageA.fill("#login-email", emailA);
  await pageA.fill("#login-password", passA);
  await pageA.getByTestId("login-submit-button").click();
  await pageA.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  const meBefore = await pageA.evaluate(async (base) => {
    const r = await fetch(`${base}/auth/me`, { credentials: "include" });
    return r.json();
  }, apiBaseUrl);

  await pageA.goto(`${webUrl}/profile`, { waitUntil: "networkidle" });
  await pageA.getByTestId("profile-edit-button").click();
  // Kiểm tra tên > 120 ký tự & SĐT không hợp lệ bị chặn
  await pageA.fill("#profile-full-name", "A".repeat(125));
  await pageA.fill("#profile-phone", "abc-123");
  await pageA.getByTestId("profile-save-button").click();
  await pageA.getByText(/không được vượt quá 120 ký tự/i).waitFor({ state: "visible" });
  await pageA.getByText(/Số điện thoại/i).first().waitFor({ state: "visible" });

  // Hủy chỉnh sửa khôi phục nguyên trạng
  await pageA.getByTestId("profile-cancel-button").click();
  assert.equal(await pageA.inputValue("#profile-full-name"), meBefore.data.fullName);

  // Lưu tên tiếng Việt có dấu + khoảng trắng đầu cuối + để trống SĐT -> F5 & đối chiếu updatedAt
  await pageA.getByTestId("profile-edit-button").click();
  await pageA.fill("#profile-full-name", "   Đặng Hoàng Phương Thảo   ");
  await pageA.fill("#profile-phone", "");
  await pageA.getByTestId("profile-save-button").click();
  await pageA.getByTestId("profile-success-banner").waitFor({ state: "visible" });

  await pageA.reload({ waitUntil: "networkidle" });
  assert.equal(await pageA.inputValue("#profile-full-name"), "Đặng Hoàng Phương Thảo");
  assert.equal(await pageA.inputValue("#profile-phone"), "");
  assert.equal(await pageA.isDisabled("#profile-email"), true);

  const meAfter = await pageA.evaluate(async (base) => {
    const r = await fetch(`${base}/auth/me`, { credentials: "include" });
    return r.json();
  }, apiBaseUrl);
  assert.ok(Date.parse(meAfter.data.updatedAt) > Date.parse(meBefore.data.updatedAt), "updated_at phải tăng");

  // Cập nhật tên dài hợp lệ (40 ký tự tiếng Việt) + SĐT hợp lệ để kiểm tra Navbar tên dài
  await pageA.getByTestId("profile-edit-button").click();
  await pageA.fill("#profile-full-name", "Nguyễn Hoàng Minh Phương Thảo Ngọc Anh");
  await pageA.fill("#profile-phone", "0912 345 678");
  await pageA.getByTestId("profile-save-button").click();
  await pageA.getByTestId("profile-success-banner").waitFor({ state: "visible" });
  await pageA.getByTestId("user-menu-trigger").click();
  await shotSaver.savePage(pageA, "18_long_username_user_menu.png", false);
  await pageA.keyboard.press("Escape");
  report.profileEdgeCasesAndUpdatedAt = "PASS";

  // 2. Mục 5: Tạo 6 đơn cho Khách A (4 HOTEL + 2 TOUR), Admin hủy 1 đơn -> kiểm tra phân trang, lọc, sắp xếp mới nhất
  const hotelDetail = (await (await fetch(`${apiBaseUrl}/services/${hotel.id}`)).json()).data;
  const tourDetail = (await (await fetch(`${apiBaseUrl}/services/${tour.id}`)).json()).data;
  const hotelOpt = hotelDetail.options.find((o) => o.unitPriceVnd !== null);
  const tourOpt = tourDetail.options.find((o) => o.unitPriceVnd !== null);
  const tourDates = tourOpt.scheduleDates.filter((d) => d.remainingQuantity >= 35).slice(0, 2);

  const createdIds = await pageA.evaluate(
    async ({ base, hotelOptId, tourOptId, dates, tDates, email }) => {
      const csrf = document.cookie
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith("travel_ai_csrf="))
        ?.split("=")[1];
      const post = async (body) => {
        const r = await fetch(`${base}/bookings`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": decodeURIComponent(csrf || ""),
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify(body),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(`Create booking failed ${r.status}: ${JSON.stringify(j)}`);
        return j.data;
      };
      const results = [];
      for (const [s, e] of dates) {
        results.push(
          await post({
            optionId: hotelOptId,
            startDate: s,
            endDate: e,
            quantity: 1,
            source: "MANUAL",
            contact: { name: "Khách A", phone: "0912345678", email },
          })
        );
      }
      for (const td of tDates) {
        results.push(
          await post({
            optionId: tourOptId,
            startDate: td.date,
            quantity: 31,
            source: "MANUAL",
            contact: { name: "Khách A", phone: "0912345678", email },
          })
        );
      }
      return results;
    },
    {
      base: apiBaseUrl,
      hotelOptId: hotelOpt.id,
      tourOptId: tourOpt.id,
      dates: [
        [addDaysIso(1), addDaysIso(2)],
        [addDaysIso(2), addDaysIso(3)],
        [addDaysIso(3), addDaysIso(4)],
        [addDaysIso(4), addDaysIso(5)],
      ],
      tDates: tourDates,
      email: emailA,
    }
  );
  assert.equal(createdIds.length, 6);

  // Admin hủy đơn phòng đầu tiên của Khách A -> giữ nguyên tổng tiền lịch sử
  const cancelledTarget = createdIds[0];
  const cancelRes = await fetch(`${apiBaseUrl}/admin/bookings/${cancelledTarget.id}/cancel`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(cancelRes.status, 200);

  await pageA.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await pageA.getByText("Tổng cộng: 6 đơn").waitFor({ state: "visible" });
  assert.equal(await pageA.getByTestId("my-booking-card").count(), 5);
  // Kiểm tra đơn mới nhất hiển thị đầu tiên
  const firstCardId = await pageA.getByTestId("my-booking-card").first().getAttribute("data-booking-id");
  assert.equal(firstCardId, createdIds[5].id, "Đơn mới nhất phải hiển thị trước");
  await shotSaver.savePage(pageA, "14_my_bookings_pagination_and_cancel.png", false);

  // Sang trang 2 -> có đúng 1 đơn (chính là đơn bị hủy cũ nhất)
  await pageA.getByRole("button", { name: "Trang sau" }).click();
  await pageA.getByText("Trang 2 / 2").waitFor({ state: "visible" });
  assert.equal(await pageA.getByTestId("my-booking-card").count(), 1);
  assert.equal(
    await pageA.getByTestId("my-booking-card").first().getAttribute("data-booking-id"),
    cancelledTarget.id
  );

  // Lọc CANCELLED -> đúng 1 đơn & giữ nguyên tổng tiền lịch sử; Lọc TOUR -> 2 đơn; Lọc HOTEL -> 4 đơn
  await pageA.selectOption("#my-bookings-status-filter", "CANCELLED");
  await pageA.getByText("Tổng cộng: 1 đơn").waitFor({ state: "visible" });
  const cancelledCard = pageA.getByTestId("my-booking-card").first();
  await cancelledCard.getByText("Đã hủy", { exact: true }).waitFor({ state: "visible" });
  const expectedHistVnd = new Intl.NumberFormat("vi-VN").format(cancelledTarget.totalAmountVnd);
  assert.ok((await cancelledCard.textContent())?.includes(expectedHistVnd), "Đơn hủy phải giữ nguyên tổng tiền lịch sử");
  await pageA.selectOption("#my-bookings-status-filter", "CONFIRMED");
  await pageA.getByText("Tổng cộng: 5 đơn").waitFor({ state: "visible" });
  await pageA.selectOption("#my-bookings-status-filter", "ALL");
  await pageA.selectOption("#my-bookings-type-filter", "TOUR");
  await pageA.getByText("Tổng cộng: 2 đơn").waitFor({ state: "visible" });
  await pageA.selectOption("#my-bookings-type-filter", "HOTEL");
  await pageA.getByText("Tổng cộng: 4 đơn").waitFor({ state: "visible" });
  report.myBookingsPaginationFiltersCancel = "PASS";

  // 3. Mục 6: Mất mạng SAU KHI server đã ghi đơn -> F5 -> Kiểm tra trạng thái -> FOUND (0 trùng, 0 trừ tồn 2 lần)
  const recoveryStart = addDaysIso(7);
  const recoveryEnd = addDaysIso(8);
  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  await pageA.getByLabel("Ngày nhận phòng *").fill(recoveryStart);
  await pageA.getByLabel("Ngày trả phòng *").fill(recoveryEnd);

  let serverBookingCreatedId = null;
  await pageA.route("**/api/v1/bookings", async (route) => {
    if (route.request().method() === "POST" && !serverBookingCreatedId) {
      const upstream = await route.fetch();
      const json = await upstream.json();
      serverBookingCreatedId = json.data?.id || null;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await pageA.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await pageA.getByRole("button", { name: /Kiểm tra trạng thái đơn/i }).waitFor({ state: "visible" });
  await pageA.unroute("**/api/v1/bookings");
  assert.ok(serverBookingCreatedId, "Server phải đã ghi đơn trước khi mất phản hồi");

  await pageA.reload({ waitUntil: "networkidle" });
  await pageA.getByRole("button", { name: /Kiểm tra trạng thái đơn/i }).click();
  await pageA.waitForURL(`**/bookings/${serverBookingCreatedId}`, { timeout: 12000 });
  report.networkLossAfterServerWriteRecovery = "PASS";

  // 4. Mục 6: Hết phiên trong lúc đang đặt -> 401 (không tự hạ cấp thành đơn vãng lai, không trừ tồn)
  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  await pageA.getByLabel("Ngày nhận phòng *").fill(addDaysIso(8));
  await pageA.getByLabel("Ngày trả phòng *").fill(addDaysIso(9));

  // Đăng xuất trên trình duyệt thứ 2 để làm vô hiệu token_version của Khách A
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p2 = await ctx2.newPage();
  await p2.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await p2.fill("#login-email", emailA);
  await p2.fill("#login-password", passA);
  await p2.getByTestId("login-submit-button").click();
  await p2.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  await p2.getByTestId("user-menu-trigger").click();
  await p2.getByTestId("user-menu-logout").click();
  await p2.getByTestId("navbar-login-link").waitFor({ state: "visible" });
  await ctx2.close();

  const [expiredResp] = await Promise.all([
    pageA.waitForResponse(
      (r) => r.url().includes("/api/v1/bookings") && r.request().method() === "POST"
    ),
    pageA.getByRole("button", { name: "Xác nhận đặt phòng" }).click(),
  ]);
  assert.equal(expiredResp.status(), 401, "Hết phiên lúc đặt phải trả 401 thay vì tạo đơn vãng lai");
  await pageA.getByTestId("navbar-login-link").waitFor({ state: "visible", timeout: 10000 });
  report.sessionExpiredDuringBooking = "PASS";

  // 5. Mục 6: Đăng nhập khi đang nhập form đặt (không ghi đè) + Đăng xuất khi đang nhập form đặt (xóa sạch)
  await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  await pageA.getByLabel("Họ và tên *").fill("Tên Khách Đang Gõ Dở");
  const tabLogin = await ctxA.newPage();
  await tabLogin.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await tabLogin.fill("#login-email", emailA);
  await tabLogin.fill("#login-password", passA);
  await tabLogin.getByTestId("login-submit-button").click();
  await tabLogin.getByTestId("navbar-user-menu").waitFor({ state: "visible" });
  // Tab form tự đồng bộ: giữ nguyên tên đang gõ, điền sẵn email/SĐT
  await pageA.getByTestId("navbar-user-menu").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await pageA.getByLabel("Họ và tên *").inputValue(), "Tên Khách Đang Gõ Dở");
  assert.equal(await pageA.getByLabel("Email *").inputValue(), emailA);

  // Đăng xuất ở Tab 2 -> Tab form xóa sạch thông tin liên hệ ngay lập tức
  await tabLogin.getByTestId("user-menu-trigger").click();
  await tabLogin.getByTestId("user-menu-logout").click();
  await tabLogin.getByTestId("navbar-login-link").waitFor({ state: "visible" });
  await pageA.getByTestId("navbar-login-link").waitFor({ state: "visible", timeout: 10000 });
  assert.equal(await pageA.getByLabel("Họ và tên *").inputValue(), "");
  assert.equal(await pageA.getByLabel("Email *").inputValue(), "");
  await tabLogin.close();
  report.loginAndLogoutWhileTypingBookingForm = "PASS";

  // 6. Khách vãng lai đặt Tour (bổ sung cùng khách vãng lai đặt phòng đã kiểm ở 7.2)
  await pageA.goto(`${webUrl}/services/${tour.id}`, { waitUntil: "networkidle" });
  await pageA.getByRole("button", { name: /Đặt tour/i }).first().click();
  await pageA.getByLabel("Họ và tên *").fill("Khách Vãng Lai Đặt Tour");
  await pageA.getByLabel("Số điện thoại *").fill("0977666555");
  await pageA.getByLabel("Email *").fill("guest.tour.stepc@example.com");
  const tourQtyInput = pageA.locator('input[type="number"]').first();
  await tourQtyInput.fill("31");
  await pageA.getByRole("button", { name: "Xác nhận đặt tour" }).click();
  await pageA.waitForURL("**/bookings/*", { timeout: 12000 });
  report.guestTourBooking = "PASS";

  await ctxA.close();
  return { report, bookingIdForResponsive: createdIds[5].id };
}
