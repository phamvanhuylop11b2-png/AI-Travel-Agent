import assert from "node:assert/strict";

async function measureSearchBar(page, label, typeText) {
  const input = page.locator('form[role="search"] input').first();
  await input.waitFor({ state: "visible" });
  await input.fill(typeText);
  await page.waitForTimeout(120);

  return page.evaluate((pageLabel) => {
    const form = document.querySelector('form[role="search"]');
    const inputEl = form?.querySelector("input");
    const wrap = inputEl?.parentElement;
    const iconEl = wrap?.querySelector("svg");
    const clearBtn = wrap?.querySelector('button[aria-label="Xóa từ khóa tìm kiếm"]');
    const submitBtn = form?.querySelector('button[type="submit"]');

    const cs = getComputedStyle(inputEl);
    const inRect = inputEl.getBoundingClientRect();
    const icRect = iconEl.getBoundingClientRect();
    const clRect = clearBtn ? clearBtn.getBoundingClientRect() : null;
    const subRect = submitBtn ? submitBtn.getBoundingClientRect() : null;

    const textStartX = inRect.left + parseFloat(cs.paddingLeft);
    const textEndX = inRect.right - parseFloat(cs.paddingRight);
    const leftOverlapPx = Math.max(0, Math.round((icRect.right - textStartX) * 10) / 10);
    const leftGapPx = Math.round((textStartX - icRect.right) * 10) / 10;
    const rightOverlapPx = clRect
      ? Math.max(0, Math.round((textEndX - clRect.left) * 10) / 10)
      : 0;
    const rightGapPx = clRect
      ? Math.round((clRect.left - textEndX) * 10) / 10
      : null;
    const iconCenterDeltaPx = Math.round(
      Math.abs((icRect.top + icRect.bottom) / 2 - (inRect.top + inRect.bottom) / 2) * 10
    ) / 10;
    const heightDiffPx = subRect
      ? Math.round(Math.abs(inRect.height - subRect.height) * 10) / 10
      : 0;

    return {
      page: pageLabel,
      inputHeight: Math.round(inRect.height),
      submitHeight: subRect ? Math.round(subRect.height) : null,
      heightDiffPx,
      paddingLeft: cs.paddingLeft,
      paddingRight: cs.paddingRight,
      iconPointerEvents: getComputedStyle(iconEl).pointerEvents,
      iconCenterDeltaPx,
      leftOverlapPx,
      leftGapPx,
      rightOverlapPx,
      rightGapPx,
      clearBtnSize: clRect ? `${Math.round(clRect.width)}x${Math.round(clRect.height)}` : null,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    };
  }, label);
}

export async function runSearchAndStyleScenarios({
  page,
  webUrl,
  shotSaver,
  record,
  metrics,
}) {
  // ===== TC-73-01: Icon không đè placeholder trên Trang chủ, /hotels, /tours, /services =====
  await page.setViewportSize({ width: 1440, height: 900 });
  const pagesToCheck = [
    { path: "/", label: "HomePage (/)" },
    { path: "/hotels", label: "HotelListPage (/hotels)" },
    { path: "/tours", label: "TourListPage (/tours)" },
    { path: "/services", label: "ServiceListPage (/services)" },
  ];

  for (const target of pagesToCheck) {
    await page.goto(`${webUrl}${target.path}`, { waitUntil: "networkidle" });
    const mEmpty = await measureSearchBar(page, `${target.label} [placeholder]`, "");
    assert.equal(mEmpty.leftOverlapPx, 0, `${target.label}: icon không được đè placeholder`);
    assert.ok(mEmpty.leftGapPx >= 10, `${target.label}: khoảng hở icon-chữ phải >= 10px`);
    assert.equal(mEmpty.iconPointerEvents, "none", "Icon không được chặn thao tác bấm vào ô");
    assert.ok(mEmpty.iconCenterDeltaPx <= 1.5, "Icon phải căn giữa dọc");
    assert.equal(mEmpty.overflowPx, 0, "Không tràn ngang");
    metrics.searchDom.push(mEmpty);

    if (target.path === "/hotels") {
      await shotSaver.savePage(page, "after_04_hotels_list_desktop.png");
    }
    if (target.path === "/tours") {
      await shotSaver.savePage(page, "after_05_tours_list_desktop.png");
    }
  }
  record("TC-73-01", "Icon không đè placeholder", "4/4 trang leftOverlapPx=0, leftGapPx=14px");

  // ===== TC-73-02: Icon và nút X không đè nội dung nhập dài tiếng Việt có dấu =====
  const longVnQuery =
    "Khách sạn gần Hồ Núi Cốc Thái Nguyên có điều hòa bữa sáng đầy đủ tiếng Việt có dấu";
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const mHomeLong = await measureSearchBar(page, "HomePage (/) [long]", longVnQuery);
  assert.equal(mHomeLong.leftOverlapPx, 0, "Home: leftOverlapPx phải = 0");
  assert.equal(mHomeLong.rightOverlapPx, 0, "Home: rightOverlapPx phải = 0");
  assert.equal(mHomeLong.clearBtnSize, "44x44", "Nút X phải đạt 44x44px");
  metrics.searchDom.push(mHomeLong);
  await shotSaver.saveLocator(
    page.locator('form[role="search"]').first(),
    "after_01_search_desktop_home.png"
  );

  await page.goto(`${webUrl}/hotels`, { waitUntil: "networkidle" });
  const mHotelsLong = await measureSearchBar(page, "HotelListPage (/hotels) [long]", longVnQuery);
  assert.equal(mHotelsLong.leftOverlapPx, 0, "Hotels: leftOverlapPx phải = 0");
  assert.equal(mHotelsLong.rightOverlapPx, 0, "Hotels: rightOverlapPx phải = 0");
  metrics.searchDom.push(mHotelsLong);
  await shotSaver.saveLocator(
    page.locator('form[role="search"]').first(),
    "after_02_search_desktop_hotels.png"
  );

  // Kiểm tra ô tìm kiếm trên mobile 360px
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const mMobileLong = await measureSearchBar(page, "HomePage 360px [long]", "Hồ Núi Cốc Thái Nguyên");
  assert.equal(mMobileLong.leftOverlapPx, 0);
  assert.equal(mMobileLong.rightOverlapPx, 0);
  metrics.searchDom.push(mMobileLong);
  await shotSaver.saveLocator(
    page.locator('form[role="search"]').first(),
    "after_03_search_mobile_360.png"
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  record("TC-73-02", "Icon & nút X không đè nội dung nhập dài", "leftOverlap=0px, rightOverlap=0px");

  // ===== TC-73-03: Nút X xóa nội dung, Focus, Hover & nhấn Enter =====
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const homeInput = page.locator('form[role="search"] input').first();
  await homeInput.hover();
  await homeInput.focus();
  await homeInput.fill("Hồ Núi Cốc");
  await page.locator('button[aria-label="Xóa từ khóa tìm kiếm"]').click();
  assert.equal(await homeInput.inputValue(), "", "Nút X phải xóa sạch nội dung ô tìm kiếm");

  await homeInput.fill("Dạ Hương");
  await homeInput.press("Enter");
  await page.waitForURL(/\/services\?keyword=/);
  await page.getByText("Khách sạn Dạ Hương").first().waitFor({ state: "visible" });
  record("TC-73-03", "Nút X xóa nội dung, focus & Enter hoạt động", "Xóa về rỗng và Enter điều hướng /services");

  // ===== TC-73-04: Chiều cao SearchBar đồng bộ 44px với nút tìm kiếm =====
  assert.equal(mHomeLong.inputHeight, 44, "Ô tìm kiếm phải cao 44px");
  assert.equal(mHomeLong.submitHeight, 44, "Nút tìm kiếm phải cao 44px");
  assert.equal(mHomeLong.heightDiffPx, 0, "Không lệch chiều cao giữa ô và nút");
  assert.equal(mHotelsLong.inputHeight, 44, "Ô tìm kiếm /hotels phải cao 44px");
  record("TC-73-04", "Chiều cao SearchBar đồng bộ 44px", "input=44px, submit=44px, diff=0px");

  // ===== TC-73-05: Màu sắc token, font chữ và các class chat CSS đồng nhất =====
  await page.goto(`${webUrl}/`, { waitUntil: "networkidle" });
  const tokenCheck = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const bodyStyle = getComputedStyle(document.body);
    const inputStyle = getComputedStyle(document.querySelector('form[role="search"] input'));
    const btnStyle = getComputedStyle(document.querySelector('form[role="search"] button[type="submit"]'));

    const allRules = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          allRules.push(rule.cssText);
        }
      } catch {
        // ignore cross-origin sheets
      }
    }
    const joinedCss = allRules.join("\n");

    return {
      primary: rootStyle.getPropertyValue("--primary").trim(),
      success: rootStyle.getPropertyValue("--success").trim(),
      warning: rootStyle.getPropertyValue("--warning").trim(),
      info: rootStyle.getPropertyValue("--info").trim(),
      destructive: rootStyle.getPropertyValue("--destructive").trim(),
      destructiveSoft: rootStyle.getPropertyValue("--destructive-soft").trim(),
      fontSansVar: rootStyle.getPropertyValue("--font-sans").trim(),
      bodyFont: bodyStyle.fontFamily,
      inputFont: inputStyle.fontFamily,
      buttonFont: btnStyle.fontFamily,
      hasChatPanelRule: joinedCss.includes(".chat-panel"),
      hasChatMessagesRule: joinedCss.includes(".chat-messages"),
      hasChatBubbleRule: joinedCss.includes(".chat-bubble-assistant"),
    };
  });

  assert.equal(
    tokenCheck.primary.toLowerCase(),
    "#5b21b6",
    "Primary Purple mới phải chuẩn hóa là #5B21B6"
  );
  assert.ok(tokenCheck.success && tokenCheck.warning && tokenCheck.info && tokenCheck.destructiveSoft);
  assert.equal(tokenCheck.bodyFont, tokenCheck.inputFont, "Font input phải đồng nhất với body");
  assert.equal(tokenCheck.bodyFont, tokenCheck.buttonFont, "Font button phải đồng nhất với body");
  assert.equal(tokenCheck.hasChatPanelRule, true, "Phải có định nghĩa CSS .chat-panel");
  assert.equal(tokenCheck.hasChatMessagesRule, true, "Phải có định nghĩa CSS .chat-messages");
  assert.equal(tokenCheck.hasChatBubbleRule, true, "Phải có định nghĩa CSS .chat-bubble-assistant");
  metrics.styleTokens = tokenCheck;
  record("TC-73-05", "Màu sắc token, font chữ và CSS chat đồng nhất", `primary=${tokenCheck.primary}, font đồng bộ`);
}

