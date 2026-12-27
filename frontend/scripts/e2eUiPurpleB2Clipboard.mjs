import assert from "node:assert/strict";

/** Kiểm tra đầy đủ các tình huống P1 cho CopyCodeButton: thành công, thiếu API, reject, false, throw, nhấn liên tiếp. */
export async function verifyClipboardScenarios({ page, webUrl, bookingId, shot }) {
  const results = {};
  const pageErrors = [];
  const onPageErr = (e) => pageErrors.push(e.message);
  page.on("pageerror", onPageErr);

  try {
    // 1. Clipboard API thành công
    await page.goto(`${webUrl}/bookings/${bookingId}`, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      window.__copiedVal = null;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async (v) => { window.__copiedVal = v; } },
      });
    });
    const btn = page.getByTestId("copy-booking-code");
    await btn.click();
    await page.getByText("Đã sao chép", { exact: true }).waitFor({ state: "visible" });
    assert.equal(await page.evaluate(() => window.__copiedVal), bookingId);
    assert.equal(await btn.getAttribute("aria-label"), "Đã sao chép mã đơn");
    results.clipboardApiSuccess = "PASS";

    // 2. Clipboard API undefined + fallback execCommand trả true
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      document.execCommand = () => true;
    });
    await page.getByTestId("copy-booking-code").click();
    await page.getByText("Đã sao chép", { exact: true }).waitFor({ state: "visible" });
    assert.equal(await page.locator("body > textarea").count(), 0, "Textarea tạm phải được xóa");
    results.fallbackTrue = "PASS";

    // 3. Clipboard API reject + fallback execCommand trả false -> KHÔNG được báo Đã sao chép
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new DOMException("Denied", "NotAllowedError")) },
      });
      document.execCommand = () => false;
    });
    await page.getByTestId("copy-booking-code").click();
    await page.getByTestId("copy-booking-error").waitFor({ state: "visible" });
    const errTxt = (await page.getByTestId("copy-booking-error").innerText()).trim();
    assert.equal(errTxt, "Không thể sao chép tự động. Vui lòng sao chép mã đơn thủ công.");
    assert.equal((await page.getByTestId("copy-booking-code").innerText()).includes("Đã sao chép"), false);
    assert.equal(await page.locator("body > textarea").count(), 0);
    if (shot) await shot(page, "22_clipboard_error.png", false);
    results.fallbackFalseNoFakeSuccess = "PASS";

    // 4. Clipboard API reject + fallback execCommand throw -> không unhandled error, không rò textarea
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("Rejected")) },
      });
      document.execCommand = () => { throw new Error("execCommand blocked"); };
    });
    await page.getByTestId("copy-booking-code").click();
    await page.getByTestId("copy-booking-error").waitFor({ state: "visible" });
    assert.equal(await page.locator("body > textarea").count(), 0, "Không được rò textarea khi throw");
    assert.deepEqual(pageErrors, [], `Không được phát sinh pageerror: ${pageErrors.join("; ")}`);
    results.fallbackThrowClean = "PASS";

    // 5. Nhấn liên tiếp nhiều lần (lần 1 thất bại chậm, lần 2 thành công nhanh -> kết quả mới không bị ghi đè)
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => {
      let calls = 0;
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: () => {
            calls += 1;
            if (calls === 1) return new Promise((_, rej) => setTimeout(() => rej(new Error("slow fail")), 120));
            return Promise.resolve();
          },
        },
      });
      document.execCommand = () => false;
    });
    await page.getByTestId("copy-booking-code").click();
    await page.waitForTimeout(30);
    await page.getByTestId("copy-booking-code").click();
    await page.waitForTimeout(220);
    assert.equal((await page.getByTestId("copy-booking-code").innerText()).includes("Đã sao chép"), true);
    assert.equal(await page.getByTestId("copy-booking-error").count(), 0);
    results.rapidClickNoStaleOverwrite = "PASS";
  } finally {
    page.off("pageerror", onPageErr);
  }
  return results;
}

