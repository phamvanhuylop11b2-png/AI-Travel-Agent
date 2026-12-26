import crypto from "node:crypto";
import bcrypt from "bcrypt";

const SALT_ROUNDS = 12;
const SHA256_BCRYPT_PREFIX = "sha256-bcrypt$";

// Hash giả dùng khi không tìm thấy email lúc đăng nhập để giảm chênh lệch thời gian phản hồi
const DUMMY_PASSWORD_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8l3hV7p9nK7zV4u8Q2zW6x9aB3cD5e";

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 512;

function prehashPasswordForBcrypt(plainPassword: string): string {
  return crypto
    .createHash("sha256")
    .update(plainPassword, "utf8")
    .digest("base64");
}

/**
 * Băm mật khẩu an toàn cho cả cụm mật khẩu dài (> 72 byte UTF-8).
 * Tiền xử lý bằng SHA-256 (base64 = 44 byte ASCII) trước khi qua bcrypt
 * giúp tránh giới hạn cắt ngắn 72 byte của bcrypt mà vẫn giữ toàn bộ entropy.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  const prehashed = prehashPasswordForBcrypt(plainPassword);
  const bcryptHash = await bcrypt.hash(prehashed, SALT_ROUNDS);
  return `${SHA256_BCRYPT_PREFIX}${bcryptHash}`;
}

/**
 * So sánh mật khẩu hỗ trợ song song:
 * - Định dạng mới `sha256-bcrypt$<hash>` (không giới hạn 72 byte).
 * - Định dạng bcrypt cũ `$2a$` / `$2b$` của các tài khoản đã seed trước đó.
 */
export async function comparePassword(
  plainPassword: string,
  storedHash: string
): Promise<boolean> {
  if (storedHash.startsWith(SHA256_BCRYPT_PREFIX)) {
    const rawBcryptHash = storedHash.slice(SHA256_BCRYPT_PREFIX.length);
    const prehashed = prehashPasswordForBcrypt(plainPassword);
    return bcrypt.compare(prehashed, rawBcryptHash);
  }
  return bcrypt.compare(plainPassword, storedHash);
}

export async function runDummyPasswordCheck(plainPassword: string): Promise<void> {
  await bcrypt.compare(plainPassword.slice(0, 72), DUMMY_PASSWORD_HASH);
}
