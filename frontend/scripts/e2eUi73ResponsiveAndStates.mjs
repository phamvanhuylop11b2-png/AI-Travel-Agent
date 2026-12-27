import assert from "node:assert/strict";
import { apiJson } from "./e2eBooking72Helpers.mjs";

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

export async function runResponsiveAndStateScenarios({
  page,
  webUrl,
  apiBaseUrl,
  diagnostics,
  shotSaver,
  record,
  metrics,
}) {
  const services = (await apiJson(apiBaseUrl, "GET", "/services?limit=20")).body.data;
  const hotel = services.find((s) => s.code === "dulichcongdoan");
  const atk = services.find((s) => s.code.toLowerCase().includes("atk") || s.name.includes("ATK"));
  assert.ok(hotel && atk);

  // ===== TC-73-18: Kiểm tra 3 trạng thái Loading, Error, Empty =====
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1) Loading state (trễ 700ms để chụp rõ skeleton)
  const slowHandler = async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue().catch(() => {});
  };
  await page.route("**/api/v1/services*", slowHandler);
  const navLoading = page.goto(`${webUrl}/hotels`, { waitUntil: "networkidle" });
  await page.locator('[aria-label="Đang tải danh sách dịch vụ"]').waitFor({ state: "visible" });
  await shotSaver.savePage(page, "after_11_state_loading.png");
  await navLoading;
  await page.unroute("**/api/v1/services*", slowHandler);

  // 2) Error state (chủ động mô phỏng lỗi mạng -> hiển thị thông báo tiếng Việt + nút Thử lại)
  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  const failHandler = async (route) => {
    await route.abort("failed");
  };
  await page.route("**/api/v1/services*", failHandler);
  await page.goto(`${webUrl}/hotels`, { waitUntil: "domcontentloaded" });
  await page.getByText("Không thể tải dữ liệu").waitFor({ state: "visible" });
  const retryBtn = page.getByRole("button", { name: "Thử lại" });
  await retryBtn.waitFor({ state: "visible" });
  await shotSaver.savePage(page, "after_12_state_error.png");
  await page.unroute("**/api/v1/services*", failHandler);
  diagnostics.setAllowNetworkErrors(false);

  // Bấm Thử lại phải hồi phục dữ liệu thật
  await retryBtn.click();
  await page.locator("a.service-card-link").first().waitFor({ state: "visible" });

  // 3) Empty state
  await page.locator('form[role="search"] input').fill("khong_co_dich_vu_nao_73");
  await page.getByText("Không tìm thấy dịch vụ phù hợp").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Xóa toàn bộ bộ lọc" }).waitFor({ state: "visible" });
  await shotSaver.savePage(page, "after_13_state_empty.png");

  // 4) Lỗi API kiểm tra tồn phòng không bị nhầm thành Hết phòng
  diagnostics.setAllowNetworkErrors(true);
  metrics.intentionalSimulatedErrors += 1;
  await page.route("**/api/v1/availability/check", failHandler);
  await page.goto(`${webUrl}/services/${hotel.id}`, { waitUntil: "networkidle" });
  const errBox = page.locator("#hotel-booking-section .status-box-error").first();
  await errBox.waitFor({ state: "visible" });
  const errBoxText = await errBox.innerText();
  assert.equal(errBoxText.includes("Hết phòng"), false, "Lỗi API không được hiển thị là Hết phòng");
  await page.unroute("**/api/v1/availability/check", failHandler);
  diagnostics.setAllowNetworkErrors(false);
  record("TC-73-18", "3 trạng thái Loading, Error, Empty & không nhầm lỗi API", "Skeleton, Error+Thử lại, Empty đều đạt");

  // ===== TC-73-19 & TC-73-20: Responsive 5 độ rộng & vùng chạm mobile >= 44x44px =====
  const routes = [
    { name: "Home", path: "/" },
    { name: "Hotels", path: "/hotels" },
    { name: "Tours", path: "/tours" },
    { name: "Services", path: "/services" },
    { name: "HotelDetail", path: `/services/${hotel.id}` },
    { name: "TourDetail", path: `/services/${atk.id}` },
  ];

  const allViolations = [];
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    for (const r of routes) {
      await page.goto(`${webUrl}${r.path}`, { waitUntil: "networkidle" });
      if (r.name === "TourDetail") {
        await page.getByRole("button", { name: "Đặt tour" }).first().click();
        await page.waitForSelector("#tour-booking-section");
      }
      await page.waitForTimeout(180);

      const check = await page.evaluate((vw) => {
        const htmlCs = getComputedStyle(document.documentElement);
        const bodyCs = getComputedStyle(document.body);
        const overflowHiddenHack =
          htmlCs.overflowX === "hidden" || bodyCs.overflowX === "hidden";
        const overflowPx = Math.max(
          0,
          document.documentElement.scrollWidth - window.innerWidth,
          document.body.scrollWidth - window.innerWidth
        );

        const smallTargets = [];
        if (vw < 640) {
          const selectors = "button, a.nav-link-item, input:not([type='hidden']), select";
          for (const el of document.querySelectorAll(selectors)) {
            const rect = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (
              rect.width === 0 ||
              rect.height === 0 ||
              cs.display === "none" ||
              cs.visibility === "hidden" ||
              el.disabled
            ) {
              continue;
            }
            const isButton = el.tagName === "BUTTON" || el.tagName === "A";
            const minW = isButton ? 44 : 44;
            const minH = 44;
            if (rect.height < minH - 0.5 || rect.width < minW - 0.5) {
              smallTargets.push({
                tag: el.tagName.toLowerCase(),
                label: (el.getAttribute("aria-label") || el.textContent || el.tagName)
                  .trim()
                  .replace(/\s+/g, " ")
                  .slice(0, 40),
                w: Math.round(rect.width),
                h: Math.round(rect.height),
              });
            }
          }
        }

        return {
          viewport: vw,
          overflowPx,
          overflowHiddenHack,
          smallTargets,
        };
      }, vp.width);

      assert.equal(check.overflowHiddenHack, false, "Không dùng overflow-x:hidden để che lỗi");
      assert.equal(check.overflowPx, 0, `${r.name}@${vp.width}px không được tràn ngang`);
      if (check.smallTargets.length > 0) {
        allViolations.push({ route: r.name, viewport: vp.width, items: check.smallTargets });
      }
      metrics.responsive.push({
        route: r.name,
        viewport: vp.width,
        overflowPx: check.overflowPx,
        smallTargetCount: check.smallTargets.length,
      });

      // Chụp ảnh & kiểm tra menu mobile, ChatWidget mobile và nút đặt không bị che trên 360px
      if (vp.width === 360 && r.name === "Hotels") {
        await shotSaver.savePage(page, "after_16_mobile_360_hotels.png");
      }
      if (vp.width === 768 && r.name === "Hotels") {
        await shotSaver.savePage(page, "after_17_tablet_768_hotels.png");
      }
      if (vp.width === 360 && r.name === "Home") {
        const menuBtn = page.locator('button[aria-label="Mở menu điều hướng"]');
        const mbRect = await menuBtn.boundingBox();
        assert.ok(mbRect && mbRect.width >= 44 && mbRect.height >= 44, "Nút menu >= 44x44");
        await menuBtn.click();
        await page.locator(".mobile-nav-drawer").waitFor({ state: "visible" });
        await shotSaver.savePage(page, "after_14_mobile_360_menu.png");
        await page.locator('button[aria-label="Đóng menu điều hướng"]').click();
        assert.equal(await page.locator(".mobile-nav-drawer").count(), 0);
      }
      if (vp.width === 360 && r.name === "HotelDetail") {
        // Kiểm tra cuộn xuống cuối: nút Xác nhận đặt phòng không bị Chat FAB che
        const submitBtn = page.getByRole("button", { name: "Xác nhận đặt phòng" });
        await submitBtn.scrollIntoViewIfNeeded();
        const overlapFab = await page.evaluate(() => {
          const btn = [...document.querySelectorAll("button")].find((b) =>
            b.textContent?.includes("Xác nhận đặt phòng")
          );
          const fab = document.querySelector(".chat-fab-button");
          if (!btn || !fab) return false;
          const b = btn.getBoundingClientRect();
          const f = fab.getBoundingClientRect();
          return !(b.right <= f.left || b.left >= f.right || b.bottom <= f.top || b.top >= f.bottom);
        });
        assert.equal(overlapFab, false, "ChatWidget FAB không được che nút Xác nhận đặt phòng");

        // Mở ChatWidget kiểm tra vừa khung 360px & nút đóng >= 44x44px
        await page.locator("button.chat-fab-button").click();
        await page.locator(".chat-shell-dialog").waitFor({ state: "visible" });
        const chatCheck = await page.evaluate(() => {
          const dlg = document.querySelector(".chat-shell-dialog").getBoundingClientRect();
          const closeBtn = document
            .querySelector('button[aria-label="Đóng khung chat"]')
            .getBoundingClientRect();
          return {
            fits:
              dlg.left >= 0 &&
              dlg.right <= window.innerWidth &&
              dlg.top >= 0 &&
              dlg.bottom <= window.innerHeight,
            closeW: Math.round(closeBtn.width),
            closeH: Math.round(closeBtn.height),
          };
        });
        assert.equal(chatCheck.fits, true, "ChatWidget phải hiển thị trọn trong 360px");
        assert.ok(chatCheck.closeW >= 44 && chatCheck.closeH >= 44, "Nút đóng chat >= 44x44");
        metrics.mobileTargets.push({ control: "ChatClose@360", w: chatCheck.closeW, h: chatCheck.closeH });
        await shotSaver.savePage(page, "after_15_mobile_360_chat.png");
        await page.locator('button[aria-label="Đóng khung chat"]').click();
      }
    }
  }

  assert.deepEqual(allViolations, [], `Không được có nút chạm mobile < 44x44px: ${JSON.stringify(allViolations)}`);
  record("TC-73-19", "Responsive 5 độ rộng (360/390/768/1024/1440px)", "30/30 lượt 0px tràn ngang, không overflow-x:hidden, menu & chat đạt");
  record("TC-73-20", "Vùng chạm mobile tối thiểu 44x44px", "0 vi phạm trên 360px & 390px cho toàn bộ nút, menu, X, chat");
}
