import "dotenv/config";

function extractDatabaseName(connectionUrl: string): string {
  try {
    const parsed = new URL(connectionUrl);
    return parsed.pathname.replace(/^\/+/, "").trim();
  } catch {
    return "";
  }
}

export function assertAndSwitchToTestDatabase(): {
  testDbName: string;
  demoDbName: string;
} {
  const demoUrl = process.env.DATABASE_URL?.trim() || "";
  const testUrl = process.env.TEST_DATABASE_URL?.trim() || "";

  if (!testUrl) {
    throw new Error(
      "DỪNG KIỂM THỬ: Thiếu biến môi trường TEST_DATABASE_URL trong .env. Không được phép chạy kiểm thử trên CSDL demo."
    );
  }

  const demoDbName = extractDatabaseName(demoUrl);
  const testDbName = extractDatabaseName(testUrl);

  if (!testDbName) {
    throw new Error(
      "DỪNG KIỂM THỬ: TEST_DATABASE_URL không hợp lệ (không xác định được tên database)."
    );
  }

  if (demoUrl && testUrl === demoUrl) {
    throw new Error(
      `DỪNG KIỂM THỬ: TEST_DATABASE_URL đang trùng với DATABASE_URL (${demoDbName}). Cấm ghi dữ liệu test vào CSDL demo!`
    );
  }

  if (demoDbName && testDbName.toLowerCase() === demoDbName.toLowerCase()) {
    throw new Error(
      `DỪNG KIỂM THỬ: Tên database test (${testDbName}) trùng với database demo (${demoDbName}).`
    );
  }

  if (!testDbName.toLowerCase().includes("test")) {
    throw new Error(
      `DỪNG KIỂM THỬ: Tên database trong TEST_DATABASE_URL (${testDbName}) phải chứa 'test' (VD: travel_ai_agent_test) để tránh chạy nhầm vào CSDL demo.`
    );
  }

  process.env.DATABASE_URL = testUrl;
  process.env.NODE_ENV = "test";
  return { testDbName, demoDbName };
}

export const testDatabaseContext = assertAndSwitchToTestDatabase();

