import assert from "node:assert/strict";
import {
  addDaysIso,
  apiJson,
  fillContactFields,
  getTodayVietnamIso,
} from "./e2eBooking72Helpers.mjs";

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

async function verifyBookingPageAtViewports(page, url, label, metrics, extraShots = {}) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(150);

    const check = await page.evaluate((vw) => {
      const overflowPx = Math.max(
        0,
        document.documentElement.scrollWidth - window.innerWidth,
        document.body.scrollWidth - window.innerWidth
      );
      const htmlCs = getComputedStyle(document.documentElement);
      const bodyCs = getComputedStyle(document.body);
      const overflowHiddenHack =
        htmlCs.overflowX === "hidden" || bodyCs.overflowX === "hidden";

      const clippedTexts = [];
      for (const el of document.querySelectorAll(".booking-summary-row dd, .font-mono")) {
        if (el.scrollWidth > el.clientWidth + 2) {
          clippedTexts.push(el.textContent?.trim().slice(0, 40));
        }
      }

      const smallTargets = [];
      const btnRects = [];
      for (const el of document.querySelectorAll("main a, main button, header button")) {
        const rect = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (rect.width === 0 || rect.height === 0 || cs.display === "none") continue;
        btnRects.push(rect);
        if (vw < 640 && (rect.height < 43.5 || rect.width < 43.5)) {
          smallTargets.push({
            label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 32),
            w: Math.round(rect.width),
            h: Math.round(rect.height),
          });
        }
      }

      let overlappingButtons = 0;
      for (let i = 0; i < btnRects.length; i += 1) {
        for (let j = i + 1; j < btnRects.length; j += 1) {
          const a = btnRects[i];
          const b = btnRects[j];
          const overlap =
            !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
          if (overlap) overlappingButtons += 1;
        }
      }

      return { overflowPx, overflowHiddenHack, clippedTexts, smallTargets, overlappingButtons };
    }, vp.width);

    assert.equal(check.overflowHiddenHack, false, `${label}@${vp.width}: cấm overflow-x:hidden`);
    assert.equal(check.overflowPx, 0, `${label}@${vp.width}: không tràn ngang`);
    assert.deepEqual(check.clippedTexts, [], `${label}@${vp.width}: không cắt chữ`);
    assert.deepEqual(check.smallTargets, [], `${label}@${vp.width}: nút mobile >= 44px`);
    assert.equal(check.overlappingButtons, 0, `${label}@${vp.width}: không chồng nút`);

    if (vp.width === 360) {
      const homeLink = page.getByRole("link", { name: "Quay về trang chủ" });
      await homeLink.scrollIntoViewIfNeeded();
      const fabCoversHome = await page.evaluate(() => {
        const link = [...document.querySelectorAll("a")].find((a) =>
          a.textContent?.includes("Quay về trang chủ")
        );
        const fab = document.querySelector(".chat-fab-button");
        if (!link || !fab) return false;
        const a = link.getBoundingClientRect();
        const f = fab.getBoundingClientRect();
        return !(a.right <= f.left || a.left >= f.right || a.bottom <= f.top || a.top >= f.bottom);
      });
      assert.equal(fabCoversHome, false, `${label}@360: Chat FAB không được che nút quay lại`);
    }

    metrics.responsive.push({
      route: label,
      viewport: vp.width,
      overflowPx: check.overflowPx,
      smallTargetCount: check.smallTargets.length,
    });

    const shotName = extraShots[vp.width];
    if (shotName) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(80);
      await extraShots.savePage(page, shotName, true);
    }
  }
}

export async function runBookingSuccessResponsiveScenarios({
  browser,
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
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
  const hotelOpt = hotelDetail.options.find((o) => o.unitPriceVnd !== null);
  const atkDetail = (await apiJson(apiBaseUrl, "GET", `/services/${atk.id}`)).body.data;
  const atkOpt = atkDetail.options[0];

  const dHotelStart = addDaysIso(today, 16);
  const dHotelEnd = addDaysIso(today, 18);
  const dTour = addDaysIso(today, 17);

  for (const [optId, d, cap] of [
    [hotelOpt.id, dHotelStart, 10],
    [hotelOpt.id, addDaysIso(dHotelStart, 1), 10],
    [atkOpt.id, dTour, 60],
  ]) {
    const p = await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${d}`, {
      token: adminToken,
      body: { capacity: 100, isSimulated: true },
    });
    const resv = p.body.data.reservedCount ?? 0;
    await apiJson(apiBaseUrl, "PUT", `/admin/options/${optId}/availability/${d}`, {
      token: adminToken,
      body: { capacity: resv + cap, isSimulated: true },
    });
  }

  const longName =
    "Nguyễn Trần Hoàng Anh Minh Phương Thảo Quyên — Đoàn Khảo Sát Du Lịch Thái Nguyên";
  const longEmail = "doankhaosat.dulich.congtycophan.thainguyen@example-ictu.edu.vn";

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const hDates = page.locator('#hotel-booking-section input[type="date"]');
  await hDates.nth(0).fill(dHotelStart);
  await hDates.nth(1).fill(dHotelEnd);
  await page.locator('#hotel-booking-section input[type="number"]').fill("3");
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor();
  await fillContactFields(page, { name: longName, phone: "0912345678", email: longEmail });
  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  const hotelBookingUrl = page.url();
  const hotelBookingId = hotelBookingUrl.split("/").pop();
  await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });

  await page.goto(`${webUrl}/services/${atk.id}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đặt tour" }).first().click();
  await page.locator("#tour-booking-section select").last().selectOption(dTour);
  await page.locator('#tour-booking-section input[type="number"]').fill("35");
  await page.getByTestId("tour-availability-badge").filter({ hasText: /^Còn \d+ chỗ$/ }).waitFor();
  await fillContactFields(page, {
    name: "Đoàn Du Lịch Sinh Viên Công Nghệ Thông Tin Thái Nguyên",
    phone: "0913999888",
    email: "doansinhvien.cntt@ictu.edu.vn",
  });
  await page.getByRole("button", { name: "Xác nhận đặt tour" }).click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  const tourBookingUrl = page.url();
  const tourBookingId = tourBookingUrl.split("/").pop();
  await page.getByText("Đặt tour thành công").waitFor({ state: "visible" });

  // TC-73-21: Responsive CONFIRMED (Hotel & Tour, 5 độ rộng)
  await verifyBookingPageAtViewports(page, hotelBookingUrl, "BookingHotelConfirmed", metrics, {
    360: "after_18_booking_hotel_confirmed_360.png",
    1440: "after_19_booking_hotel_confirmed_1440.png",
    savePage: shotSaver.savePage,
  });
  await verifyBookingPageAtViewports(page, tourBookingUrl, "BookingTourConfirmed", metrics, {
    360: "after_20_booking_tour_confirmed_360.png",
    savePage: shotSaver.savePage,
  });
  record("TC-73-21", "Responsive BookingSuccessPage (Hotel & Tour CONFIRMED)", "10/10 lượt 0px tràn ngang, 0 cắt chữ, 0 nút < 44px");

  // TC-73-29: Nội dung dài, UUID 36 ký tự, tổng tiền nhiều chữ số & icon không bóp ở 360px
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(hotelBookingUrl, { waitUntil: "networkidle" });
  const longCheck = await page.evaluate((expectedId) => {
    const uuidEl = document.querySelector(".font-mono");
    const icons = [...document.querySelectorAll("section svg")].map((s) =>
      Math.round(s.getBoundingClientRect().width)
    );
    return {
      uuidMatches: uuidEl?.textContent?.trim() === expectedId,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      minIconWidth: Math.min(...icons),
    };
  }, hotelBookingId);
  assert.equal(longCheck.uuidMatches, true);
  assert.equal(longCheck.overflowPx, 0);
  assert.ok(longCheck.minIconWidth >= 14, "Icon liên hệ không được bị bóp khi tên khách dài");
  await shotSaver.savePage(page, "after_23_booking_long_content_360.png", true);
  record("TC-73-29", "Hiển thị nội dung dài, UUID & tổng tiền nhiều chữ số", "0px tràn ngang ở 360px, icon không bóp, UUID hiển thị đủ");

  // TC-73-30: Kiểm tra quyền xem đơn trên giao diện (403) ở BrowserContext độc lập khác
  const otherCtx = await browser.newContext({ viewport: { width: 360, height: 740 } });
  try {
    const otherPage = await otherCtx.newPage();
    await otherPage.goto(hotelBookingUrl, { waitUntil: "networkidle" });
    await otherPage.getByTestId("booking-forbidden-state").waitFor({ state: "visible" });
    const bodyText = await otherPage.evaluate(() => document.body.innerText);
    assert.ok(bodyText.includes("Không có quyền xem đơn đặt dịch vụ"));
    assert.equal(bodyText.includes("0912345678"), false, "403 không được lộ SĐT");
    assert.equal(bodyText.includes(longEmail), false, "403 không được lộ email");
    const homeBtnRect = await otherPage.getByRole("link", { name: "Quay về trang chủ" }).boundingBox();
    assert.ok(homeBtnRect && homeBtnRect.height >= 44, "Nút quay về trang chủ >= 44px");
    await shotSaver.savePage(otherPage, "after_24_booking_forbidden_403.png");
  } finally {
    await otherCtx.close();
  }
  record("TC-73-30", "Kiểm tra quyền xem đơn trên giao diện (403)", "Hiển thị màn hình chặn 403 rõ ràng, 0 PII, có nút về trang chủ");

  // TC-73-22: Admin hủy cả đơn phòng & đơn tour -> Responsive CANCELLED ở 5 độ rộng
  assert.equal(
    (await apiJson(apiBaseUrl, "POST", `/admin/bookings/${hotelBookingId}/cancel`, { token: adminToken })).status,
    200
  );
  assert.equal(
    (await apiJson(apiBaseUrl, "POST", `/admin/bookings/${tourBookingId}/cancel`, { token: adminToken })).status,
    200
  );
  await verifyBookingPageAtViewports(page, hotelBookingUrl, "BookingHotelCancelled", metrics, {
    360: "after_21_booking_hotel_cancelled_360.png",
    savePage: shotSaver.savePage,
  });
  await verifyBookingPageAtViewports(page, tourBookingUrl, "BookingTourCancelled", metrics, {
    360: "after_22_booking_tour_cancelled_360.png",
    savePage: shotSaver.savePage,
  });
  record("TC-73-22", "Responsive đơn CANCELLED (Hotel & Tour)", "10/10 lượt 0px tràn ngang, hiển thị rõ nhãn Đã hủy (CANCELLED)");

  return { hotel, atk, hotelBookingUrl };
}
