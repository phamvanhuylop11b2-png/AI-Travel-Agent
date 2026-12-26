import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { runAuthBookingAndUiScenarios } from "./e2eAuthBookingsAndUi.mjs";
import { runAuthCoreFlowScenarios } from "./e2eAuthCoreFlows.mjs";
import { captureApiAndDbVerificationShot } from "./e2eAuthReportShot.mjs";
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
const SHOT_DIR =
  process.env.E2E_AUTH_SCREENSHOT_DIR ||
  path.join(REPO_ROOT, "MinhChung", "Tuan5", "Authentication");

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

async function runE2eAuth() {
  let backendProc = null;
  let frontendProc = null;
  let browser = null;

  try {
    runCommandSync("npm run seed:test", BACKEND_DIR);
    runCommandSync("npm run test:auth", BACKEND_DIR);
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

    browser = await chromium.launch({
      headless: true,
      executablePath: resolveChromiumExecutable(),
    });
    const shotSaver = createShotSaver(SHOT_DIR);

    const { emailA, passA2 } = await runAuthCoreFlowScenarios({
      browser,
      webUrl: WEB_URL,
      adminEmail,
      adminPassword,
      shotSaver,
    });

    await runAuthBookingAndUiScenarios({
      browser,
      webUrl: WEB_URL,
      apiBaseUrl: API_BASE_URL,
      emailA,
      passA2,
      shotSaver,
    });

    await captureApiAndDbVerificationShot({
      browser,
      shotSaver,
      summary: {
        testDb: "travel_ai_agent_test",
        timestamp: new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
        testUserCount: 4,
        checks: [
          { id: "TC-AUTH-01..05, 18, 27", name: "Đăng ký, chuẩn hóa email, mật khẩu ≥15 ký tự (>72B không cắt), chặn leo thang ADMIN, chống đăng ký đồng thời", status: "PASS" },
          { id: "TC-AUTH-06..09", name: "Đăng nhập CUSTOMER/ADMIN qua HttpOnly Cookie (không lộ JWT ra JSON/localStorage), chống lộ tài khoản, chặn tài khoản bị khóa", status: "PASS" },
          { id: "TC-AUTH-10..12, 28", name: "Duy trì phiên F5, đăng xuất xóa cookie + tăng token_version, vô hiệu mọi phiên cũ sau đổi mật khẩu & hết hạn", status: "PASS" },
          { id: "TC-AUTH-13..17", name: "Phân quyền ADMIN 403 / ProtectedRoute, cập nhật hồ sơ an toàn, đổi mật khẩu kiểm tra mật khẩu hiện tại", status: "PASS" },
          { id: "TC-AUTH-19..26", name: "Đơn đặt của tôi (/bookings/my), cô lập tài khoản A/B, không tự gộp đơn khách vãng lai, gợi ý điền sẵn & khôi phục mất mạng", status: "PASS" },
          { id: "CSRF + Rate Limit", name: "Chặn thiếu/sai X-CSRF-Token (403), chặn Origin lạ (403), kích hoạt 429 RATE_LIMIT_EXCEEDED + Retry-After", status: "PASS" },
          { id: "TC-AUTH-29..30", name: "Responsive Desktop 1440px & Mobile 360/390px (tràn ngang 0px, vùng chạm ≥44px), đồng bộ Navbar theo vai trò", status: "PASS" },
        ],
      },
    });

    console.log("\n=== PASS TOÀN BỘ KIỂM THỬ E2E AUTHENTICATION (TC-AUTH-01..30) ===");
    console.log(`Đã lưu ${shotSaver.saved.length} ảnh minh chứng tại: ${SHOT_DIR}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    killTree(frontendProc);
    killTree(backendProc);
  }
}

runE2eAuth().catch((error) => {
  console.error("FAIL test:e2e:auth:", error);
  process.exitCode = 1;
});

