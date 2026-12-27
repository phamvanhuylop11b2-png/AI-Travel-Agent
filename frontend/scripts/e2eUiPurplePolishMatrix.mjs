import assert from "node:assert/strict";

const SIX_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

export async function measureScrollAndCollision(page, label, viewport) {
  const metrics = await page.evaluate(async () => {
    const htmlOverflowX = getComputedStyle(document.documentElement).overflowX;
    const bodyOverflowX = getComputedStyle(document.body).overflowX;
    const overflowPx = Math.max(
      0,
      document.documentElement.scrollWidth - window.innerWidth,
      document.body.scrollWidth - window.innerWidth
    );

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const positions = [0, Math.round(maxScroll / 2), maxScroll];
    const collisions = [];

    for (const scrollY of positions) {
      window.scrollTo(0, scrollY);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const fab = document.querySelector(".chat-fab-button");
      if (!fab) continue;
      const fRect = fab.getBoundingClientRect();
      if (fRect.width === 0 || fRect.height === 0) continue;

      const targets = Array.from(
        document.querySelectorAll(
          'main button[type="submit"], main a.hero-cta-button, footer a, main input[type="search"], main input[type="text"], main input[type="email"]'
        )
      );
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // Chỉ kiểm tra phần tử đang nằm trong vùng nhìn thấy thực tế
        if (r.bottom <= 0 || r.top >= window.innerHeight) continue;
        const intersects =
          r.left < fRect.right - 2 &&
          r.right > fRect.left + 2 &&
          r.top < fRect.bottom - 2 &&
          r.bottom > fRect.top + 2;
        if (intersects) {
          collisions.push({
            scrollY,
            tag: el.tagName.toLowerCase(),
            text: (el.textContent || el.getAttribute("placeholder") || "").trim().slice(0, 40),
          });
        }
      }
    }
    window.scrollTo(0, 0);

    // Kiểm tra các cụm không được ngắt dòng nếu đang ở Trang chủ / Footer
    const nowrapViolations = [];
    for (const span of document.querySelectorAll(".hero-ai-heading .whitespace-nowrap, footer .whitespace-nowrap")) {
      const rects = span.getClientRects();
      if (rects.length > 1) {
        nowrapViolations.push(span.textContent?.trim() || "nowrap");
      }
    }

    return { htmlOverflowX, bodyOverflowX, overflowPx, collisions, nowrapViolations };
  });

  assert.notEqual(metrics.htmlOverflowX, "hidden", `${label}@${viewport.width}: không dùng overflow-x:hidden trên html`);
  assert.notEqual(metrics.bodyOverflowX, "hidden", `${label}@${viewport.width}: không dùng overflow-x:hidden trên body`);
  assert.ok(metrics.overflowPx <= 1, `${label}@${viewport.width}: tràn ngang ${metrics.overflowPx}px`);
  assert.deepEqual(
    metrics.collisions,
    [],
    `${label}@${viewport.width}: ChatWidget che phần tử ${JSON.stringify(metrics.collisions)}`
  );
  assert.deepEqual(
    metrics.nowrapViolations,
    [],
    `${label}@${viewport.width}: cụm không được ngắt dòng bị tách: ${JSON.stringify(metrics.nowrapViolations)}`
  );
  return { viewport: viewport.width, page: label, overflowPx: metrics.overflowPx, status: "PASS" };
}

export async function verifySixViewportMatrix({
  browser,
  webUrl,
  hotelId,
  tourId,
  longNameEmail,
  longNamePass,
  adminEmail,
  adminPassword,
  bookingId,
  shot,
}) {
  const results = [];

  // 1. Guest trên đủ 6 viewport + kiểm tra Mobile/Tablet menu ẩn ChatWidget
  const gCtx = await browser.newContext({ viewport: SIX_VIEWPORTS[4] });
  const gPage = await gCtx.newPage();
  for (const vp of SIX_VIEWPORTS) {
    await gPage.setViewportSize(vp);
    for (const [label, routePath] of [
      ["Trang chủ", "/"],
      ["Khách sạn", "/hotels"],
      ["Tour du lịch", "/tours"],
      ["Dịch vụ", "/services"],
      ["Chi tiết KS", `/services/${hotelId}`],
      ["Chi tiết Tour", `/services/${tourId}`],
      ["Đăng nhập", "/login"],
      ["Đăng ký", "/register"],
    ]) {
      await gPage.goto(`${webUrl}${routePath}`, { waitUntil: "networkidle" });
      results.push(await measureScrollAndCollision(gPage, label, vp));
    }

    // Kiểm tra Mobile/Tablet drawer ẩn ChatWidget ở < 1024px
    if (vp.width < 1024) {
      await gPage.goto(`${webUrl}/`, { waitUntil: "networkidle" });
      assert.equal(await gPage.locator(".chat-fab-button").count(), 1, `Chat FAB phải hiện trước khi mở menu @${vp.width}`);
      await gPage.getByRole("button", { name: "Mở menu điều hướng" }).click();
      await gPage.getByTestId("mobile-nav-drawer").waitFor({ state: "visible" });
      assert.equal(
        await gPage.locator(".chat-fab-button").count(),
        0,
        `Chat FAB phải ẩn hoàn toàn khi mở MobileNavDrawer @${vp.width}`
      );
      await gPage.getByRole("button", { name: "Đóng menu điều hướng" }).click();
      assert.equal(await gPage.locator(".chat-fab-button").count(), 1, `Chat FAB phải hiện lại khi đóng menu @${vp.width}`);
    }
  }
  await gCtx.close();

  // 2. Khách hàng tên dài 66 ký tự trên 768px, 1024px, 1440px, 1920px + /profile, /my-bookings, /bookings/:id, /admin (403)
  const cCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const cPage = await cCtx.newPage();
  await cPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await cPage.fill("#login-email", longNameEmail);
  await cPage.fill("#login-password", longNamePass);
  await cPage.getByTestId("login-submit-button").click();
  await cPage.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

  for (const vp of SIX_VIEWPORTS) {
    await cPage.setViewportSize(vp);
    for (const [label, routePath] of [
      ["Trang chủ (Tên dài 66kt)", "/"],
      ["Thông tin cá nhân", "/profile"],
      ["Đơn đặt của tôi", "/my-bookings"],
      ["Chi tiết đơn", `/bookings/${bookingId}`],
      ["Trang 403", "/admin"],
    ]) {
      await cPage.goto(`${webUrl}${routePath}`, { waitUntil: "networkidle" });
      results.push(await measureScrollAndCollision(cPage, label, vp));
    }

    if (vp.width === 768) {
      await cPage.goto(`${webUrl}/`, { waitUntil: "networkidle" });
      await shot(cPage, "14_long_username_tablet_768.png", false);
    }
    if (vp.width === 1440) {
      await cPage.goto(`${webUrl}/`, { waitUntil: "networkidle" });
      await shot(cPage, "15_long_username_desktop_1440.png", false);
    }
  }
  await cCtx.close();

  // 3. Admin trên 768px & 1024px & 1440px -> đảm bảo không lặp nhãn "Quản trị"
  const aCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const aPage = await aCtx.newPage();
  await aPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await aPage.fill("#login-email", adminEmail);
  await aPage.fill("#login-password", adminPassword);
  await aPage.getByTestId("login-submit-button").click();
  await aPage.waitForURL("**/admin", { timeout: 10000 });

  for (const vp of [SIX_VIEWPORTS[2], SIX_VIEWPORTS[3], SIX_VIEWPORTS[4], SIX_VIEWPORTS[5]]) {
    await aPage.setViewportSize(vp);
    await aPage.waitForTimeout(100);
    const headerText = (await aPage.locator("header").innerText()) || "";
    const adminWordCount = (headerText.match(/Quản trị/g) || []).length;
    if (vp.width === 768) {
      assert.equal(adminWordCount, 0, "Header tablet 768px không hiển thị nhãn Quản trị chật chội");
      await aPage.goto(`${webUrl}/`, { waitUntil: "networkidle" });
      await shot(aPage, "04_navbar_tablet_768.png", false);
      await aPage.goto(`${webUrl}/admin`, { waitUntil: "networkidle" });
    } else {
      assert.equal(adminWordCount, 1, `Header @${vp.width}px chỉ hiển thị đúng 1 nhãn Quản trị (hiện tại: ${adminWordCount})`);
    }
    results.push(await measureScrollAndCollision(aPage, "Trang quản trị (ADMIN)", vp));
  }
  await aCtx.close();

  return results;
}

