import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";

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

async function findAvailableHotelStart(apiBaseUrl, optionId, minOffset) {
  for (let offset = minOffset; offset <= 26; offset++) {
    const startDate = addDaysIso(offset);
    const endDate = addDaysIso(offset + 1);
    const res = await fetch(`${apiBaseUrl}/availability/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optionId, startDate, endDate, quantity: 1 }),
    });
    const json = await res.json();
    if (res.ok && json.data?.available) {
      return { startDate, endDate, nextOffset: offset + 1 };
    }
  }
  throw new Error("Không tìm thấy ngày còn phòng trong 30 ngày tới");
}

async function findAvailableTourStart(apiBaseUrl, optionId, minOffset) {
  for (let offset = minOffset; offset <= 26; offset++) {
    const startDate = addDaysIso(offset);
    const res = await fetch(`${apiBaseUrl}/availability/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optionId, startDate, quantity: 2 }),
    });
    const json = await res.json();
    if (res.ok && json.data?.available) {
      return { startDate, nextOffset: offset + 1 };
    }
  }
  throw new Error("Không tìm thấy ngày còn chỗ tour trong 30 ngày tới");
}

async function createBookingApi(apiBaseUrl, token, payload) {
  const res = await fetch(`${apiBaseUrl}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(payload),
  });
  assert.equal(res.status, 201, `Tạo đơn test thất bại: ${await res.clone().text()}`);
  return (await res.json()).data;
}

export async function runGuestAndAuthShots({ page, webUrl, hotel, afterDir, shot }) {
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  // Kiểm tra trạng thái Hover & Focus trên nút chính
  const heroCta = page.getByTestId("hero-open-ai-chat");
  await heroCta.hover();
  await heroCta.focus();
  await shot(page, "01_home_desktop.png", true);

  await page.goto(`${webUrl}/hotels`, { waitUntil: "networkidle" });
  const imgBroken = await page.evaluate(() =>
    Array.from(document.querySelectorAll("img")).some((img) => !img.complete || img.naturalWidth === 0)
  );
  assert.equal(imgBroken, false, "Không có ảnh nào bị lỗi tải trên /hotels");
  await shot(page, "13_hotel_cards_new_svg.png", false);

  await page.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const formSec = page.locator("#hotel-booking-section");
  await formSec.scrollIntoViewIfNeeded();
  const formText = await formSec.innerText();
  assert.equal(formText.includes("trực tiếp từ máy chủ"), false, "Form đặt phòng không chứa câu kỹ thuật máy chủ");
  await formSec.screenshot({ path: path.join(afterDir, "12_booking_form_polished.png") });

  // Kiểm tra Login & Register tại 1440x768 và 1440x900
  await page.setViewportSize({ width: 1440, height: 768 });
  await page.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  const loginFits768 = await page.evaluate(() => {
    const card = document.querySelector(".auth-card")?.getBoundingClientRect();
    return Boolean(card && card.bottom <= window.innerHeight + 60);
  });
  assert.equal(loginFits768, true, "Card đăng nhập cần gọn gàng trên 768px height");
  await shot(page, "10_login_768h.png", false);

  await page.goto(`${webUrl}/register`, { waitUntil: "networkidle" });
  const regPassPlaceholder = await page.locator("#register-password").getAttribute("placeholder");
  assert.equal(regPassPlaceholder, "Nhập mật khẩu", "Placeholder mật khẩu phải gọn là 'Nhập mật khẩu'");
  await page.getByText("Mật khẩu cần ít nhất 15 ký tự.").waitFor({ state: "visible" });
  await shot(page, "11_register_768h.png", false);

  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, "11b_register_900h.png", false);
}

export async function runCustomerBookingCountFlows({
  page,
  webUrl,
  apiBaseUrl,
  hotelOpt,
  tourOpt,
  longName,
  custEmail,
  custPass,
  custToken,
  adminToken,
  shot,
}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", custEmail);
  await page.fill("#login-password", custPass);
  await page.getByTestId("login-submit-button").click();
  await page.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  // 0 đơn (Empty state)
  await page.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  await page.getByText("Chưa có đơn đặt dịch vụ phù hợp").waitFor({ state: "visible" });
  await shot(page, "06a_my_bookings_0_empty.png", false);

  // 1 đơn phòng -> Booking Success + Copy + Tổng tiền dự kiến + Reference notice + nhãn Việt thuần
  let hotelOffset = 2;
  let tourOffset = 2;
  const firstSlot = await findAvailableHotelStart(apiBaseUrl, hotelOpt.id, hotelOffset);
  hotelOffset = firstSlot.nextOffset;
  const firstBooking = await createBookingApi(apiBaseUrl, custToken, {
    optionId: hotelOpt.id,
    startDate: firstSlot.startDate,
    endDate: firstSlot.endDate,
    quantity: 1,
    contact: { name: longName, phone: "0912345777", email: custEmail },
  });

  await page.goto(`${webUrl}/bookings/${firstBooking.id}`, { waitUntil: "networkidle" });
  const successText = await page.locator("main").innerText();
  assert.equal(successText.includes("(CONFIRMED)"), false, "Không còn nhãn (CONFIRMED)");
  assert.equal(successText.includes("MANUAL"), false, "Không còn nhãn MANUAL");
  await page.getByText("Trạng thái: Đã xác nhận").waitFor({ state: "visible" });
  await page.getByText("Đặt trực tiếp").waitFor({ state: "visible" });
  await page.getByText("Tổng tiền dự kiến").waitFor({ state: "visible" });
  await page.getByTestId("reference-price-notice").waitFor({ state: "visible" });
  await page.getByTestId("copy-booking-code").click();
  await page.getByText("Đã sao chép", { exact: true }).waitFor({ state: "visible" });
  await shot(page, "08_booking_success_copied.png", true);

  // 1 đơn trên /my-bookings + kiểm tra bề rộng container 1040-1120px
  await page.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
  assert.equal(await page.getByTestId("my-booking-card").count(), 1);
  const myCardText = await page.getByTestId("my-booking-card").first().innerText();
  assert.equal(myCardText.includes("(HOTEL)"), false, "Không còn (HOTEL)");
  assert.equal(myCardText.includes("(CONFIRMED)"), false, "Không còn (CONFIRMED)");
  assert.equal(myCardText.includes("Nguồn:"), false, "Không còn Nguồn:");
  const listWidth = await page.getByTestId("my-bookings-list").evaluate((el) => Math.round(el.getBoundingClientRect().width));
  assert.ok(listWidth >= 1040 && listWidth <= 1120, `Bề rộng /my-bookings desktop phải 1040-1120px (thực tế: ${listWidth}px)`);
  await shot(page, "06b_my_bookings_1.png", false);

  // 5 đơn (1 trang đủ)
  const createdIds = [firstBooking.id];
  for (let i = 0; i < 4; i++) {
    const slot = await findAvailableHotelStart(apiBaseUrl, hotelOpt.id, hotelOffset);
    hotelOffset = slot.nextOffset;
    const b = await createBookingApi(apiBaseUrl, custToken, {
      optionId: hotelOpt.id,
      startDate: slot.startDate,
      endDate: slot.endDate,
      quantity: 1,
      contact: { name: longName, phone: "0912345777", email: custEmail },
    });
    createdIds.push(b.id);
  }
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Tổng cộng: 5 đơn").waitFor({ state: "visible" });
  assert.equal(await page.getByTestId("my-booking-card").count(), 5);

  // 10 đơn (2 trang) + Admin hủy đơn mới nhất để phân biệt rõ Đã hủy vs Đã xác nhận
  for (let i = 0; i < 5; i++) {
    const isTourIter = i % 2 === 0;
    if (isTourIter) {
      const tSlot = await findAvailableTourStart(apiBaseUrl, tourOpt.id, tourOffset);
      tourOffset = tSlot.nextOffset;
      const b = await createBookingApi(apiBaseUrl, custToken, {
        optionId: tourOpt.id,
        startDate: tSlot.startDate,
        quantity: 2,
        contact: { name: longName, phone: "0912345777", email: custEmail },
      });
      createdIds.push(b.id);
    } else {
      const hSlot = await findAvailableHotelStart(apiBaseUrl, hotelOpt.id, hotelOffset);
      hotelOffset = hSlot.nextOffset;
      const b = await createBookingApi(apiBaseUrl, custToken, {
        optionId: hotelOpt.id,
        startDate: hSlot.startDate,
        endDate: hSlot.endDate,
        quantity: 1,
        contact: { name: longName, phone: "0912345777", email: custEmail },
      });
      createdIds.push(b.id);
    }
  }

  const cancelTargetId = createdIds[createdIds.length - 1];
  const cancelRes = await fetch(`${apiBaseUrl}/admin/bookings/${cancelTargetId}/cancel`, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(cancelRes.status, 200);

  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Tổng cộng: 10 đơn").waitFor({ state: "visible" });
  await page.getByText("Trang 1 / 2").waitFor({ state: "visible" });
  await page.getByTestId("copy-booking-code").first().click();
  await page.getByText("Đã sao chép").first().waitFor({ state: "visible" });
  await shot(page, "07_my_bookings_10_and_cancelled.png", true);

  await page.goto(`${webUrl}/bookings/${cancelTargetId}`, { waitUntil: "networkidle" });
  await page.getByText("Trạng thái: Đã hủy").waitFor({ state: "visible" });
  await shot(page, "09_booking_cancelled.png", true);

  return { firstBookingId: firstBooking.id, cancelTargetId };
}

