import "./setupTestEnv";
import { execSync } from "node:child_process";
import { testDatabaseContext } from "./setupTestEnv";

console.log(
  `Đang chạy prisma migrate deploy trên CSDL kiểm thử: ${testDatabaseContext.testDbName}`
);

execSync("npx prisma migrate deploy", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: process.env.TEST_DATABASE_URL,
  },
});

