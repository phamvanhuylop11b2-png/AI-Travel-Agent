import assert from "node:assert/strict";
import {
  apiJson,
  attachDiagnostics,
  captureShot,
  fillContactFields,
  findAvailableHotelRange,
} from "./e2eBooking72Helpers.mjs";

/**
 * Bước D (Mục 2): Kiểm thử trên trình duyệt sạch (chưa có X-Booking-Session trong sessionStorage):
 * - Server tạo đơn thành công -> cắt phản hồi trước khi client nhận response/phiên từ server
 * - Bấm F5 -> khôi phục đúng yêu cầu đang chờ & mã phiên đã lưu trước khi gửi
 * - Kiểm tra trạng thái đơn -> FOUND -> xem được đơn (200), không tạo đơn trùng, không trừ tồn lần 2
 * - Không cho tra cứu chỉ bằng số điện thoại (403)
 */
export async function runFirstTimeGuestSessionScenario({
  browser,
  webUrl,
  apiBaseUrl,
  shots,
}) {
  const freshContext = await browser.newContext({
    viewport: { width: 1366, height: 850 },
  });

  try {
    const page = await freshContext.newPage();
    const diag = attachDiagnostics(page);

    const hotelsApi = await apiJson(apiBaseUrl, "GET", "/services?type=HOTEL&limit=20");
    const mayPlaza = hotelsApi.body.data.find(
      (h) => h.code.toLowerCase().includes("mayplaza") || h.name.includes("May Plaza")
    );
    assert.ok(mayPlaza, "Phải có May Plaza Hotel trong danh mục test");
    const mpDetail = (await apiJson(apiBaseUrl, "GET", `/services/${mayPlaza.id}`)).body.data;
    const mpOpt = mpDetail.options[0];

    const slot = await findAvailableHotelRange(apiBaseUrl, mpOpt.id, {
      nights: 2,
      quantity: 1,
      minOffset: 3,
    });
    const availBefore = slot.remainingQuantity;

    await page.goto(`${webUrl}/services/${mayPlaza.id}`, { waitUntil: "networkidle" });

    // Xác nhận khách vãng lai mới hoàn toàn CHƯA có X-Booking-Session trong sessionStorage
    const sessionBeforeBooking = await page.evaluate(() =>
      window.sessionStorage.getItem("travel_ai_booking_session_id")
    );
    assert.equal(
      sessionBeforeBooking,
      null,
      "Khách vãng lai mới truy cập phải chưa có X-Booking-Session trước khi đặt"
    );

    const dateInputs = page.locator('#hotel-booking-section input[type="date"]');
    await dateInputs.nth(0).fill(slot.startDate);
    await dateInputs.nth(1).fill(slot.endDate);
    await fillContactFields(page, {
      name: "Khách Lần Đầu Mất Phản Hồi",
      phone: "0919555666",
      email: "firstguest@ictu.edu.vn",
    });
    await page.getByTestId("hotel-availability-badge").filter({ hasText: /^Còn \d+ phòng$/ }).waitFor({ state: "visible" });

    diag.setAllowNetworkErrors(true);
    let capturedKey = "";
    let capturedSession = "";
    let capturedBody = null;
    let committedBookingId = "";

    const firstLossHandler = async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.url().endsWith("/api/v1/bookings")) {
        capturedKey = req.headers()["idempotency-key"];
        capturedSession = req.headers()["x-booking-session"];
        capturedBody = req.postDataJSON();
        const serverRes = await apiJson(apiBaseUrl, "POST", "/bookings", {
          headers: {
            "Idempotency-Key": capturedKey,
            ...(capturedSession ? { "X-Booking-Session": capturedSession } : {}),
          },
          body: capturedBody,
        });
        assert.equal(serverRes.status, 201);
        committedBookingId = serverRes.body.data.id;
        // Cắt phản hồi trước khi trình duyệt nhận được body hay header từ server
        await route.abort("failed");
        return;
      }
      await route.continue();
    };
    await page.route("**/api/v1/bookings", firstLossHandler);

    await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
    await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
    await page.unroute("**/api/v1/bookings", firstLossHandler);
    diag.setAllowNetworkErrors(false);

    // Xác nhận không cho tra cứu chỉ bằng số điện thoại
    const phoneOnlyLookup = await apiJson(apiBaseUrl, "POST", "/bookings/lookup-by-key", {
      body: {
        requestKey: capturedKey,
        optionId: mpOpt.id,
        startDate: slot.startDate,
        endDate: slot.endDate,
        quantity: 1,
        contactPhone: "0919555666",
      },
    });
    assert.equal(phoneOnlyLookup.status, 403, "Không cho tra cứu chỉ bằng số điện thoại");

    // F5 tải lại trang -> khôi phục trạng thái chờ & bấm Kiểm tra trạng thái đơn thành công
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("booking-recovery-panel").waitFor({ state: "visible" });
    const panelText = await page.getByTestId("booking-recovery-panel").innerText();
    assert.ok(panelText.includes(capturedKey), "Sau F5 phải giữ đúng requestKey của phiên đầu");
    shots.push(await captureShot(page, "e2e_72_14_first_time_guest_f5_recovery.png"));

    await page.getByRole("button", { name: "Kiểm tra trạng thái đơn" }).click();
    await page.waitForURL(new RegExp(`/bookings/${committedBookingId}$`, "i"));
    await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });

    // Gửi lại cùng requestKey + session -> replay 200, tồn chỉ trừ đúng 1 lần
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
        body: {
          optionId: mpOpt.id,
          startDate: slot.startDate,
          endDate: slot.endDate,
          quantity: 1,
        },
      })
    ).body.data.remainingQuantity;
    assert.equal(availAfter, availBefore - 1, "Tồn phòng chỉ bị trừ đúng 1 lần");

    assert.deepEqual(diag.pageErrors, []);
    assert.deepEqual(diag.consoleErrors, []);
    assert.deepEqual(diag.server5xx, []);
  } finally {
    await freshContext.close();
  }
}

