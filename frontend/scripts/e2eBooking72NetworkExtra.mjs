import assert from "node:assert/strict";
import {
  apiJson,
  captureShot,
  fillContactFields,
  findAvailableHotelRange,
} from "./e2eBooking72Helpers.mjs";

export async function runExtraNetworkAndAuthScenarios({
  browser,
  page,
  webUrl,
  apiBaseUrl,
  adminToken,
  diagnostics,
  shots,
}) {
  const hotelsApi = await apiJson(apiBaseUrl, "GET", "/services?type=HOTEL&limit=20");
  const kimThai = hotelsApi.body.data.find(
    (h) => h.code.toLowerCase().includes("kimthai") || h.name.includes("Kim Thái")
  );
  assert.ok(kimThai, "Phải có Khách sạn Kim Thái trong danh mục test");
  const ktDetail = (await apiJson(apiBaseUrl, "GET", `/services/${kimThai.id}`)).body.data;
  const ktOpt = ktDetail.options[0];
  const originalPrice = ktOpt.unitPriceVnd;

  // ================= 1. Mất mạng TRƯỚC khi server nhận yêu cầu + NOT_FOUND_YET đang xử lý =================
  const preRange = await findAvailableHotelRange(apiBaseUrl, ktOpt.id, {
    nights: 2,
    quantity: 1,
    minOffset: 2,
  });

  await page.goto(`${webUrl}/services/${kimThai.id}`, { waitUntil: "networkidle" });
  const dateInputs = page.locator('#hotel-booking-section input[type="date"]');
  await dateInputs.nth(0).fill(preRange.startDate);
  await dateInputs.nth(1).fill(preRange.endDate);
  await fillContactFields(page, {
    name: "Khách Mất Mạng Trước Server",
    phone: "0918000111",
    email: "before@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

  diagnostics.setAllowNetworkErrors(true);
  let blockOnce = true;
  let capturedKeyBefore = "";
  let capturedSessionBefore = "";
  let capturedBodyBefore = null;
  const blockBeforeServer = async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().endsWith("/api/v1/bookings") && blockOnce) {
      blockOnce = false;
      capturedKeyBefore = req.headers()["idempotency-key"];
      capturedSessionBefore = req.headers()["x-booking-session"];
      capturedBodyBefore = req.postDataJSON();
      await route.abort("internetdisconnected");
      return;
    }
    await route.continue();
  };
  await page.route("**/api/v1/bookings", blockBeforeServer);

  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  await page.unroute("**/api/v1/bookings", blockBeforeServer);
  diagnostics.setAllowNetworkErrors(false);

  // Kiểm tra trạng thái khi server chưa nhận/đang xử lý -> NOT_FOUND_YET, không tạo đơn mới
  await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
  await page.getByTestId("booking-lookup-message").waitFor({ state: "visible" });
  const msgBefore = await page.getByTestId("booking-lookup-message").innerText();
  assert.ok(
    msgBefore.includes("Chưa ghi nhận đơn trên hệ thống"),
    "Phải báo trung tính NOT_FOUND_YET khi chưa thấy đơn"
  );
  assert.equal(
    await page.getByRole("button", { name: "Xác nhận đặt phòng" }).isDisabled(),
    true,
    "Không tự cho bấm tạo đơn mới khi trạng thái cũ chưa rõ"
  );

  // Mô phỏng yêu cầu cũ lúc này mới chạy xong trên server -> kiểm tra lại nhận FOUND (không tạo trùng)
  const lateCommit = await apiJson(apiBaseUrl, "POST", "/bookings", {
    headers: {
      "Idempotency-Key": capturedKeyBefore,
      "X-Booking-Session": capturedSessionBefore,
    },
    body: capturedBodyBefore,
  });
  assert.equal(lateCommit.status, 201);
  const lateBookingId = lateCommit.body.data.id;

  await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
  await page.waitForURL(new RegExp(`/bookings/${lateBookingId}$`, "i"));
  await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });

  // ================= 2. Kiểm tra phiên khách vãng lai khác KHÔNG xem được GET /bookings/:id =================
  const otherContext = await browser.newContext({
    viewport: { width: 1366, height: 850 },
  });
  try {
    const otherPage = await otherContext.newPage();
    await otherPage.goto(`${webUrl}/bookings/${lateBookingId}`, {
      waitUntil: "networkidle",
    });
    await otherPage
      .getByText("Bạn không có quyền xem thông tin đơn đặt dịch vụ của người khác.")
      .waitFor({ state: "visible" });
    const otherText = await otherPage.evaluate(() => document.body.innerText);
    assert.equal(otherText.includes("0918000111"), false, "Không lộ SĐT khách khác");
    assert.equal(otherText.includes("before@ictu.edu.vn"), false, "Không lộ email khách khác");
    shots.push(await captureShot(otherPage, "e2e_72_13_cross_session_blocked.png"));
  } finally {
    await otherContext.close();
  }

  // ================= 3. F5 sau khi xác nhận giá mới nhưng mất phản hồi =================
  const f5Range = await findAvailableHotelRange(apiBaseUrl, ktOpt.id, {
    nights: 2,
    quantity: 1,
    minOffset: preRange.offset + 3,
  });

  await page.goto(`${webUrl}/services/${kimThai.id}`, { waitUntil: "networkidle" });
  await dateInputs.nth(0).fill(f5Range.startDate);
  await dateInputs.nth(1).fill(f5Range.endDate);
  await fillContactFields(page, {
    name: "Khách F5 Giá Mới",
    phone: "0918000222",
    email: "f5price@ictu.edu.vn",
  });
  await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

  const newPrice = originalPrice + 100000;
  await apiJson(apiBaseUrl, "PATCH", `/admin/options/${ktOpt.id}`, {
    token: adminToken,
    body: { unitPriceVnd: newPrice },
  });

  await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
  await page.getByText("Giá dịch vụ vừa thay đổi trước khi xác nhận").waitFor({ state: "visible" });

  diagnostics.setAllowNetworkErrors(true);
  let committedNewPriceId = "";
  let capturedNewPriceKey = "";
  const lostAfterNewPriceHandler = async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.url().endsWith("/api/v1/bookings")) {
      capturedNewPriceKey = req.headers()["idempotency-key"];
      const res = await apiJson(apiBaseUrl, "POST", "/bookings", {
        headers: {
          "Idempotency-Key": capturedNewPriceKey,
          "X-Booking-Session": req.headers()["x-booking-session"],
        },
        body: req.postDataJSON(),
      });
      assert.equal(res.status, 201);
      committedNewPriceId = res.body.data.id;
      await route.abort("failed");
      return;
    }
    await route.continue();
  };
  await page.route("**/api/v1/bookings", lostAfterNewPriceHandler);

  await page.getByRole("button", { name: "Xác nhận với giá mới" }).click();
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  await page.unroute("**/api/v1/bookings", lostAfterNewPriceHandler);
  diagnostics.setAllowNetworkErrors(false);

  // F5 ngay sau khi mất phản hồi xác nhận giá mới -> khôi phục đúng giá mới & requestKey
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
  const panelText = await page.getByTestId("booking-recovery-panel").innerText();
  assert.ok(panelText.includes(capturedNewPriceKey), "Sau F5 vẫn giữ đúng requestKey giá mới");
  const expectedFormatted = new Intl.NumberFormat("vi-VN").format(newPrice * 2);
  assert.ok(panelText.includes(expectedFormatted), "Sau F5 phải giữ tổng tiền mới, không về giá cũ");
  shots.push(await captureShot(page, "e2e_72_11_f5_after_new_price_loss.png"));

  await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
  await page.waitForURL(new RegExp(`/bookings/${committedNewPriceId}$`, "i"));
  await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });

  await apiJson(apiBaseUrl, "PATCH", `/admin/options/${ktOpt.id}`, {
    token: adminToken,
    body: { unitPriceVnd: originalPrice },
  });

  // ================= 4. RequestKey hết hạn 24 giờ trên UI =================
  await page.goto(`${webUrl}/services/${kimThai.id}`, { waitUntil: "networkidle" });
  await page.evaluate(
    ({ sid, optId, start, end, total }) => {
      const expiredRecord = {
        serviceId: sid,
        serviceType: "HOTEL",
        requestKey: crypto.randomUUID(),
        optionId: optId,
        startDate: start,
        endDate: end,
        quantity: 1,
        expectedTotalVnd: total,
        submittedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
        status: "PENDING_NETWORK",
      };
      window.sessionStorage.setItem(
        `travel_ai_pending_booking_v1:${sid}`,
        JSON.stringify(expiredRecord)
      );
    },
    {
      sid: kimThai.id,
      optId: ktOpt.id,
      start: preRange.startDate,
      end: preRange.endDate,
      total: originalPrice * 2,
    }
  );
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("Khóa giao dịch chờ đã quá hạn 24 giờ").waitFor({ state: "visible" });
  assert.equal(
    await page.getByRole("button", { name: "Tạo yêu cầu đặt mới" }).isVisible(),
    true
  );
  await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
  await page.getByTestId("booking-lookup-message").waitFor({ state: "visible" });
  shots.push(await captureShot(page, "e2e_72_12_expired_24h_key.png"));
  await page.getByRole("button", { name: "Tạo yêu cầu đặt mới" }).click();
  assert.equal(await page.getByTestId("booking-recovery-panel").count(), 0);
}

