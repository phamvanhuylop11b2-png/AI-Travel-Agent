import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import {
  attachDiagnostics,
  loginRole,
  readBackendEnv,
  resolveChromiumExecutable,
  waitForServerReady,
} from "./e2eBooking72Helpers.mjs";
import { runAvailabilityScenarios } from "./e2eUi73Availability.mjs";
import { runBookingSuccessResponsiveScenarios } from "./e2eUi73BookingPages.mjs";
import { runAllPageStatesScenarios } from "./e2eUi73PageStates.mjs";
import { runResponsiveAndStateScenarios } from "./e2eUi73ResponsiveAndStates.mjs";
import { runSearchAndStyleScenarios } from "./e2eUi73SearchAndStyle.mjs";
import { runTabSyncAndOutOfOrderScenarios } from "./e2eUi73TabSyncAndOrder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.resolve(REPO_ROOT, "backend");

const TEST_API_PORT = Number(process.env.TEST_PORT || 5001);
const TEST_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
const API_BASE_URL = `http://127.0.0.1:${TEST_API_PORT}/api/v1`;
const WEB_URL = `http://127.0.0.1:${TEST_WEB_PORT}`;
const SHOT_DIR =
  process.env.E2E_73_SCREENSHOT_DIR ||
  path.join(REPO_ROOT, "MinhChung", "Tuan5", "7.3");

function runCommandSync(commandLine, cwd) {
  const result = spawnSync(commandLine, { cwd, stdio: "inherit", shell: true });
  if (result.status !== 0) {
    throw new Error(`Lệnh thất bại (${commandLine}): exit ${result.status}`);
  }
}

function killTree(child) {
  if (!child || !child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

function createShotSaver(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const saved = [];
  return {
    saved,
    async savePage(page, filename, fullPage = false) {
      const target = path.join(dir, filename);
      await page.screenshot({ path: target, fullPage });
      saved.push(target);
      return target;
    },
    async saveLocator(locator, filename) {
      const target = path.join(dir, filename);
      await locator.screenshot({ path: target });
      saved.push(target);
      return target;
    },
  };
}

async function runE2eUi73() {
  let backendProc = null;
  let frontendProc = null;
  let browser = null;

  try {
    runCommandSync("npm run seed:test", BACKEND_DIR);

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

    const beEnv = readBackendEnv(BACKEND_DIR);
    const adminEmail = process.env.ADMIN_EMAIL || beEnv.ADMIN_EMAIL || "admin@travelai.local";
    const adminPassword = process.env.ADMIN_PASSWORD || beEnv.ADMIN_PASSWORD || "Admin@2026";
    const adminToken = await loginRole(API_BASE_URL, adminEmail, adminPassword);

    const executablePath = resolveChromiumExecutable(chromium);
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const diagnostics = attachDiagnostics(page);
    const shotSaver = createShotSaver(SHOT_DIR);
    const results = [];
    const metrics = {
      searchDom: [],
      styleTokens: {},
      responsive: [],
      mobileTargets: [],
      intentionalSimulatedErrors: 0,
    };

    const record = (id, title, detail) => {
      results.push({ id, title, status: "PASS", detail });
    };

    try {
      await runSearchAndStyleScenarios({
        page,
        webUrl: WEB_URL,
        shotSaver,
        record,
        metrics,
      });

      await runAvailabilityScenarios({
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        diagnostics,
        shotSaver,
        record,
        metrics,
      });

      await runResponsiveAndStateScenarios({
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        diagnostics,
        shotSaver,
        record,
        metrics,
      });

      const bookingCtx = await runBookingSuccessResponsiveScenarios({
        browser,
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        shotSaver,
        record,
        metrics,
      });

      await runAllPageStatesScenarios({
        page,
        webUrl: WEB_URL,
        hotelId: bookingCtx.hotel.id,
        tourId: bookingCtx.atk.id,
        hotelBookingUrl: bookingCtx.hotelBookingUrl,
        diagnostics,
        shotSaver,
        record,
        metrics,
      });

      await runTabSyncAndOutOfOrderScenarios({
        browser,
        page,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminToken,
        diagnostics,
        shotSaver,
        record,
        metrics,
      });
    } finally {
      // Khôi phục dữ liệu sạch cho travel_ai_agent_test sau khi xong test
      runCommandSync("npm run seed:test", BACKEND_DIR);
    }

    assert.deepEqual(diagnostics.pageErrors, [], "Không có pageerror ngoài dự kiến");
    assert.deepEqual(diagnostics.consoleErrors, [], "Không có console error ngoài dự kiến");
    assert.deepEqual(diagnostics.server5xx, [], "Không có phản hồi HTTP 5xx ngoài dự kiến");

    console.log("=== E2E_73_REPORT_START ===");
    console.log(
      JSON.stringify(
        {
          totalCases: results.length,
          passedCases: results.filter((r) => r.status === "PASS").length,
          results,
          metrics,
          diagnostics: {
            unexpectedPageErrors: diagnostics.pageErrors.length,
            unexpectedConsoleErrors: diagnostics.consoleErrors.length,
            unexpectedServer5xx: diagnostics.server5xx.length,
            intentionalSimulatedErrors: metrics.intentionalSimulatedErrors,
          },
          screenshotsDir: SHOT_DIR,
          screenshotsCount: shotSaver.saved.length,
          screenshots: shotSaver.saved,
        },
        null,
        2
      )
    );
    console.log("=== E2E_73_REPORT_END ===");
  } finally {
    if (browser) await browser.close();
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runE2eUi73().catch((error) => {
  console.error("FAIL E2E 7.3:", error);
  process.exitCode = 1;
});

