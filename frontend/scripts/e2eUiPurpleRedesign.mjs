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
import { runSixViewportChecks } from "./e2eUiPurpleRedesignChecks.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.resolve(REPO_ROOT, "backend");

const TEST_API_PORT = Number(process.env.TEST_PORT || 5001);
const TEST_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
const API_BASE_URL = `http://127.0.0.1:${TEST_API_PORT}/api/v1`;
const WEB_URL = `http://127.0.0.1:${TEST_WEB_PORT}`;
const SHOT_DIR = path.join(REPO_ROOT, "MinhChung", "Tuan5", "UI_Redesign");

function addDaysIso(days) {
  const vnToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = vnToday.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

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

async function runRedesignVerification() {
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
    const hotel = svcJson.data.find((s) => s.type === "HOTEL" && s.fromPriceVnd !== null);
    const tour = svcJson.data.find((s) => s.type === "TOUR" && s.fromPriceVnd !== null);
    assert.ok(hotel && tour);

    const custEmail = "redesign.khach@example.com";
    const custPass = "GiaoDienTimGradient-DuLichThaiNguyen-2026!";
    assert.equal(
      (await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: WEB_URL },
        body: JSON.stringify({
          fullName: "Nguyễn Minh Thư",
          email: custEmail,
          phone: "0912345888",
          password: custPass,
          confirmPassword: custPass,
        }),
      })).status,
      201
    );

    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const shot = async (page, name, fullPage = false) => {
      await page.screenshot({ path: path.join(SHOT_DIR, name), fullPage });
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

    // 1. Desktop Guest shots: Home, Navbar Guest, Hotels, Tours, Hotel Detail, Booking Form, Tour Detail, Login, Register, ChatWidget
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    attachLogs(page);

    await page.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
    await shot(page, "01_home_desktop.png", true);
    await page.locator("header").screenshot({ path: path.join(SHOT_DIR, "03_navbar_guest.png") });

    // Test Hero "Trò chuyện với AI" button opens ChatWidget
    await page.getByTestId("hero-open-ai-chat").click();
    await page.getByLabel("Khung chat Trợ lý AI Du lịch").waitFor({ state: "visible" });
    await shot(page, "16_chat_widget.png", false);
    await page.getByRole("button", { name: "Đóng khung chat" }).click();

    await page.goto(`${WEB_URL}/hotels`, { waitUntil: "networkidle" });
    await shot(page, "06_hotel_list.png", false);

    await page.goto(`${WEB_URL}/tours`, { waitUntil: "networkidle" });
    await shot(page, "07_tour_list.png", false);

    await page.goto(`${WEB_URL}/services/${hotel.id}`, { waitUntil: "networkidle" });
    await shot(page, "08_hotel_detail.png", false);
    const formSec = page.locator("#hotel-booking-section");
    await formSec.scrollIntoViewIfNeeded();
    await formSec.screenshot({ path: path.join(SHOT_DIR, "10_booking_form.png") });

    await page.goto(`${WEB_URL}/services/${tour.id}`, { waitUntil: "networkidle" });
    await shot(page, "09_tour_detail.png", false);

    await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
    await shot(page, "11_login.png", false);

    await page.goto(`${WEB_URL}/register`, { waitUntil: "networkidle" });
    await shot(page, "12_register.png", false);

    // 2. Customer flow: Login -> Navbar Customer -> Profile -> Book Hotel -> Booking Success -> My Bookings
    await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
    await page.fill("#login-email", custEmail);
    await page.fill("#login-password", custPass);
    await page.getByTestId("login-submit-button").click();
    await page.getByTestId("navbar-user-menu").waitFor({ state: "visible" });

    await page.getByTestId("user-menu-trigger").click();
    await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
    await shot(page, "04_navbar_customer.png", false);
    await page.keyboard.press("Escape");

    await page.goto(`${WEB_URL}/profile`, { waitUntil: "networkidle" });
    await shot(page, "13_profile.png", false);

    await page.goto(`${WEB_URL}/services/${hotel.id}`, { waitUntil: "networkidle" });
    await page.getByLabel("Ngày nhận phòng *").fill(addDaysIso(3));
    await page.getByLabel("Ngày trả phòng *").fill(addDaysIso(4));
    await page.getByRole("button", { name: "Xác nhận đặt phòng" }).click();
    await page.waitForURL("**/bookings/*", { timeout: 12000 });
    await page.getByText("Đặt phòng thành công").waitFor({ state: "visible" });
    await shot(page, "15_booking_success.png", false);

    await page.goto(`${WEB_URL}/my-bookings`, { waitUntil: "networkidle" });
    await page.getByTestId("my-bookings-list").waitFor({ state: "visible" });
    await shot(page, "14_my_bookings.png", false);

    // Logout customer -> Login Admin -> Navbar Admin + Tablet 768px
    await page.getByTestId("user-menu-trigger").click();
    await page.getByTestId("user-menu-logout").click();
    await page.getByTestId("navbar-login-link").waitFor({ state: "visible" });

    await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
    await page.fill("#login-email", adminEmail);
    await page.fill("#login-password", adminPassword);
    await page.getByTestId("login-submit-button").click();
    await page.waitForURL("**/admin", { timeout: 10000 });
    await page.getByTestId("user-menu-trigger").click();
    await page.getByTestId("user-menu-dropdown").waitFor({ state: "visible" });
    await shot(page, "05_navbar_admin.png", false);
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
    await shot(page, "18_responsive_tablet.png", false);
    await ctx.close();

    // 3. Mobile 390px Home + Mobile Menu Drawer
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    attachLogs(mobPage);
    await mobPage.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
    await shot(mobPage, "02_home_mobile.png", false);
    await mobPage.getByRole("button", { name: "Mở menu điều hướng" }).click();
    await mobPage.getByTestId("mobile-nav-drawer").waitFor({ state: "visible" });
    await shot(mobPage, "17_mobile_menu.png", false);
    await mobCtx.close();

    // 4. Full 6-viewport responsive & ChatWidget overlap verification
    const sixVpResults = await runSixViewportChecks({
      browser,
      webUrl: WEB_URL,
      hotelId: hotel.id,
      tourId: tour.id,
      adminEmail,
      adminPassword,
    });

    assert.deepEqual(consoleErrors, [], `Phát hiện lỗi console: ${consoleErrors.join("; ")}`);
    assert.deepEqual(pageErrors, [], `Phát hiện lỗi JS pageerror: ${pageErrors.join("; ")}`);
    assert.deepEqual(server5xx, [], `Phát hiện lỗi server 5xx: ${server5xx.join("; ")}`);

    console.log("\n=== UI_REDESIGN_REPORT ===");
    console.log(JSON.stringify({
      sixViewportChecksPassed: sixVpResults.length,
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      server5xx: server5xx.length,
      screenshotsDir: SHOT_DIR,
    }, null, 2));
    console.log("=== PASS TOÀN BỘ KIỂM THỬ & CHỤP 18 ẢNH UI REDESIGN PURPLE GRADIENT ===");
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runRedesignVerification().catch((error) => {
  console.error("FAIL UI Redesign:", error);
  process.exitCode = 1;
});

