const { readdirSync, readFileSync, statSync } = require("node:fs");
const path = require("node:path");

const ROOT_DIR = process.cwd();
const TARGET_DIRS = ["src", "prisma", "scripts"];
const ALLOWED_EXTS = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs"]);
const MAX_LINES = 500;
const WARN_LINES = 300;

function collectFiles(dirPath, list = []) {
  for (const entry of readdirSync(dirPath)) {
    if (
      entry === "node_modules" ||
      entry === "dist" ||
      entry === "migrations" ||
      entry.startsWith(".")
    ) {
      continue;
    }
    const fullPath = path.join(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectFiles(fullPath, list);
    } else if (ALLOWED_EXTS.has(path.extname(entry))) {
      list.push(fullPath);
    }
  }
  return list;
}

const files = TARGET_DIRS.flatMap((dir) => {
  const full = path.join(ROOT_DIR, dir);
  try {
    return statSync(full).isDirectory() ? collectFiles(full) : [];
  } catch {
    return [];
  }
}).sort();

let hasViolation = false;
let warnCount = 0;

for (const file of files) {
  const content = readFileSync(file, "utf8");
  const lines = content === "" ? 0 : content.split(/\r?\n/).length;
  const rel = path.relative(ROOT_DIR, file).replace(/\\/g, "/");

  if (lines > MAX_LINES) {
    console.error(`[FAIL] ${rel}: ${lines} dòng (vượt giới hạn ${MAX_LINES})`);
    hasViolation = true;
  } else if (lines > WARN_LINES) {
    console.warn(`[WARN] ${rel}: ${lines} dòng (nên tách nhỏ dưới ${WARN_LINES})`);
    warnCount += 1;
  } else {
    console.log(`[OK]   ${rel}: ${lines} dòng`);
  }
}

console.log(
  `\nTổng kiểm tra: ${files.length} file | Cảnh báo (> ${WARN_LINES}): ${warnCount} | Vi phạm (> ${MAX_LINES}): ${hasViolation ? "CÓ" : "0"}`
);

if (hasViolation) {
  process.exit(1);
}

