import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  addDaysIso,
  apiJson,
  fillContactFields,
  getTodayVietnamIso,
} from "./e2eBooking72Helpers.mjs";

export async function runAvailabilityScenarios({
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
  diagnostics,
  shotSaver,
  record,
  metrics,
}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const today = getTodayVietnamIso();
  const dSold = addDaysIso(today, 4);
  const dSoldEnd = addDaysIso(today, 5);
  const dInsuff = addDaysIso(today, 6);
  const dInsuffEnd = addDaysIso(today, 7);
  const dExact = addDaysIso(today, 8);
  const dExactEnd = addDaysIso(today, 9);
  const dUnscheduled = addDaysIso(today, 45);
  const dUnscheduledEnd = addDaysIso(today, 46);
  const dRaceA = addDaysIso(today, 10);
  const dRaceAEnd = addDaysIso(today, 11);
  const dRaceB = addDaysIso(today, 12);
  const dRaceBEnd = addDaysIso(today, 13);
  const d409 = addDaysIso(today, 14);
  const d409End = addDaysIso(today, 15);

  const servicesRes = await apiJson(apiBaseUrl, "GET", "/services?limit=20");
  const allServices = servicesRes.body.data;
  const hotel = allServices.find((s) => s.code === "dulichcongdoan");
  const habana = allServices.find((s) => s.code === "habana");
  const atk = allServices.find((s) => s.code.toLowerCase().includes("atk") || s.name.includes("ATK"));
  const hvg = allServices.find((s) => s.code.toLowerCase().includes("hvg") || s.name.includes("Teambuilding"));
  assert.ok(hotel && habana && atk && hvg, "Phải đủ dữ liệu dịch vụ test");

  const hotelDetail = (await apiJson(apiBaseUrl, "GET", `/services/${hotel.id}`)).body.data;
  const hotelOpt = hotelDetail.options.find((o) => o.unitPriceVnd !== null);
  const atkDetail = (await apiJson(apiBaseUrl, "GET", `/services/${atk.id}`)).body.data;
  const atkOpt = atkDetail.options[0];

  // Chuẩn bị tồn phòng/chỗ chính xác (remaining = targetRemaining) trên travel_ai_agent_test
  const setRemaining = async (optId, date, targetRemaining) => {
    const probe = await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${date}`, {
      token: adminToken,
      body: { capacity: 100, isSimulated: true },
    });
    assert.equal(probe.status, 200, `Đọc reservedCount cho ${date} phải thành công`);
    const reserved = probe.body.data.reservedCount ?? 0;
    const res = await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${date}`, {
      token: adminToken,
      body: { capacity: reserved + targetRemaining, isSimulated: true },
    });
    assert.equal(res.status, 200, `Cập nhật remaining=${targetRemaining} cho ${date} phải thành công`);
    assert.equal(res.body.data.remainingQuantity, targetRemaining);
  };
  await setRemaining(hotelOpt.id, dSold, 0);
  await setRemaining(hotelOpt.id, dInsuff, 2);
  await setRemaining(hotelOpt.id, dExact, 3);
  await setRemaining(hotelOpt.id, dRaceA, 1);
  await setRemaining(hotelOpt.id, dRaceB, 4);
  await setRemaining(hotelOpt.id, d409, 2);
  await setRemaining(atkOpt.id, dSold, 0);
  await setRemaining(atkOpt.id, dInsuff, 2);
  await setRemaining(atkOpt.id, dExact, 5);

  // Kiểm tra ServiceCard hiển thị nhãn gợi ý (không số giả)
  await page.goto(`${webUrl}/hotels`, { waitUntil: "networkidle" });
  await page.getByText("Chọn ngày để xem phòng").first().waitFor({ state: "visible" });
  await page.goto(`${webUrl}/tours`, { waitUntil: "networkidle" });
  await page.getByText("Xem lịch khởi hành").first().waitFor({ state: "visible" });

  // ===== TC-73-06: Khách sạn còn 0 phòng -> "Hết phòng" =====
  await page.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const hDates = page.locator('#hotel-booking-section input[type="date"]');
  const hQty = page.locator('#hotel-booking-section input[type="number"]');
  const hBadge = page.getByTestId("hotel-availability-badge");
  const hOptBadge = page.getByTestId(`option-availability-${hotelOpt.id}`);

  await hDates.nth(0).fill(dSold);
  await hDates.nth(1).fill(dSoldEnd);
  await hQty.fill("1");
  await hBadge.filter({ hasText: /^Hết phòng$/ }).waitFor({ state: "visible" });
  const soldText = await page.locator("#hotel-booking-section .booking-summary-box").innerText();
  assert.equal(soldText.includes("Không đủ phòng"), false, "Còn 0 không được ghi 'Không đủ phòng'");
  assert.equal((await hOptBadge.innerText()).trim(), "Hết phòng", "ServiceOptionList phải đồng bộ 'Hết phòng'");
  await shotSaver.saveLocator(
    page.locator("#hotel-booking-section .booking-summary-box"),
    "after_06_hotel_soldout.png"
  );
  record("TC-73-06", "Khách sạn còn 0 phòng", "Hiển thị chính xác 'Hết phòng', đồng bộ OptionList");

  // ===== TC-73-07: Khách sạn còn 2 phòng, chọn 3 phòng -> "Không đủ phòng (chỉ còn 2 phòng)" =====
  await hDates.nth(0).fill(dInsuff);
  await hDates.nth(1).fill(dInsuffEnd);
  await hQty.fill("3");
  await hBadge
    .filter({ hasText: /^Không đủ phòng \(chỉ còn 2 phòng\)$/ })
    .waitFor({ state: "visible" });
  const insuffText = await page.locator("#hotel-booking-section .booking-summary-box").innerText();
  assert.equal(insuffText.includes("Hết phòng"), false, "Còn 2 không được ghi 'Hết phòng'");
  assert.equal((await hOptBadge.innerText()).trim(), "Không đủ phòng (chỉ còn 2 phòng)");
  await shotSaver.saveLocator(
    page.locator("#hotel-booking-section .booking-summary-box"),
    "after_07_hotel_insufficient.png"
  );
  record("TC-73-07", "Khách sạn còn 2 phòng, chọn 3 phòng", "Hiển thị 'Không đủ phòng (chỉ còn 2 phòng)'");

  // ===== TC-73-08: Khách sạn còn 3 phòng, chọn 3 phòng -> "Còn 3 phòng" =====
  await hDates.nth(0).fill(dExact);
  await hDates.nth(1).fill(dExactEnd);
  await hQty.fill("3");
  await hBadge.filter({ hasText: /^Còn 3 phòng$/ }).waitFor({ state: "visible" });
  assert.equal((await hOptBadge.innerText()).trim(), "Còn 3 phòng");
  record("TC-73-08", "Khách sạn còn 3 phòng, chọn 3 phòng", "Hiển thị 'Còn 3 phòng', đồng bộ OptionList");

  // ===== TC-73-12 (Khách sạn): Chưa chọn ngày =====
  await hDates.nth(0).fill("");
  await hBadge.filter({ hasText: /^Chọn ngày để kiểm tra phòng$/ }).waitFor({ state: "visible" });

  // ===== TC-73-13: Chưa có lịch phòng =====
  await hDates.nth(0).fill(dUnscheduled);
  await hDates.nth(1).fill(dUnscheduledEnd);
  await hQty.fill("1");
  await hBadge.filter({ hasText: /^Chưa có lịch phòng$/ }).waitFor({ state: "visible" });
  record("TC-73-13", "Chưa có lịch phòng", "Hiển thị 'Chưa có lịch phòng', không nhầm Hết phòng");

  // ===== TC-73-16: Đổi ngày liên tục, API trả không đúng thứ tự -> không ghi đè dữ liệu mới =====
  let delayedFirst = false;
  const raceHandler = async (route) => {
    const req = route.request();
    const postData = req.postDataJSON?.();
    if (postData?.startDate === dRaceA && !delayedFirst) {
      delayedFirst = true;
      await new Promise((r) => setTimeout(r, 850));
    }
    await route.continue().catch(() => {});
  };
  await page.route("**/api/v1/availability/check", raceHandler);
  await hDates.nth(0).fill(dRaceA);
  await hDates.nth(1).fill(dRaceAEnd);
  await page.waitForTimeout(80);
  await hDates.nth(0).fill(dRaceB);
  await hDates.nth(1).fill(dRaceBEnd);
  await hBadge.filter({ hasText: /^Còn 4 phòng$/ }).waitFor({ state: "visible" });
  await page.waitForTimeout(1000);
  assert.equal(
    (await hBadge.innerText()).trim(),
    "Còn 4 phòng",
    "Phản hồi cũ (dRaceA=1 phòng) không được ghi đè phản hồi mới (dRaceB=4 phòng)"
  );
  await page.unroute("**/api/v1/availability/check", raceHandler);
  record("TC-73-16", "Đổi ngày liên tục không dùng dữ liệu cũ", "Giữ đúng 'Còn 4 phòng' sau khi phản hồi trễ về");

  // ===== TC-73-17: Lỗi 409 INSUFFICIENT_AVAILABILITY -> cập nhật đồng bộ lại toàn bộ =====
  await hDates.nth(0).fill(d409);
  await hDates.nth(1).fill(d409End);
  await hQty.fill("2");
  await hBadge.filter({ hasText: /^Còn 2 phòng$/ }).waitFor({ state: "visible" });
  await fillContactFields(page, {
    name: "Khách Test 409 Sync",
    phone: "0912333444",
    email: "sync409@ictu.edu.vn",
  });
  // Một khách khác đặt mất 1 phòng trước khi bấm xác nhận -> chỉ còn 1 phòng
  const stealRes = await apiJson(apiBaseUrl, "POST", "/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: hotelOpt.id,
      startDate: d409,
      endDate: d409End,
      quantity: 1,
      contact: { name: "Khách Đặt Trước", phone: "0912000999", email: "pre@ictu.edu.vn" },
    },
  });
  assert.equal(stealRes.status, 201);
  metrics.intentionalSimulatedErrors += 1;
  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.getByTestId("booking-exception-banner").waitFor({ state: "visible" });
  const bannerTxt = await page.getByTestId("booking-exception-banner").innerText();
  assert.ok(bannerTxt.includes("Không đủ phòng (chỉ còn 1 phòng)"), "Banner 409 phải dùng câu chuẩn");
  await hBadge.filter({ hasText: /^Không đủ phòng \(chỉ còn 1 phòng\)$/ }).waitFor({ state: "visible" });
  assert.equal((await hOptBadge.innerText()).trim(), "Không đủ phòng (chỉ còn 1 phòng)");
  record("TC-73-17", "Cập nhật đồng bộ sau lỗi 409", "Banner, Summary và OptionList cùng cập nhật 'chỉ còn 1 phòng'");

  // ===== TC-73-14: Chưa xác minh giá (Habana) =====
  await page.goto(`${webUrl}/services/${habana.id}`, { waitUntil: "networkidle" });
  await page
    .getByTestId("hotel-availability-badge")
    .filter({ hasText: /^Chưa xác minh giá – Vui lòng liên hệ$/ })
    .waitFor({ state: "visible" });
  assert.equal(
    await page.getByRole("button", { name: "Xác nhận đặt phòng" }).isDisabled(),
    true,
    "Phải khóa nút đặt khi chưa xác minh giá"
  );
  record("TC-73-14", "Chưa xác minh giá", "Habana hiển thị 'Chưa xác minh giá – Vui lòng liên hệ' và khóa nút đặt");

  // ===== TC-73-09, TC-73-10, TC-73-11, TC-73-12 (Tour), TC-73-15 =====
  await page.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đặt tour" }).first().click();
  const tSelect = page.locator("#tour-booking-section select").last();
  const tQty = page.locator('#tour-booking-section input[type="number"]');
  const tBadge = page.getByTestId("tour-availability-badge");
  const tOptBadge = page.getByTestId(`option-availability-${atkOpt.id}`);

  // TC-73-09: Tour còn 0 chỗ -> "Hết chỗ"
  await tSelect.selectOption(dSold);
  await tQty.fill("1");
  await tBadge.filter({ hasText: /^Hết chỗ$/ }).waitFor({ state: "visible" });
  const tSoldBox = await page.locator("#tour-booking-section .booking-summary-box").innerText();
  assert.equal(tSoldBox.includes("Hết chỗ / Không đủ chỗ"), false);
  await shotSaver.saveLocator(
    page.locator("#tour-booking-section .booking-summary-box"),
    "after_08_tour_soldout.png"
  );
  record("TC-73-09", "Tour còn 0 chỗ", "Hiển thị chính xác 'Hết chỗ'");

  // TC-73-10: Tour còn 2 chỗ, chọn 3 khách -> "Không đủ chỗ (chỉ còn 2 chỗ)"
  await tSelect.selectOption(dInsuff);
  await tQty.fill("3");
  await tBadge.filter({ hasText: /^Không đủ chỗ \(chỉ còn 2 chỗ\)$/ }).waitFor({ state: "visible" });
  await shotSaver.saveLocator(
    page.locator("#tour-booking-section .booking-summary-box"),
    "after_09_tour_insufficient.png"
  );
  record("TC-73-10", "Tour còn 2 chỗ, chọn 3 khách", "Hiển thị 'Không đủ chỗ (chỉ còn 2 chỗ)'");

  // TC-73-11 + TC-73-15: Tour còn đủ chỗ & dropdown + summary + OptionList cùng số chỗ
  await tSelect.selectOption(dExact);
  await tQty.fill("2");
  await tBadge.filter({ hasText: /^Còn 5 chỗ$/ }).waitFor({ state: "visible" });
  assert.equal((await tOptBadge.innerText()).trim(), "Còn 5 chỗ");
  const optText = await tSelect.locator(`option[value="${dExact}"]`).innerText();
  assert.ok(optText.includes("Còn 5 chỗ"), "Dropdown ngày khởi hành phải cùng 'Còn 5 chỗ'");
  await shotSaver.saveLocator(
    page.locator("#tour-booking-section"),
    "after_10_tour_dropdown_synced.png"
  );

  // Kiểm tra tour HVG dưới minGuests (30 < 31) không nhầm với hết chỗ
  await page.goto(`${webUrl}/services/${hvg.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đặt tour" }).first().click();
  await page.locator('#tour-booking-section input[type="number"]').fill("30");
  await page
    .getByTestId("tour-availability-badge")
    .filter({ hasText: /Áp dụng từ 31 khách/ })
    .waitFor({ state: "visible" });
  record("TC-73-11", "Tour còn đủ chỗ & không nhầm minGuests với hết chỗ", "ATK 'Còn 5 chỗ'; HVG 30 khách báo quy tắc từ 31 khách");

  // TC-73-12 (Tour): Chưa chọn ngày khởi hành
  await page.locator("#tour-booking-section select").last().selectOption("");
  await page
    .getByTestId("tour-availability-badge")
    .filter({ hasText: /^Chọn ngày khởi hành để kiểm tra$/ })
    .waitFor({ state: "visible" });
  record("TC-73-12", "Chưa chọn ngày (Khách sạn & Tour)", "Hiển thị đúng câu hướng dẫn chọn ngày");
  record("TC-73-15", "Dropdown, Summary và OptionList cùng số chỗ", "Cả 3 khu vực hiển thị đồng bộ 'Còn 5 chỗ'");

  void diagnostics;
}
