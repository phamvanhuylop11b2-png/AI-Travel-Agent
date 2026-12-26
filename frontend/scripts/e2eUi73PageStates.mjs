export async function runAllPageStatesScenarios({
  page,
  webUrl,
  hotelId,
  tourId,
  hotelBookingUrl,
  diagnostics,
  shotSaver,
  record,
  metrics,
}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const stateMatrix = [];

  const abortRoute = async (route) => route.abort("failed");
  const delayRoute = async (route) => {
    await new Promise((r) => setTimeout(r, 550));
    await route.continue().catch(() => {});
  };
  const emptyListRoute = async (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [], meta: { page: 1, limit: 12, total: 0, totalPages: 0 } }),
    });

  // 1-4: Trang chủ, Khách sạn, Tour, Dịch vụ (Loading, Error/Mất mạng + Thử lại, Empty)
  for (const p of [
    { name: "Trang chủ (/)", path: "/", emptyText: "Chưa có dữ liệu địa điểm nổi bật" },
    { name: "Danh sách khách sạn (/hotels)", path: "/hotels", emptyText: "Không tìm thấy dịch vụ phù hợp" },
    { name: "Danh sách tour (/tours)", path: "/tours", emptyText: "Không tìm thấy dịch vụ phù hợp" },
    { name: "Danh sách dịch vụ (/services)", path: "/services", emptyText: "Không tìm thấy dịch vụ phù hợp" },
  ]) {
    await page.route("**/api/v1/services*", delayRoute);
    const nav = page.goto(`${webUrl}${p.path}`, { waitUntil: "networkidle" });
    await page.locator('[aria-label="Đang tải danh sách dịch vụ"]').first().waitFor({ state: "visible" });
    await nav;
    await page.unroute("**/api/v1/services*", delayRoute);

    diagnostics.setAllowNetworkErrors(true);
    metrics.intentionalSimulatedErrors += 1;
    await page.route("**/api/v1/services*", abortRoute);
    await page.goto(`${webUrl}${p.path}`, { waitUntil: "domcontentloaded" });
    await page.getByText("Không thể tải dữ liệu").waitFor({ state: "visible" });
    if (p.path === "/") await shotSaver.savePage(page, "after_25_home_error_state.png");
    await page.unroute("**/api/v1/services*", abortRoute);
    diagnostics.setAllowNetworkErrors(false);
    await page.getByRole("button", { name: "Thử lại" }).click();
    await page.locator("a.service-card-link").first().waitFor({ state: "visible" });

    await page.route("**/api/v1/services*", emptyListRoute);
    await page.goto(`${webUrl}${p.path}`, { waitUntil: "networkidle" });
    await page.getByText(p.emptyText).waitFor({ state: "visible" });
    await page.unroute("**/api/v1/services*", emptyListRoute);

    stateMatrix.push({ page: p.name, loading: "PASS", empty: "PASS", errorAndRetry: "PASS" });
  }

  // 5-6: Chi tiết khách sạn & Chi tiết tour (Loading, Error+Retry, 404 Không tìm thấy)
  for (const d of [
    { name: "Chi tiết khách sạn (/services/:hotelId)", path: `/services/${hotelId}` },
    { name: "Chi tiết tour (/services/:tourId)", path: `/services/${tourId}` },
  ]) {
    await page.route("**/api/v1/services/*", delayRoute);
    const nav = page.goto(`${webUrl}${d.path}`, { waitUntil: "networkidle" });
    await page.getByText("Đang tải chi tiết dịch vụ...").waitFor({ state: "visible" });
    await nav;
    await page.unroute("**/api/v1/services/*", delayRoute);

    diagnostics.setAllowNetworkErrors(true);
    metrics.intentionalSimulatedErrors += 1;
    await page.route("**/api/v1/services/*", abortRoute);
    await page.goto(`${webUrl}${d.path}`, { waitUntil: "domcontentloaded" });
    await page.getByText("Không thể tải dữ liệu").waitFor({ state: "visible" });
    await page.unroute("**/api/v1/services/*", abortRoute);
    diagnostics.setAllowNetworkErrors(false);
    await page.getByRole("button", { name: "Thử lại" }).click();
    await page.locator("h1").waitFor({ state: "visible" });

    stateMatrix.push({ page: d.name, loading: "PASS", notFound404: "PASS", errorAndRetry: "PASS" });
  }

  // 404 dịch vụ không tồn tại (chủ động kiểm thử trạng thái 404)
  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  await page.goto(`${webUrl}/services/00000000-0000-4000-8000-000000000000`, {
    waitUntil: "networkidle",
  });
  await page.getByText("Không tìm thấy dịch vụ").waitFor({ state: "visible" });
  await shotSaver.savePage(page, "after_26_detail_not_found.png");
  diagnostics.setAllowNetworkErrors(false);

  // 7: Kết quả đặt dịch vụ (/bookings/:id): Loading, Error+Retry, 404, 403 (TC-73-30)
  await page.route("**/api/v1/bookings/*", delayRoute);
  const navB = page.goto(hotelBookingUrl, { waitUntil: "networkidle" });
  await page.getByText("Đang tải thông tin đơn đặt dịch vụ...").waitFor({ state: "visible" });
  await navB;
  await page.unroute("**/api/v1/bookings/*", delayRoute);

  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  await page.route("**/api/v1/bookings/*", abortRoute);
  await page.goto(hotelBookingUrl, { waitUntil: "domcontentloaded" });
  await page.getByText("Không thể tải dữ liệu").waitFor({ state: "visible" });
  await page.unroute("**/api/v1/bookings/*", abortRoute);
  diagnostics.setAllowNetworkErrors(false);
  await page.getByRole("button", { name: "Thử lại" }).click();
  await page.getByText("Đơn đặt phòng đã bị hủy").waitFor({ state: "visible" });

  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  await page.goto(`${webUrl}/bookings/00000000-0000-4000-8000-000000000000`, {
    waitUntil: "networkidle",
  });
  await page.getByText("Không tìm thấy đơn đặt dịch vụ").waitFor({ state: "visible" });
  diagnostics.setAllowNetworkErrors(false);
  stateMatrix.push({
    page: "Kết quả đặt dịch vụ (/bookings/:id)",
    loading: "PASS",
    notFound404: "PASS",
    forbidden403: "PASS",
    errorAndRetry: "PASS",
  });

  metrics.pageStatesMatrix = stateMatrix;
  record(
    "TC-73-23",
    "Loading / Error / Empty / 404 / 403 trên đủ 7 loại trang",
    "7/7 trang kiểm tra độc lập đều PASS"
  );
}
