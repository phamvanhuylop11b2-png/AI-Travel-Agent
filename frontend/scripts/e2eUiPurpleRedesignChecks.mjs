import assert from "node:assert/strict";

const SIX_VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

export async function runSixViewportChecks({
  browser,
  webUrl,
  hotelId,
  tourId,
  adminEmail,
  adminPassword,
}) {
  const results = [];

  const checkOverflow = async (page, label, vp) => {
    const metrics = await page.evaluate((vw) => {
      const htmlOverflowX = getComputedStyle(document.documentElement).overflowX;
      const bodyOverflowX = getComputedStyle(document.body).overflowX;
      const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
      const fab = document.querySelector(".chat-fab-button")?.getBoundingClientRect();
      let chatOverlap = false;
      const targets = Array.from(
        document.querySelectorAll('main button[type="submit"], footer a')
      );
      if (fab) {
        for (const el of targets) {
          el.scrollIntoView({ block: "center" });
          const r = el.getBoundingClientRect();
          if (
            r.width > 0 &&
            r.height > 0 &&
            r.left < fab.right &&
            r.right > fab.left &&
            r.top < fab.bottom &&
            r.bottom > fab.top
          ) {
            chatOverlap = true;
            break;
          }
        }
        window.scrollTo(0, 0);
      }
      return {
        overflowPx,
        htmlOverflowX,
        bodyOverflowX,
        chatOverlap,
        vw,
      };
    }, vp.width);

    assert.notEqual(metrics.htmlOverflowX, "hidden", "Không dùng overflow-x:hidden trên html để che lỗi");
    assert.notEqual(metrics.bodyOverflowX, "hidden", "Không dùng overflow-x:hidden trên body để che lỗi");
    assert.ok(metrics.overflowPx <= 1, `${label} @ ${vp.width}px bị tràn ngang ${metrics.overflowPx}px`);
    assert.equal(metrics.chatOverlap, false, `${label} @ ${vp.width}px bị ChatWidget che nút/footer`);
    results.push({ viewport: vp.width, page: label, status: "PASS", overflowPx: metrics.overflowPx });
  };

  // Guest check across 6 viewports
  const gCtx = await browser.newContext({ viewport: SIX_VIEWPORTS[4] });
  const gPage = await gCtx.newPage();
  for (const vp of SIX_VIEWPORTS) {
    await gPage.setViewportSize(vp);
    for (const [label, path] of [
      ["Trang chủ", "/"],
      ["Khách sạn", "/hotels"],
      ["Tour", "/tours"],
      ["Chi tiết KS", `/services/${hotelId}`],
      ["Chi tiết Tour", `/services/${tourId}`],
      ["Đăng nhập", "/login"],
      ["Đăng ký", "/register"],
    ]) {
      await gPage.goto(`${webUrl}${path}`, { waitUntil: "networkidle" });
      await checkOverflow(gPage, label, vp);
    }
  }
  await gCtx.close();

  // Admin Navbar check across 6 viewports (đảm bảo không vỡ Navbar tại 768px..1920px)
  const aCtx = await browser.newContext({ viewport: SIX_VIEWPORTS[4] });
  const aPage = await aCtx.newPage();
  await aPage.goto(`${webUrl}/login`, { waitUntil: "networkidle" });
  await aPage.fill("#login-email", adminEmail);
  await aPage.fill("#login-password", adminPassword);
  await aPage.getByTestId("login-submit-button").click();
  await aPage.waitForURL("**/admin", { timeout: 10000 });
  for (const vp of SIX_VIEWPORTS) {
    await aPage.setViewportSize(vp);
    await aPage.waitForTimeout(80);
    await checkOverflow(aPage, "Trang quản trị (ADMIN)", vp);
  }
  await aCtx.close();

  return results;
}

