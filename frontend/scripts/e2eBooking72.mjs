import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { runCancelAndTourSyncScenarios } from "./e2eBooking72CancelAndTour.mjs";
import { runCoreBrowserScenarios } from "./e2eBooking72CoreFlows.mjs";
import { runFirstTimeGuestSessionScenario } from "./e2eBooking72FirstSession.mjs";
import {
  attachDiagnostics,
  loginRole,
  readBackendEnv,
  resolveChromiumExecutable,
  waitForServerReady,
} from "./e2eBooking72Helpers.mjs";
import { runExtraNetworkAndAuthScenarios } from "./e2eBooking72NetworkExtra.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const BACKEND_DIR = path.resolve(FRONTEND_DIR, "..", "backend");

const TEST_API_PORT = Number(process.env.TEST_PORT || 5001);
const TEST_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
const API_BASE_URL = `http://127.0.0.1:${TEST_API_PORT}/api/v1`;
const WEB_URL = `http://127.0.0.1:${TEST_WEB_PORT}`;

function runCommandSync(commandLine, cwd) {
  const result = spawnSync(commandLine, {
    cwd,
    stdio: "inherit",
    shell: true,
  });
  if (result.status !== 0) {
    throw new Error(`Lệnh thất bại (${commandLine}): exit ${result.status}`);
  }
}

function killTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

async function runE2eBooking72() {
  let backendProc = null;
  let frontendProc = null;
  let browser = null;

  try {
    // 1. Khởi tạo lại CSDL kiểm thử sạch (travel_ai_agent_test)
    runCommandSync("npm run seed:test", BACKEND_DIR);

    // 2. Bật Backend test riêng (:5001) & Frontend test riêng (:5174)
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
        env: {
          ...process.env,
          VITE_API_BASE_URL: API_BASE_URL,
        },
        stdio: "pipe",
      }
    );

    await waitForServerReady(WEB_URL, 30000);

    // 3. Đăng nhập tài khoản test ADMIN & CUSTOMER (đọc đồng bộ từ backend/.env)
    const beEnv = readBackendEnv(BACKEND_DIR);
    const adminEmail = process.env.ADMIN_EMAIL || beEnv.ADMIN_EMAIL || "admin@travelai.local";
    const adminPassword = process.env.ADMIN_PASSWORD || beEnv.ADMIN_PASSWORD || "Admin@2026";
    const customerPassword =
      process.env.SEED_CUSTOMER_PASSWORD || beEnv.SEED_CUSTOMER_PASSWORD || adminPassword;

    const adminToken = await loginRole(API_BASE_URL, adminEmail, adminPassword);
    const customerToken = await loginRole(
      API_BASE_URL,
      "customer@travelai.local",
      customerPassword
    );

    // 4. Mở Chromium Playwright và chạy toàn bộ kịch bản kiểm thử 7.2
    const executablePath = resolveChromiumExecutable(chromium);
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1366, height: 850 },
    });
    const page = await context.newPage();
    const diagnostics = attachDiagnostics(page);
    const shots = [];

    try {
      await runCoreBrowserScenarios({
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        diagnostics,
        shots,
      });

      await runCancelAndTourSyncScenarios({
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        customerToken,
        shots,
      });

      await runExtraNetworkAndAuthScenarios({
        browser,
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        diagnostics,
        shots,
      });

      await runFirstTimeGuestSessionScenario({
        browser,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        shots,
      });
    } catch (scenarioErr) {
      const sectionSnippet = await page
        .evaluate(
          () =>
            document.querySelector("#hotel-booking-section, #tour-booking-section")
              ?.textContent || document.body?.innerText?.slice(-1500) || ""
        )
        .catch(() => "");
      console.error("[E2E DEBUG] URL:", page.url());
      console.error("[E2E DEBUG] pageErrors:", diagnostics.pageErrors);
      console.error("[E2E DEBUG] consoleErrors:", diagnostics.consoleErrors);
      console.error("[E2E DEBUG] server5xx:", diagnostics.server5xx);
      console.error("[E2E DEBUG] sectionSnippet:\n", sectionSnippet);
      throw scenarioErr;
    }

    assert.deepEqual(diagnostics.pageErrors, [], "Không có pageerror chưa xử lý");
    assert.deepEqual(diagnostics.consoleErrors, [], "Không có console error ngoài ý muốn");
    assert.deepEqual(diagnostics.server5xx, [], "Không có phản hồi HTTP 5xx");

    console.log("PASS E2E 7.2 (Playwright trên travel_ai_agent_test):");
    console.log("- TC-04 (5 KS, 2 tour, 0 Postman, Desktop & Mobile): PASS");
    console.log("- TC-12 (Đổi giá 409 -> Xác nhận giá mới -> 201 đúng 1 đơn): PASS");
    console.log("- 7.2.d (Mất mạng lúc xác nhận giá mới -> giữ giá mới & requestKey -> Thử lại 201): PASS");
    console.log("- TC-15 (Nhấn đúp 1 request, mất phản hồi, sessionStorage 0 PII, F5 khôi phục, Kiểm tra trạng thái -> FOUND, Replay 200 & trừ tồn 1 lần): PASS");
    console.log("- 7.2.c (Hủy đơn phòng nhiều đêm, phân quyền 401/403, hủy 2 lần 409, UI Đã hủy CANCELLED, đồng bộ dropdown tour sau recheck & hủy đơn tour): PASS");
    console.log("- Bước C mở rộng (Mất mạng trước server + NOT_FOUND_YET, chặn phiên khác xem GET /bookings/:id không lộ PII, F5 sau xác nhận giá mới mất phản hồi, khóa quá hạn 24h): PASS");
    console.log("- Bước D (Khách vãng lai lần đầu chưa có X-Booking-Session bị mất phản hồi -> F5 khôi phục, tra cứu FOUND, chặn tra cứu SĐT, 0 đơn trùng, 0 trừ tồn lặp): PASS");
    console.log("- Console/Network: 0 pageerror, 0 console error, 0 HTTP 5xx.");
    const savedShots = shots.filter(Boolean);
    if (savedShots.length > 0) {
      console.log(`- Ảnh minh chứng (${savedShots.length}):\n  ${savedShots.join("\n  ")}`);
    }
  } finally {
    if (browser) await browser.close();
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runE2eBooking72().catch((error) => {
  console.error("FAIL E2E 7.2:", error);
  process.exitCode = 1;
});
