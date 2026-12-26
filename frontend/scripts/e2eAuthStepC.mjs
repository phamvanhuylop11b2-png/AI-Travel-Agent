import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { runStepCProfileBookingsCompat } from "./e2eAuthStepCProfileAndBookings.mjs";
import { runStepCResponsiveMatrix } from "./e2eAuthStepCResponsive.mjs";
import { runStepCSessionScenarios } from "./e2eAuthStepCSessions.mjs";
import {
  readBackendEnv,
  resolveChromiumExecutable,
  waitForServerReady,
} from "./e2eBooking72Helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.resolve(REPO_ROOT, "backend");

const TEST_API_PORT = Number(process.env.TEST_PORT || 5001);
const TEST_WEB_PORT = Number(process.env.E2E_WEB_PORT || 5174);
const API_BASE_URL = `http://127.0.0.1:${TEST_API_PORT}/api/v1`;
const WEB_URL = `http://127.0.0.1:${TEST_WEB_PORT}`;
const SHOT_DIR = path.join(REPO_ROOT, "MinhChung", "Tuan5", "Authentication");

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
  };
}

async function runStepC() {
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

    // Tạo tài khoản CUSTOMER kiểm thử trên travel_ai_agent_test
    const emailA = "stepc.khach.a@example.com";
    const passA = "NghiemThuBuocC-DuLichThaiNguyen-2026!";
    const regRes = await fetch(`${API_BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: WEB_URL },
      body: JSON.stringify({
        fullName: "Nguyễn Minh Châu",
        email: emailA,
        phone: "0912345600",
        password: passA,
        confirmPassword: passA,
      }),
    });
    assert.equal(regRes.status, 201);

    browser = await chromium.launch({
      headless: true,
      executablePath: resolveChromiumExecutable(),
    });
    const shotSaver = createShotSaver(SHOT_DIR);

    const sessionReport = await runStepCSessionScenarios({
      browser,
      webUrl: WEB_URL,
      email: emailA,
      password: passA,
    });

    const { report: compatReport, bookingIdForResponsive } =
      await runStepCProfileBookingsCompat({
        browser,
        webUrl: WEB_URL,
        apiBaseUrl: API_BASE_URL,
        adminEmail,
        adminPassword,
        emailA,
        passA,
        shotSaver,
      });

    const responsiveMatrix = await runStepCResponsiveMatrix({
      browser,
      webUrl: WEB_URL,
      emailA,
      passA,
      adminEmail,
      adminPassword,
      bookingId: bookingIdForResponsive,
      shotSaver,
    });

    console.log("\n=== STEP_C_REPORT_JSON ===");
    console.log(
      JSON.stringify(
        {
          sessionReport,
          compatReport,
          responsivePassedCount: responsiveMatrix.length,
          viewportsTested: [360, 390, 768, 1024, 1440],
          newScreenshots: shotSaver.saved.map((p) => path.basename(p)),
        },
        null,
        2
      )
    );
    console.log("=== PASS TOÀN BỘ KIỂM THỬ NGHIỆM THU BƯỚC C ===");
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runStepC().catch((error) => {
  console.error("FAIL Step C:", error);
  process.exitCode = 1;
});

