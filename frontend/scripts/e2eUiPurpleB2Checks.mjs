import assert from "node:assert/strict";
import { verifyClipboardScenarios } from "./e2eUiPurpleB2Clipboard.mjs";

const FOOTER_VIEWPORTS = [
  { width: 1279, height: 800 },
  { width: 1280, height: 800 },
  { width: 1281, height: 800 },
  { width: 1366, height: 768 },
  { width: 1400, height: 900 },
  { width: 1439, height: 900 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
];

/**
 * Kiểm tra va chạm ChatWidget bằng cả getBoundingClientRect và elementFromPoint
 * tại 5 mức cuộn (0%, 25%, 50%, 75%, 100%) để đảm bảo nút bấm thực sự click được.
 */
export async function checkNoFabOcclusion(page, targetSelector) {
  return page.evaluate(async (sel) => {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const positions = Array.from(
      new Set([0, Math.round(maxScroll * 0.25), Math.round(maxScroll * 0.5), Math.round(maxScroll * 0.75), maxScroll])
    );
    const collisions = [];

    for (const sy of positions) {
      window.scrollTo(0, sy);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const fab = document.querySelector(".chat-fab-button");
      if (!fab) continue;
      const fr = fab.getBoundingClientRect();
      if (fr.width === 0 || fr.height === 0) continue;

      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
        const rectHit =
          r.left < fr.right - 2 &&
          r.right > fr.left + 2 &&
          r.top < fr.bottom - 2 &&
          r.bottom > fr.top + 2;
        if (!rectHit) continue;
        const cx = Math.min(window.innerWidth - 1, Math.max(0, r.left + r.width / 2));
        const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const topEl = document.elementFromPoint(cx, cy);
        const blockedByChat = Boolean(topEl && topEl.closest(".chat-fab-wrap"));
        collisions.push({
          scrollY: sy,
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 36),
          blockedByChat,
        });
      }
    }
    window.scrollTo(0, 0);
    return collisions;
  }, targetSelector);
}

/** Kiểm tra P2 Footer (1279..1920), My Bookings mobile/tablet, Zoom 200%, Keyboard Escape & Focus, P3 Admin Drawer. */
export async function verifyB2RegressionSuite({
  browser,
  webUrl,
  hotelId,
  bookingId,
  custEmail,
  custPass,
  adminEmail,
  adminPassword,
  shot,
}) {
  const summary = { footerChecks: 0, zoom200Checks: 0, myBookingsCollisions: 0, keyboard: {}, p3AdminDrawer: {} };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await page.fill("#login-email", custEmail);
  await page.fill("#login-password", custPass);
  await page.getByTestId("login-submit-button").click();
  await page.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  // 1. P1 Clipboard đầy đủ tình huống
  summary.clipboard = await verifyClipboardScenarios({ page, webUrl, bookingId, shot });

  // 2. P2 Footer trên đủ 9 kích thước desktop/laptop (1279..1920px)
  for (const vp of FOOTER_VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
    const hits = await checkNoFabOcclusion(page, "footer a");
    assert.deepEqual(hits, [], `Footer bị FAB che tại ${vp.width}x${vp.height}: ${JSON.stringify(hits)}`);
    summary.footerChecks += 1;
    if (vp.width === 1280 && shot) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(120);
      await shot(page, "18_footer_1280_fixed.png", false);
    }
    if (vp.width === 1366 && shot) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(120);
      await shot(page, "19_laptop_1366_fixed.png", false);
    }
  }

  // 3. P2 My Bookings trên 360, 767, 768, 1023, 1024px + kiểm tra click thật nút Sao chép & Xem chi tiết
  for (const vp of [
    { width: 360, height: 800 },
    { width: 767, height: 900 },
    { width: 768, height: 1024 },
    { width: 1023, height: 800 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto(`${webUrl}/my-bookings`, { waitUntil: "networkidle" });
    const hits = await checkNoFabOcclusion(
      page,
      'main button[data-testid="copy-booking-code"], main a[href*="/bookings/"], footer a'
    );
    summary.myBookingsCollisions += hits.length;
    assert.deepEqual(hits, [], `/my-bookings @${vp.width}px bị FAB che: ${JSON.stringify(hits)}`);
    if (vp.width === 360 && shot) {
      await shot(page, "20_my_bookings_mobile_fixed.png", false);
      // Thử click thật nút Sao chép & Xem chi tiết trên 360px
      await page.getByTestId("copy-booking-code").first().click();
      await page.getByRole("link", { name: "Xem chi tiết" }).first().click();
      await page.waitForURL("**/bookings/*", { timeout: 10000 });
    }
  }

  // 4. P2 Keyboard Escape & khôi phục focus cho ChatWidget, UserMenu, MobileNavDrawer
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const fab = page.locator(".chat-fab-button");
  assert.equal(await fab.getAttribute("aria-controls"), "ai-chat-dialog");
  await fab.focus();
  await page.keyboard.press("Enter");
  await page.locator("#ai-chat-dialog").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  await page.locator("#ai-chat-dialog").waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() => document.activeElement?.classList.contains("chat-fab-button")),
    true,
    "Focus phải trả về nút Chat FAB sau khi nhấn Escape"
  );

  const userTrigger = page.getByTestId("user-menu-trigger");
  await userTrigger.focus();
  await page.keyboard.press("Space");
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  await page.getByTestId("user-menu-dropdown").waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "user-menu-trigger"),
    true,
    "Focus phải trả về UserMenu trigger sau Escape"
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const menuBtn = page.getByRole("button", { name: "Mở menu điều hướng", exact: true });
  assert.equal(await menuBtn.getAttribute("aria-controls"), "mobile-navigation-drawer");
  await menuBtn.focus();
  await page.keyboard.press("Enter");
  await page.locator("#mobile-navigation-drawer").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  await page.locator("#mobile-navigation-drawer").waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Mở menu điều hướng"),
    true,
    "Focus phải trả về nút Hamburger sau Escape"
  );
  summary.keyboard = { chatEscapeAndFocus: "PASS", userMenuEscapeAndFocus: "PASS", mobileDrawerEscapeAndFocus: "PASS" };

  // 5. P2 Zoom 200% (720x450 CSS px & 640x360 CSS px): 0 tràn ngang, 0 FAB che nút, vẫn mở được Trợ lý AI
  for (const zvp of [{ width: 720, height: 450 }, { width: 640, height: 360 }]) {
    const zCtx = await browser.newContext({ viewport: zvp, deviceScaleFactor: 2 });
    const zPage = await zCtx.newPage();
    await zPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
    await zPage.fill("#login-email", custEmail);
    await zPage.fill("#login-password", custPass);
    await zPage.getByTestId("login-submit-button").click();
    await zPage.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 10000 });

    for (const rPath of ["/", "/hotels", `/services/${hotelId}`, "/my-bookings", `/bookings/${bookingId}`]) {
      await zPage.goto(`${webUrl}${rPath}`, { waitUntil: "networkidle" });
      const overflow = await zPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Zoom 200% ${zvp.width}x${zvp.height} ${rPath} tràn ngang ${overflow}px`);
      const hits = await checkNoFabOcclusion(
        zPage,
        'main button[type="submit"], main button[data-testid="copy-booking-code"], main a[href*="/bookings/"], footer a'
      );
      assert.deepEqual(hits, [], `Zoom 200% ${zvp.width}x${zvp.height} ${rPath} bị FAB che: ${JSON.stringify(hits)}`);
      summary.zoom200Checks += 1;
    }
    await zPage.goto(`${webUrl}/`, { waitUntil: "networkidle" });
    if (zvp.width === 720 && shot) await shot(zPage, "21_zoom_200_fixed.png", false);
    await zPage.getByTestId("header-ai-chat-trigger").click();
    await zPage.locator("#ai-chat-dialog").waitFor({ state: "visible" });
    await zPage.keyboard.press("Escape");
    await zPage.locator("#ai-chat-dialog").waitFor({ state: "hidden" });
    await zCtx.close();
  }
  await ctx.close();

  // 6. P3 Admin MobileNavDrawer không lặp chữ "Quản trị" cạnh tên tài khoản, vẫn giữ liên kết Trang quản trị
  const aCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const aPage = await aCtx.newPage();
  await aPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await aPage.fill("#login-email", adminEmail);
  await aPage.fill("#login-password", adminPassword);
  await aPage.getByTestId("login-submit-button").click();
  await aPage.waitForURL("**/admin", { timeout: 10000 });
  await aPage.getByRole("button", { name: "Mở menu điều hướng", exact: true }).click();
  const drawerText = await aPage.locator("#mobile-navigation-drawer").innerText();
  assert.equal(drawerText.includes("Trang quản trị"), true, "ADMIN drawer phải có liên kết Trang quản trị");
  assert.equal(await aPage.locator("#mobile-navigation-drawer").getByText("Quản trị", { exact: true }).count(), 0);
  if (shot) await shot(aPage, "23_mobile_admin_menu.png", false);
  summary.p3AdminDrawer = { hasAdminPortalLink: true, duplicateAdminBadgeCount: 0 };
  await aCtx.close();

  return summary;
}
