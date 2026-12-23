import { runSeedDemo } from "./seedDemo";

runSeedDemo().catch((error) => {
  console.error("Lỗi khi chạy seed:", error);
  process.exitCode = 1;
});
