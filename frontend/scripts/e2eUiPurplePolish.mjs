import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import {
  readBackendEnv,
  resolveChromiumExecutable,
  waitForServerReady,
} from "./e2eBooking72Helpers.mjs";
import { verifyB2RegressionSuite } from "./e2eUiPurpleB2Checks.mjs";
import {
  runCustomerBookingCountFlows,
  runGuestAndAuthShots,
} from "./e2eUiPurplePolishFlows.mjs";
import { verifySixViewportMatrix } from "./e2eUiPurplePolishMatrix.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.resolve(REPO_ROOT, "backend");

const TEST_API_PORT = Number(process.env.TEST_PORT || 5001);
const TEST_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
const API_BASE_URL = `http://127.0.0.1:${TEST_API_PORT}/api/v1`;
const WEB_URL = `http://127.0.0.1:${TEST_WEB_PORT}`;
const AFTER_DIR = path.join(REPO_ROOT, "MinhChung", "Tuan5", "UI_Redesign_Final", "after");

function runCommandSync(commandLine, cwd) {
  const result = spawnSync(commandLine, { cwd, stdio: "inherit", shell: true });
  if (result.status !== 0) throw new Error(`Command failed: ${commandLine}`);
}

function killTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function apiLogin(email, password) {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: WEB_URL },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  return (await res.json()).data.accessToken;
}

async function runPolishVerification() {
  let backendProc = null;
  let frontendProc = null;
  let browser = null;

  try {
    runCommandSync("npm run seed:test", BACKEND_DIR);
    const backendEnv = readBackendEnv(BACKEND_DIR);
    const adminEmail = backendEnv.ADMIN_EMAIL || "admin@travelai.local";
    const adminPassword = backendEnv.ADMIN_PASSWORD || "Admin@2026";

    backendProc = spawn("npm run dev:test", {
      cwd: BACKEND_DIR,
      shell: true,
      env: {
        ...process.env,
        TEST_PORT: String(TEST_API_PORT),
        CORS_ORIGIN: `http://127.0.0.1:${TEST_WEB_PORT},http://localhost:${TEST_WEB_PORT}`,
      },
      stdio: "pipe",
    });
    await waitForServerReady(`${API_BASE_URL}/health`, 30000);

    frontendProc = spawn(
      `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${TEST_WEB_PORT} --strictPort --bypass-lock`,
      {
        cwd: FRONTEND_DIR,
        shell: true,
        env: { ...process.env, VITE_API_BASE_URL: API_BASE_URL },
        stdio: "pipe",
      }
    );
    await waitForServerReady(WEB_URL, 30000);

    const svcJson = await (await fetch(`${API_BASE_URL}/services?limit=20`)).json();
    const dahuong = svcJson.data.find((s) => s.code === "dahuong");
    const hotel = svcJson.data.find((s) => s.code === "dulichcongdoan") || dahuong;
    const tour =
      svcJson.data.find(
        (s) =>
          s.type === "TOUR" &&
          (s.code.toLowerCase().includes("atk") || s.name.includes("ATK"))
      ) || svcJson.data.find((s) => s.type === "TOUR" && s.fromPriceVnd !== null);
    assert.ok(dahuong && hotel && tour);

    const hotelDetail = (await (await fetch(`${API_BASE_URL}/services/${hotel.id}`)).json()).data;
    const tourDetail = (await (await fetch(`${API_BASE_URL}/services/${tour.id}`)).json()).data;
    const hotelOpt = hotelDetail.options.find((o) => o.unitPriceVnd !== null);
    const tourOpt = tourDetail.options.find((o) => o.unitPriceVnd !== null);

    const longName = "Nguyễn Thị Phương Thảo Quỳnh Anh Minh Châu Hương Giang Thái Nguyên";
    const custEmail = "polish.khach@example.com";
    const custPass = "TinhChinhGiaoDienTimGradient-ThaiNguyen-2026!";
    assert.equal(
      (await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: WEB_URL },
        body: JSON.stringify({
          fullName: longName,
          email: custEmail,
          phone: "0912345777",
          password: custPass,
          confirmPassword: custPass,
        }),
      })).status,
      201
    );
    const custToken = await apiLogin(custEmail, custPass);
    const adminToken = await apiLogin(adminEmail, adminPassword);

    fs.mkdirSync(AFTER_DIR, { recursive: true });
    const shot = async (page, name, fullPage = false) => {
      await page.screenshot({ path: path.join(AFTER_DIR, name), fullPage });
    };

    browser = await chromium.launch({
      headless: true,
      executablePath: resolveChromiumExecutable(),
    });

    const consoleErrors = [];
    const pageErrors = [];
    const server5xx = [];
    const attachLogs = (p) => {
      p.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
      p.on("pageerror", (e) => pageErrors.push(e.message));
      p.on("response", (r) => { if (r.status() >= 500) server5xx.push(`${r.status()} ${r.url()}`); });
    };

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    attachLogs(page);

    await runGuestAndAuthShots({ page, webUrl: WEB_URL, hotel, afterDir: AFTER_DIR, shot });
    const { firstBookingId } = await runCustomerBookingCountFlows({
      page,
      webUrl: WEB_URL,
      apiBaseUrl: API_BASE_URL,
      hotelOpt,
      tourOpt,
      longName,
      custEmail,
      custPass,
      custToken,
      adminToken,
      shot,
    });
    await ctx.close();

    const b2Summary = await verifyB2RegressionSuite({
      browser,
      webUrl: WEB_URL,
      hotelId: hotel.id,
      bookingId: firstBookingId,
      custEmail,
      custPass,
      adminEmail,
      adminPassword,
      shot,
    });

    // Mobile 390px: Home, Mobile Menu (ẩn ChatWidget), Chatbot Mobile (kiểm tra aria-label động + 2 nút điều hướng)
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    attachLogs(mobPage);
    await mobPage.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
    await shot(mobPage, "02_home_mobile.png", false);

    const closedLabel = await mobPage.locator(".chat-fab-button").getAttribute("aria-label");
    assert.equal(closedLabel, "Mở khung chat trợ lý AI");

    await mobPage.getByRole("button", { name: "Mở menu điều hướng" }).click();
    await mobPage.getByTestId("mobile-nav-drawer").waitFor({ state: "visible" });
    assert.equal(await mobPage.locator(".chat-fab-button").count(), 0, "Mobile menu mở thì Chat FAB phải ẩn");
    await shot(mobPage, "03_mobile_menu_no_chat.png", false);
    await mobPage.getByRole("button", { name: "Đóng menu điều hướng" }).click();

    await mobPage.locator(".chat-fab-button").click();
    await mobPage.getByLabel("Khung chat Trợ lý AI Du lịch").waitFor({ state: "visible" });
    const openLabel = await mobPage.locator(".chat-fab-button").getAttribute("aria-label");
    assert.equal(openLabel, "Thu gọn khung chat trợ lý AI");
    await mobPage.getByRole("link", { name: "Xem khách sạn" }).waitFor({ state: "visible" });
    await mobPage.getByRole("link", { name: "Khám phá tour" }).waitFor({ state: "visible" });
    await shot(mobPage, "05_chatbot_mobile.png", false);
    await mobPage.getByRole("button", { name: "Đóng khung chat" }).click();
    await mobCtx.close();

    const matrix = await verifySixViewportMatrix({
      browser,
      webUrl: WEB_URL,
      hotelId: hotel.id,
      tourId: tour.id,
      longNameEmail: custEmail,
      longNamePass: custPass,
      adminEmail,
      adminPassword,
      bookingId: firstBookingId,
      shot,
    });

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join("; ")}`);
    assert.deepEqual(server5xx, [], `Server 5xx: ${server5xx.join("; ")}`);

    console.log("\n=== POLISH_VERIFICATION_SUMMARY ===");
    console.log(JSON.stringify({
      matrixChecksPassed: matrix.length,
      b2Summary,
      screenshotsCaptured: fs.readdirSync(AFTER_DIR).filter((f) => f.endsWith(".png")).length,
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      server5xx: server5xx.length,
      afterDir: AFTER_DIR,
    }, null, 2));
    console.log("=== PASS TOÀN BỘ KIỂM THỬ TINH CHỈNH BƯỚC B PURPLE GRADIENT ===");
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runPolishVerification().catch((error) => {
  console.error("FAIL Polish Verification:", error);
  process.exitCode = 1;
});
