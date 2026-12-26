import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  addDaysIso,
  apiJson,
  captureShot,
  fillContactFields,
  findAvailableHotelRange,
  findAvailableTourDate,
} from "./e2eBooking72Helpers.mjs";

export async function runCancelAndTourSyncScenarios({
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
  customerToken,
  shots,
}) {
  // ================= Hủy đơn phòng nhiều đêm + Phân quyền + Hủy 2 lần =================
  const hotelsApi = await apiJson(apiBaseUrl, "GET", "/services?type=HOTEL&limit=20");
  const congDoan = hotelsApi.body.data.find((h) => h.code === "dulichcongdoan");
  const congDoanDetail = (await apiJson(apiBaseUrl, "GET", `/services/${congDoan.id}`)).body.data;
  const hotelOpt = congDoanDetail.options[0];

  const hotelCancelRange = await findAvailableHotelRange(apiBaseUrl, hotelOpt.id, {
    nights: 2,
    quantity: 2,
    minOffset: 10,
  });
  const hStart = hotelCancelRange.startDate;
  const hEnd = hotelCancelRange.endDate;
  const checkoutNightEnd = addDaysIso(hEnd, 1);
  const beforeStay = hotelCancelRange.remainingQuantity;
  const beforeCheckoutDay = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: hotelOpt.id, startDate: hEnd, endDate: checkoutNightEnd, quantity: 1 },
    })
  ).body.data.remainingQuantity;

  await page.goto(`${webUrl}/services/${congDoan.id}`, { waitUntil: "networkidle" });
  const dateInputs = page.locator('#hotel-booking-section input[type="date"]');
  await dateInputs.nth(0).fill(hStart);
  await dateInputs.nth(1).fill(hEnd);
  await page.locator('#hotel-booking-section input[type="number"]').fill("2");
  await fillContactFields(page, {
    name: "Khách Test Hủy Phòng",
    phone: "0917000111",
    email: "cancelhotel@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  await page.getByText("Trạng thái: Đã xác nhận (CONFIRMED)").waitFor({ state: "visible" });
  const hotelBookingId = page.url().split("/").pop();

  const afterBookStay = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: hotelOpt.id, startDate: hStart, endDate: hEnd, quantity: 1 },
    })
  ).body.data.remainingQuantity;
  const afterBookCheckout = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: hotelOpt.id, startDate: hEnd, endDate: checkoutNightEnd, quantity: 1 },
    })
  ).body.data.remainingQuantity;
  assert.equal(afterBookStay, beforeStay - 2, "Đặt 2 phòng phải trừ đúng 2 trên các đêm lưu trú");
  assert.equal(afterBookCheckout, beforeCheckoutDay, "Ngày trả phòng không bị trừ");

  // Kiểm tra hủy đơn không đủ quyền (401 chưa đăng nhập, 403 CUSTOMER)
  assert.equal(
    (await apiJson(apiBaseUrl, "POST", `/admin/bookings/${hotelBookingId}/cancel`)).status,
    401
  );
  assert.equal(
    (
      await apiJson(apiBaseUrl, "POST", `/admin/bookings/${hotelBookingId}/cancel`, {
        token: customerToken,
      })
    ).status,
    403
  );

  // ADMIN hủy đơn phòng nhiều đêm (200) + hủy lặp lần 2 (409)
  const cancelHotel1 = await apiJson(
    apiBaseUrl,
    "POST",
    `/admin/bookings/${hotelBookingId}/cancel`,
    { token: adminToken }
  );
  assert.equal(cancelHotel1.status, 200);
  assert.equal(cancelHotel1.body.data.status, "CANCELLED");

  const cancelHotel2 = await apiJson(
    apiBaseUrl,
    "POST",
    `/admin/bookings/${hotelBookingId}/cancel`,
    { token: adminToken }
  );
  assert.equal(cancelHotel2.status, 409);
  assert.equal(cancelHotel2.body.error.code, "BOOKING_ALREADY_CANCELLED");

  const afterCancelStay = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: hotelOpt.id, startDate: hStart, endDate: hEnd, quantity: 1 },
    })
  ).body.data.remainingQuantity;
  assert.equal(afterCancelStay, beforeStay, "Hủy đơn phải hoàn đúng 2 phòng, không hoàn lần 2");

  // Reload trang chi tiết đơn -> hiển thị trạng thái Đã hủy (CANCELLED)
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Đơn đặt phòng đã bị hủy").waitFor({ state: "visible" });
  await page.getByText("Trạng thái: Đã hủy (CANCELLED)").waitFor({ state: "visible" });
  shots.push(await captureShot(page, "e2e_72_08_hotel_cancelled_page.png"));

  // ================= Dropdown số chỗ tour sau recheck() + Hủy đơn tour =================
  const toursApi = await apiJson(apiBaseUrl, "GET", "/services?type=TOUR&limit=20");
  const atk = toursApi.body.data.find(
    (t) => t.code.toLowerCase().includes("atk") || t.name.includes("ATK")
  );
  assert.ok(atk, "Phải tìm thấy tour ATK trong danh mục test");
  const atkDetail = (await apiJson(apiBaseUrl, "GET", `/services/${atk.id}`)).body.data;
  const atkOpt = atkDetail.options[0];
  const tourSlot = await findAvailableTourDate(apiBaseUrl, atkOpt.id, {
    quantity: 6,
    minOffset: 3,
  });
  const tourDate = tourSlot.startDate;

  await page.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đặt tour" }).first().click();

  const scheduleSelect = page.locator("#tour-booking-section select").last();
  await scheduleSelect.selectOption(tourDate);
  await page.locator('#tour-booking-section input[type="number"]').fill("2");
  await page.getByTestId("tour-availability-badge").filter({ hasText: /^Còn \d+ chỗ$/ }).waitFor({ state: "visible" });

  const initialDropdownLabel = await scheduleSelect
    .locator(`option[value="${tourDate}"]`)
    .innerText();
  const initialMatch = initialDropdownLabel.match(/Còn (\d+) chỗ/);
  assert.ok(initialMatch, "Dropdown phải hiển thị số chỗ ban đầu");
  const initialSeats = Number(initialMatch[1]);

  // Một khách khác đặt 3 chỗ cùng ngày qua API trong lúc người dùng đang mở trang
  const otherBook = await apiJson(apiBaseUrl, "POST", "/bookings", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: {
      optionId: atkOpt.id,
      startDate: tourDate,
      quantity: 3,
      contact: { name: "Khách Đặt Chen", phone: "0917000222", email: "other@ictu.edu.vn" },
    },
  });
  assert.equal(otherBook.status, 201);

  // Bấm "Kiểm tra lại" (recheck) -> dropdown và khung tóm tắt cùng cập nhật về initialSeats - 3
  const expectedSeats = initialSeats - 3;
  await page
    .locator("#tour-booking-section")
    .getByRole("button", { name: "Kiểm tra lại" })
    .click();
  await page.waitForFunction(
    ({ d, expected }) => {
      const sel = document.querySelector("#tour-booking-section select");
      const opt = sel?.querySelector(`option[value="${d}"]`);
      const summary = document.querySelector('[data-testid="tour-availability-badge"]')?.textContent || "";
      return (
        Boolean(opt?.textContent?.includes(`Còn ${expected} chỗ`)) &&
        summary.includes(`Còn ${expected} chỗ`)
      );
    },
    { d: tourDate, expected: expectedSeats }
  );
  shots.push(await captureShot(page, "e2e_72_09_tour_dropdown_synced.png"));

  // Đặt tour 2 khách trên giao diện rồi hủy đơn tour bằng ADMIN
  await fillContactFields(page, {
    name: "Khách Test Hủy Tour",
    phone: "0917000333",
    email: "canceltour@ictu.edu.vn",
  });
  await page.getByRole("button", { name: "Xác nhận đặt tour" }).click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  await page.getByText("Đặt tour thành công").waitFor({ state: "visible" });
  const tourBookingId = page.url().split("/").pop();

  const cancelTour1 = await apiJson(
    apiBaseUrl,
    "POST",
    `/admin/bookings/${tourBookingId}/cancel`,
    { token: adminToken }
  );
  assert.equal(cancelTour1.status, 200);
  assert.equal(cancelTour1.body.data.status, "CANCELLED");

  const tourAvailAfterCancel = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: atkOpt.id, startDate: tourDate, quantity: 1 },
    })
  ).body.data.remainingQuantity;
  assert.equal(tourAvailAfterCancel, expectedSeats, "Hủy đơn tour phải hoàn lại đúng 2 chỗ");

  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Đơn đặt tour đã bị hủy").waitFor({ state: "visible" });
  await page.getByText("Trạng thái: Đã hủy (CANCELLED)").waitFor({ state: "visible" });
  shots.push(await captureShot(page, "e2e_72_10_tour_cancelled_page.png"));
}