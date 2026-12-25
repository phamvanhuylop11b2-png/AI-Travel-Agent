import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

export function addDaysIso(isoDate, days) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

export function getTodayVietnamIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function apiJson(apiBaseUrl, method, endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${apiBaseUrl}${endpoint}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body };
}

export async function loginRole(apiBaseUrl, email, password) {
  const res = await apiJson(apiBaseUrl, "POST", "/auth/login", {
    body: { email, password },
  });
  assert.equal(res.status, 200, `Đăng nhập ${email} phải thành công`);
  return res.body.data.accessToken;
}

export async function captureShot(page, filename) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (!dir) return null;
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, filename);
  await page.screenshot({ path: target, fullPage: true });
  return target;
}

export function attachDiagnostics(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const server5xx = [];
  let allowIntentionalNetworkErrors = false;

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (
      allowIntentionalNetworkErrors &&
      (text.includes("ERR_FAILED") ||
        text.includes("ERR_INTERNET_DISCONNECTED") ||
        text.includes("409") ||
        text.includes("Failed to load resource"))
    ) {
      return;
    }
    if (text.includes("status of 409")) return;
    consoleErrors.push(text);
  });

  page.on("response", (res) => {
    if (res.status() >= 500) {
      server5xx.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    pageErrors,
    consoleErrors,
    server5xx,
    setAllowNetworkErrors(flag) {
      allowIntentionalNetworkErrors = flag;
    },
  };
}

export function readBackendEnv(backendDir) {
  const envPath = path.join(backendDir, ".env");
  const result = {};
  if (!fs.existsSync(envPath)) return result;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    result[key] = val;
  }
  return result;
}

export async function fillContactFields(page, contact) {
  await page.getByLabel("Họ và tên *").fill(contact.name);
  await page.getByLabel("Số điện thoại *").fill(contact.phone);
  await page.getByLabel("Email *").fill(contact.email);
}

export function resolveChromiumExecutable(chromium) {
  if (
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH &&
    fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
  ) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  try {
    const defaultPath = chromium.executablePath();
    if (defaultPath && fs.existsSync(defaultPath)) {
      return defaultPath;
    }
  } catch {
    // Fallback sang bộ nhớ đệm ms-playwright cục bộ
  }

  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const cacheDir = path.join(localAppData, "ms-playwright");
    if (fs.existsSync(cacheDir)) {
      const dirs = fs
        .readdirSync(cacheDir)
        .filter((d) => d.startsWith("chromium-"))
        .sort()
        .reverse();
      for (const d of dirs) {
        for (const rel of [
          path.join("chrome-win64", "chrome.exe"),
          path.join("chrome-win", "chrome.exe"),
        ]) {
          const candidate = path.join(cacheDir, d, rel);
          if (fs.existsSync(candidate)) return candidate;
        }
      }
    }
  }

  return undefined;
}

export async function findAvailableHotelRange(
  apiBaseUrl,
  optionId,
  { nights = 2, quantity = 1, minOffset = 2 } = {}
) {
  const todayVn = getTodayVietnamIso();
  for (let offset = minOffset; offset <= 24; offset += 1) {
    const startDate = addDaysIso(todayVn, offset);
    const endDate = addDaysIso(startDate, nights);
    const res = await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId, startDate, endDate, quantity },
    });
    if (res.status === 200 && res.body?.data?.available) {
      return {
        startDate,
        endDate,
        remainingQuantity: res.body.data.remainingQuantity,
        offset,
      };
    }
  }
  throw new Error(`Không tìm thấy khoảng ${nights} đêm còn >= ${quantity} phòng`);
}

export async function findAvailableTourDate(
  apiBaseUrl,
  optionId,
  { quantity = 5, minOffset = 2 } = {}
) {
  const todayVn = getTodayVietnamIso();
  for (let offset = minOffset; offset <= 24; offset += 1) {
    const startDate = addDaysIso(todayVn, offset);
    const res = await apiJson(apiBaseUrl, "POST", "/availability/check", {
      body: { optionId, startDate, quantity },
    });
    if (res.status === 200 && res.body?.data?.available) {
      return {
        startDate,
        remainingQuantity: res.body.data.remainingQuantity,
        offset,
      };
    }
  }
  throw new Error(`Không tìm thấy ngày tour còn >= ${quantity} chỗ`);
}

export async function waitForServerReady(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Đợi server khởi động
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Hết thời gian chờ server sẵn sàng tại ${url}`);
}
