import assert from "node:assert/strict";
import {
  apiJson,
  captureShot,
  fillContactFields,
  findAvailableHotelRange,
} from "./e2eBooking72Helpers.mjs";

export async function runCoreBrowserScenarios({
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
  diagnostics,
  shots,
}) {
  // ================= TC-04: Dữ liệu gốc + Desktop & Mobile =================
  const hotelsApi = await apiJson(apiBaseUrl, "GET", "/services?type=HOTEL&limit=20");
  const toursApi = await apiJson(apiBaseUrl, "GET", "/services?type=TOUR&limit=20");
  assert.equal(hotelsApi.body.data.length, 5, "TC-04: phải có đúng 5 khách sạn");
  assert.equal(toursApi.body.data.length, 2, "TC-04: phải có đúng 2 tour");
  assert.equal(
    hotelsApi.body.data.some((s) => s.code.includes("postman")),
    false,
    "TC-04: không xuất hiện khách sạn thử Postman"
  );

  await page.setViewportSize({ width: 1366, height: 850 });
  await page.goto(`${webUrl}/hotels`, { waitUntil: "networkidle" });
  const hotelCards = page.locator("a.service-card-link");
  await hotelCards.first().waitFor({ state: "visible" });
  assert.equal(await hotelCards.count(), 5, "TC-04 UI: hiển thị đúng 5 khách sạn");
  shots.push(await captureShot(page, "e2e_72_01_tc04_desktop_hotels.png"));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  assert.equal(hasHorizontalOverflow, false, "Mobile không bị tràn ngang");
  shots.push(await captureShot(page, "e2e_72_02_tc04_mobile_hotels.png"));
  await page.setViewportSize({ width: 1366, height: 850 });

  const congDoan = hotelsApi.body.data.find((h) => h.code === "dulichcongdoan");
  const congDoanDetail = (await apiJson(apiBaseUrl, "GET", `/services/${congDoan.id}`)).body.data;
  const targetOption = congDoanDetail.options[0];
  const originalPrice = targetOption.unitPriceVnd;

  // ================= TC-12: Thay đổi giá khi xác nhận trên trình duyệt =================
  const tc12Range = await findAvailableHotelRange(apiBaseUrl, targetOption.id, {
    nights: 2,
    quantity: 1,
    minOffset: 2,
  });
  await page.goto(`${webUrl}/services/${congDoan.id}`, { waitUntil: "networkidle" });

  const dateInputs = page.locator('#hotel-booking-section input[type="date"]');
  await dateInputs.nth(0).fill(tc12Range.startDate);
  await dateInputs.nth(1).fill(tc12Range.endDate);
  await page.locator('#hotel-booking-section input[type="number"]').fill("1");
  await fillContactFields(page, {
    name: "Khách TC12 Giá Đổi",
    phone: "0912345678",
    email: "tc12@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

  const bumpedPrice = originalPrice + 100000;
  assert.equal(
    (
      await apiJson(apiBaseUrl, "PATCH", `/admin/options/${targetOption.id}`, {
        token: adminToken,
        body: { unitPriceVnd: bumpedPrice },
      })
    ).status,
    200
  );

  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.getByText("Giá dịch vụ vừa thay đổi trước khi xác nhận").waitFor({ state: "visible" });
  shots.push(await captureShot(page, "e2e_72_03_tc12_price_changed.png"));

  await page.getByRole("button", { name: "Xác nhận với giá mới" }).click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });
  const tc12BookingId = page.url().split("/").pop();
  const tc12Booking = (
    await apiJson(apiBaseUrl, "GET", `/bookings/${tc12BookingId}`, {
      token: adminToken,
    })
  ).body.data;
  assert.equal(tc12Booking.totalAmountVnd, bumpedPrice * 2, "TC-12: đơn chốt đúng giá mới");
  shots.push(await captureShot(page, "e2e_72_04_tc12_confirmed_new_price.png"));

  // Khôi phục giá gốc trước ca tiếp theo
  await apiJson(apiBaseUrl, "PATCH", `/admin/options/${targetOption.id}`, {
    token: adminToken,
    body: { unitPriceVnd: originalPrice },
  });

  // ================= 7.2.d: Mất mạng ngay lúc xác nhận giá mới =================
  const dRange = await findAvailableHotelRange(apiBaseUrl, targetOption.id, {
    nights: 2,
    quantity: 1,
    minOffset: tc12Range.offset + 3,
  });
  await page.goto(`${webUrl}/services/${congDoan.id}`, { waitUntil: "networkidle" });
  await dateInputs.nth(0).fill(dRange.startDate);
  await dateInputs.nth(1).fill(dRange.endDate);
  await fillContactFields(page, {
    name: "Khách Mất Mạng Giá Mới",
    phone: "0912345689",
    email: "netprice@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

  const bumpedPrice2 = originalPrice + 50000;
  await apiJson(apiBaseUrl, "PATCH", `/admin/options/${targetOption.id}`, {
    token: adminToken,
    body: { unitPriceVnd: bumpedPrice2 },
  });

  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.getByText("Giá dịch vụ vừa thay đổi trước khi xác nhận").waitFor({ state: "visible" });

  // Chặn kết nối ở lượt bấm "Xác nhận với giá mới"
  diagnostics.setAllowNetworkErrors(true);
  let abortPriceConfirmOnce = true;
  const sentHeadersLog = [];
  const sentBodiesLog = [];
  const priceNetHandler = async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().endsWith("/api/v1/bookings")) {
      sentHeadersLog.push(req.headers()["idempotency-key"]);
      sentBodiesLog.push(req.postDataJSON());
      if (abortPriceConfirmOnce) {
        abortPriceConfirmOnce = false;
        await route.abort("internetdisconnected");
        return;
      }
    }
    await route.continue();
  };
  await page.route("**/api/v1/bookings", priceNetHandler);

  await page.getByRole("button", { name: "Xác nhận với giá mới" }).click();
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  assert.equal(
    await page.getByText("Giá dịch vụ vừa thay đổi trước khi xác nhận").isVisible(),
    true,
    "7.2.d: Không được xóa khung giá mới khi mất mạng"
  );
  shots.push(await captureShot(page, "e2e_72_05_price_change_network_drop.png"));

  // Khôi phục mạng -> bấm Thử lại -> gửi CÙNG requestKey và CÙNG expectedTotalVnd mới
  await page
    .getByTestId("booking-recovery-panel")
    .getByRole("button", { name: "Thử lại" })
    .click();
  await page.waitForURL(/\/bookings\/[0-9a-f-]+$/i);
  await page.unroute("**/api/v1/bookings", priceNetHandler);
  diagnostics.setAllowNetworkErrors(false);

  assert.equal(sentHeadersLog.length, 2);
  assert.equal(sentHeadersLog[0], sentHeadersLog[1], "Phải giữ nguyên Idempotency-Key");
  assert.equal(sentBodiesLog[0].expectedTotalVnd, bumpedPrice2 * 2);
  assert.equal(sentBodiesLog[1].expectedTotalVnd, bumpedPrice2 * 2, "Không quay về giá cũ");

  await apiJson(apiBaseUrl, "PATCH", `/admin/options/${targetOption.id}`, {
    token: adminToken,
    body: { unitPriceVnd: originalPrice },
  });

  // ================= TC-15 + F5 sau mất mạng + Kiểm tra trạng thái đơn =================
  const daHuong = hotelsApi.body.data.find((h) => h.code === "dahuong");
  const daHuongDetail = (await apiJson(apiBaseUrl, "GET", `/services/${daHuong.id}`)).body.data;
  const dhOpt = daHuongDetail.options[0];
  const tc15Range = await findAvailableHotelRange(apiBaseUrl, dhOpt.id, {
    nights: 2,
    quantity: 1,
    minOffset: 2,
  });
  const tc15Start = tc15Range.startDate;
  const tc15End = tc15Range.endDate;
  const availBefore = tc15Range.remainingQuantity;

  await page.goto(`${webUrl}/services/${daHuong.id}`, { waitUntil: "networkidle" });
  await dateInputs.nth(0).fill(tc15Start);
  await dateInputs.nth(1).fill(tc15End);
  await fillContactFields(page, {
    name: "Khách TC15 Mất Phản Hồi",
    phone: "0912345699",
    email: "tc15@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

  diagnostics.setAllowNetworkErrors(true);
  let postHits = 0;
  let capturedKey = "";
  let capturedSession = "";
  let capturedBody = null;
  let committedBookingId = "";

  const tc15Handler = async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().endsWith("/api/v1/bookings")) {
      postHits += 1;
      capturedKey = req.headers()["idempotency-key"];
      capturedSession = req.headers()["x-booking-session"];
      capturedBody = req.postDataJSON();
      // Chuyển tiếp thật lên server để server ghi đơn, rồi cắt phản hồi về trình duyệt
      const realRes = await apiJson(apiBaseUrl, "POST", "/bookings", {
        headers: {
          "Idempotency-Key": capturedKey,
          "X-Booking-Session": capturedSession,
        },
        body: capturedBody,
      });
      assert.equal(realRes.status, 201);
      committedBookingId = realRes.body.data.id;
      await route.abort("failed");
      return;
    }
    await route.continue();
  };
  await page.route("**/api/v1/bookings", tc15Handler);

  // Nhấn đúp liên tiếp 3 lần trong cùng khung hình -> khóa đồng bộ & nút disabled chỉ gửi đúng 1 request
  const submitBtn = page.getByRole("button", { name: "Xác nhận đặt phòng" });
  await submitBtn.evaluate((el) => {
    el.click();
    el.click();
    el.click();
  });
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  await page.unroute("**/api/v1/bookings", tc15Handler);
  diagnostics.setAllowNetworkErrors(false);

  assert.equal(postHits, 1, "TC-15: nhấn đúp chỉ được gửi đúng 1 yêu cầu");
  assert.equal(
    await page.getByText("Đặt phòng thành công").isVisible(),
    false,
    "Không được báo thành công khi chưa nhận phản hồi từ server"
  );

  // Kiểm tra sessionStorage KHÔNG chứa dữ liệu cá nhân (họ tên, SĐT, email, mật khẩu, token)
  const storedRaw = await page.evaluate((sid) => {
    return window.sessionStorage.getItem(`travel_ai_pending_booking_v1:${sid}`);
  }, daHuong.id);
  assert.ok(storedRaw && storedRaw.includes(capturedKey), "sessionStorage phải lưu requestKey");
  assert.equal(storedRaw.includes("0912345699"), false, "sessionStorage không được lưu SĐT");
  assert.equal(storedRaw.includes("tc15@ictu.edu.vn"), false, "sessionStorage không được lưu email");
  shots.push(await captureShot(page, "e2e_72_06_tc15_lost_response_recovery.png"));

  // F5 sau khi mất mạng -> khôi phục đúng khung chờ & requestKey
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  const recoveryText = await page.getByTestId("booking-recovery-panel").innerText();
  assert.ok(recoveryText.includes(capturedKey), "Sau F5 phải giữ nguyên requestKey");
  shots.push(await captureShot(page, "e2e_72_07_tc15_after_f5.png"));

  // Bấm "Kiểm tra trạng thái đơn" -> tìm thấy đơn & điều hướng tới trang kết quả
  await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
  await page.waitForURL(new RegExp(`/bookings/${committedBookingId}$`, "i"));
  await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });

  // Gửi lại cùng requestKey + session -> 200 Replay, tồn vẫn chỉ trừ đúng 1 lần
  const replay = await apiJson(apiBaseUrl, "POST", "/bookings", {
    headers: {
      "Idempotency-Key": capturedKey,
      "X-Booking-Session": capturedSession,
    },
    body: capturedBody,
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.data.id, committedBookingId);
  assert.equal(replay.body.meta.idempotentReplay, true);

  const availAfter = (
    await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId: dhOpt.id, startDate: tc15Start, endDate: tc15End, quantity: 1 },
    })
  ).body.data.remainingQuantity;
  assert.equal(availAfter, availBefore - 1, "TC-15: tồn chỗ chỉ bị trừ đúng 1 lần");
}
