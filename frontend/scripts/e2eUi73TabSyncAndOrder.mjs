import assert from "node:assert/strict";
import {
  addDaysIso,
  apiJson,
  attachDiagnostics,
  fillContactFields,
  getTodayVietnamIso,
} from "./e2eBooking72Helpers.mjs";

async function setPageVisibility(page, state) {
  await page.evaluate((nextState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => nextState,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

export async function runTabSyncAndOutOfOrderScenarios({
  browser,
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
  diagnostics,
  shotSaver,
  record,
  metrics,
}) {
  const today = getTodayVietnamIso();
  const services = (await apiJson(apiBaseUrl, "GET", "/services?limit=20")).body.data;
  const hotel = services.find((s) => s.code === "dulichcongdoan");
  const atk = services.find((s) => s.code.toLowerCase().includes("atk") || s.name.includes("ATK"));
  assert.ok(hotel && atk);

  const hotelDetail = (await apiJson(apiBaseUrl, "GET", `/services/${hotel.id}`)).body.data;
  const hotelOptA = hotelDetail.options[0];
  const hotelOptB = hotelDetail.options[1];
  assert.ok(hotelOptA && hotelOptB, "Khách sạn Công Đoàn phải có >= 2 loại phòng");
  const atkDetail = (await apiJson(apiBaseUrl, "GET", `/services/${atk.id}`)).body.data;
  const atkOpt = atkDetail.options[0];

  const setRemaining = async (optId, date, target) => {
    const probe = await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${date}`, {
      token: adminToken,
      body: { capacity: 100, isSimulated: true },
    });
    const reserved = probe.body.data.reservedCount ?? 0;
    const res = await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${date}`, {
      token: adminToken,
      body: { capacity: reserved + target, isSimulated: true },
    });
    assert.equal(res.status, 200);
  };

  const dHotelSync = addDaysIso(today, 19);
  const dHotelSyncEnd = addDaysIso(today, 20);
  const dTourSync = addDaysIso(today, 20);
  const dOptSwitch = addDaysIso(today, 21);
  const dOptSwitchEnd = addDaysIso(today, 22);
  const dTourRaceA = addDaysIso(today, 22);
  const dTourRaceB = addDaysIso(today, 23);

  await setRemaining(hotelOptA.id, dHotelSync, 5);
  await setRemaining(atkOpt.id, dTourSync, 6);
  await setRemaining(hotelOptA.id, dOptSwitch, 1);
  await setRemaining(hotelOptB.id, dOptSwitch, 4);
  await setRemaining(atkOpt.id, dTourRaceA, 1);
  await setRemaining(atkOpt.id, dTourRaceB, 5);

  // ===== 2 BrowserContext độc lập cho TC-73-24, TC-73-25, TC-73-26 =====
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const diagA = attachDiagnostics(pageA);
    const diagB = attachDiagnostics(pageB);

    let availCheckCountA = 0;
    pageA.on("request", (req) => {
      if (req.url().includes("/api/v1/availability/check")) availCheckCountA += 1;
    });

    // ----- TC-73-24: Đồng bộ khi quay lại tab (Khách sạn) -----
    await pageA.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
    const hDatesA = pageA.locator('#hotel-booking-section input[type="date"]');
    await hDatesA.nth(0).fill(dHotelSync);
    await hDatesA.nth(1).fill(dHotelSyncEnd);
    await pageA.locator('#hotel-booking-section input[type="number"]').fill("1");
    await pageA.getByLabel("Họ và tên *").fill("Khách A Đang Nhập Dở");
    await pageA.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn 5 phòng$/ }).waitFor();

    // Khách A chuyển sang tab khác (ẩn tab 1)
    const tab2A = await ctxA.newPage();
    await tab2A.bringToFront();
    await setPageVisibility(pageA, "hidden");

    // Khách B ở BrowserContext độc lập đặt 2 phòng qua giao diện thật
    await pageB.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
    const hDatesB = pageB.locator('#hotel-booking-section input[type="date"]');
    await hDatesB.nth(0).fill(dHotelSync);
    await hDatesB.nth(1).fill(dHotelSyncEnd);
    await pageB.locator('#hotel-booking-section input[type="number"]').fill("2");
    await pageB.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn 5 phòng$/ }).waitFor();
    await fillContactFields(pageB, {
      name: "Khách B Đặt Phòng",
      phone: "0915111222",
      email: "guestb.hotel@ictu.edu.vn",
    });
    await pageB.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
    await pageB.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
    const hotelBookingBId = pageB.url().split("/").pop();

    // Khách A quay lại tab -> tự cập nhật "Còn 3 phòng", giữ nguyên form, không reload, không lặp vô hạn
    const reqBeforeReturn = availCheckCountA;
    await pageA.bringToFront();
    await setPageVisibility(pageA, "visible");
    await pageA.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn 3 phòng$/ }).waitFor();
    assert.equal(
      (await pageA.getByTestId(`option-availability-${hotelOptA.id}`).innerText()).trim(),
      "Còn 3 phòng"
    );
    assert.equal(
      await pageA.getByLabel("Họ và tên *").inputValue(),
      "Khách A Đang Nhập Dở",
      "Quay lại tab không được tải lại trang hay làm mất dữ liệu khách đang nhập"
    );
    await pageA.waitForTimeout(1200);
    const reqDeltaHotel = availCheckCountA - reqBeforeReturn;
    assert.ok(reqDeltaHotel >= 1 && reqDeltaHotel <= 2, `Không được lặp request vô hạn (delta=${reqDeltaHotel})`);
    await shotSaver.saveLocator(pageA.locator("#hotel-booking-section"), "after_27_tab_sync_hotel.png");
    record("TC-73-24", "Đồng bộ khi quay lại tab (Khách sạn)", `Tự cập nhật 5->3 phòng (delta=${reqDeltaHotel} req), giữ nguyên form`);

    // ----- TC-73-26 (phần Khách sạn): Admin hủy đơn của B -> A quay lại tab tự tăng 3 -> 5 phòng -----
    await setPageVisibility(pageA, "hidden");
    assert.equal(
      (await apiJson(apiBaseUrl, "POST", `/admin/bookings/${hotelBookingBId}/cancel`, { token: adminToken })).status,
      200
    );
    await setPageVisibility(pageA, "visible");
    await pageA.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn 5 phòng$/ }).waitFor();
    await shotSaver.saveLocator(
      pageA.locator("#hotel-booking-section .booking-summary-box"),
      "after_29_tab_sync_after_admin_cancel.png"
    );

    // ----- TC-73-25: Đồng bộ khi quay lại tab (Tour) -----
    await pageA.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
    await pageA.getByRole("button", { name: "Đặt tour" }).first().click();
    await pageA.locator("#tour-booking-section select").last().selectOption(dTourSync);
    await pageA.locator('#tour-booking-section input[type="number"]').fill("2");
    await pageA.getByLabel("Họ và tên *").fill("Khách Tour A Giữ Form");
    await pageA.getByTestId("tour-availability-badge").filter({ hasText: /^Còn 6 chỗ$/ }).waitFor();

    await tab2A.bringToFront();
    await setPageVisibility(pageA, "hidden");

    await pageB.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
    await pageB.getByRole("button", { name: "Đặt tour" }).first().click();
    await pageB.locator("#tour-booking-section select").last().selectOption(dTourSync);
    await pageB.locator('#tour-booking-section input[type="number"]').fill("2");
    await pageB.getByTestId("tour-availability-badge").filter({ hasText: /^Còn 6 chỗ$/ }).waitFor();
    await fillContactFields(pageB, {
      name: "Khách B Đặt Tour",
      phone: "0915333444",
      email: "guestb.tour@ictu.edu.vn",
    });
    await pageB.getByRole("button", { name: "Xác nhận đặt tour" }).click();
    await pageB.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
    const tourBookingBId = pageB.url().split("/").pop();

    const reqBeforeTourReturn = availCheckCountA;
    await pageA.bringToFront();
    await setPageVisibility(pageA, "visible");
    await pageA.getByTestId("tour-availability-badge").filter({ hasText: /^Còn 4 chỗ$/ }).waitFor();
    const dropdownText = await pageA
      .locator(`#tour-booking-section select option[value="${dTourSync}"]`)
      .innerText();
    assert.ok(dropdownText.includes("Còn 4 chỗ"), "Dropdown ngày tour phải cập nhật 'Còn 4 chỗ'");
    assert.equal(await pageA.getByLabel("Họ và tên *").inputValue(), "Khách Tour A Giữ Form");
    await pageA.waitForTimeout(1200);
    const reqDeltaTour = availCheckCountA - reqBeforeTourReturn;
    assert.ok(reqDeltaTour >= 1 && reqDeltaTour <= 2, `Không lặp request tour vô hạn (delta=${reqDeltaTour})`);
    await shotSaver.saveLocator(pageA.locator("#tour-booking-section"), "after_28_tab_sync_tour.png");
    record("TC-73-25", "Đồng bộ khi quay lại tab (Tour)", `Tự cập nhật 6->4 chỗ (delta=${reqDeltaTour} req), không đóng form`);

    // ----- TC-73-26 (phần Tour): Admin hủy đơn tour -> A quay lại tab tự hồi 4 -> 6 chỗ -----
    await setPageVisibility(pageA, "hidden");
    assert.equal(
      (await apiJson(apiBaseUrl, "POST", `/admin/bookings/${tourBookingBId}/cancel`, { token: adminToken })).status,
      200
    );
    await setPageVisibility(pageA, "visible");
    await pageA.getByTestId("tour-availability-badge").filter({ hasText: /^Còn 6 chỗ$/ }).waitFor();
    record("TC-73-26", "Đồng bộ sau khi Admin hủy đơn hoàn chỗ", "Khách sạn hồi 3->5 phòng & Tour hồi 4->6 chỗ khi quay lại tab");

    assert.deepEqual(diagA.pageErrors, []);
    assert.deepEqual(diagA.consoleErrors, []);
    assert.deepEqual(diagA.server5xx, []);
    assert.deepEqual(diagB.pageErrors, []);
    assert.deepEqual(diagB.consoleErrors, []);
    assert.deepEqual(diagB.server5xx, []);
  } finally {
    await ctxA.close();
    await ctxB.close();
  }

  // ===== TC-73-27: Đổi hạng phòng & số lượng liên tục khi API trả chậm không đúng thứ tự =====
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const hDates = page.locator('#hotel-booking-section input[type="date"]');
  const hSelect = page.locator("#hotel-booking-section select").first();
  const hQty = page.locator('#hotel-booking-section input[type="number"]');
  const hBadge = page.getByTestId("hotel-availability-badge");

  await hDates.nth(0).fill(dOptSwitch);
  await hDates.nth(1).fill(dOptSwitchEnd);
  await hBadge.filter({ hasText: /^Còn 1 phòng$/ }).waitFor();

  let slowOptATriggered = false;
  const optRaceHandler = async (route) => {
    const body = route.request().postDataJSON?.();
    if (body?.optionId === hotelOptA.id && !slowOptATriggered) {
      slowOptATriggered = true;
      await new Promise((r) => setTimeout(r, 850));
    } else if (body?.quantity === 5) {
      await new Promise((r) => setTimeout(r, 700));
    }
    await route.continue().catch(() => {});
  };
  await page.route("**/api/v1/availability/check", optRaceHandler);

  // Đổi hạng phòng nhanh: optB -> optA (chậm) -> optB (nhanh)
  await hSelect.selectOption(hotelOptB.id);
  await page.waitForTimeout(40);
  await hSelect.selectOption(hotelOptA.id);
  await page.waitForTimeout(60);
  await hSelect.selectOption(hotelOptB.id);
  await hBadge.filter({ hasText: /^Còn 4 phòng$/ }).waitFor();
  await page.waitForTimeout(950);
  assert.equal((await hBadge.innerText()).trim(), "Còn 4 phòng", "Phản hồi chậm của hạng phòng cũ không được ghi đè");

  // Đổi số lượng liên tục: 5 (chậm) -> 2 (nhanh)
  await hQty.fill("5");
  await page.waitForTimeout(60);
  await hQty.fill("2");
  await hBadge.filter({ hasText: /^Còn 4 phòng$/ }).waitFor();
  await page.waitForTimeout(800);
  assert.equal((await hBadge.innerText()).trim(), "Còn 4 phòng", "Phản hồi chậm của số lượng cũ không được ghi đè");
  assert.equal(await page.locator("#hotel-booking-section [role='status']").count(), 0, "Trạng thái loading phải đóng");
  await page.unroute("**/api/v1/availability/check", optRaceHandler);
  await shotSaver.saveLocator(page.locator("#hotel-booking-section .booking-summary-box"), "after_30_rapid_option_switch.png");
  record("TC-73-27", "Đổi hạng phòng & số lượng liên tục không ghi đè dữ liệu mới", "Giữ đúng 'Còn 4 phòng' và đóng loading sạch");

  // ===== TC-73-28: Đổi ngày khởi hành tour liên tục + lỗi API không hiểu nhầm là hết chỗ =====
  await page.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đặt tour" }).first().click();
  const tSelect = page.locator("#tour-booking-section select").last();
  const tBadge = page.getByTestId("tour-availability-badge");

  let slowDateATriggered = false;
  const tourRaceHandler = async (route) => {
    const body = route.request().postDataJSON?.();
    if (body?.startDate === dTourRaceA && !slowDateATriggered) {
      slowDateATriggered = true;
      await new Promise((r) => setTimeout(r, 850));
    }
    await route.continue().catch(() => {});
  };
  await page.route("**/api/v1/availability/check", tourRaceHandler);
  await tSelect.selectOption(dTourRaceA);
  await page.waitForTimeout(60);
  await tSelect.selectOption(dTourRaceB);
  await tBadge.filter({ hasText: /^Còn 5 chỗ$/ }).waitFor();
  await page.waitForTimeout(950);
  assert.equal((await tBadge.innerText()).trim(), "Còn 5 chỗ", "Ngày tour cũ trả chậm không được ghi đè ngày mới");
  await page.unroute("**/api/v1/availability/check", tourRaceHandler);

  // Mô phỏng lỗi mạng API kiểm tra tồn tour -> hiện hộp lỗi, KHÔNG hiện "Hết chỗ"
  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  const abortAvail = async (route) => route.abort("failed");
  await page.route("**/api/v1/availability/check", abortAvail);
  await page.locator("#tour-booking-section").getByRole("button", { name: "Kiểm tra lại" }).click();
  const tourErrBox = page.locator("#tour-booking-section .status-box-error").first();
  await tourErrBox.waitFor({ state: "visible" });
  assert.equal((await tourErrBox.innerText()).includes("Hết chỗ"), false, "Lỗi API tour không được báo là Hết chỗ");
  await page.unroute("**/api/v1/availability/check", abortAvail);
  diagnostics.setAllowNetworkErrors(false);
  record("TC-73-28", "Đổi ngày tour liên tục & lỗi API không nhầm hết chỗ", "Giữ đúng 'Còn 5 chỗ', loading đóng, lỗi API tách biệt Hết chỗ");
}
