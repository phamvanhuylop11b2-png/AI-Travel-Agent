import { Prisma } from "@prisma/client";

const RETRYABLE_PG_CODES = new Set(["40001", "40P01"]);

function isDeadlockOrSerializationError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2034") return true;
    if (error.code === "P2010") {
      const metaCode = String(
        (error.meta as Record<string, unknown> | undefined)?.code ?? ""
      );
      if (RETRYABLE_PG_CODES.has(metaCode)) return true;
    }
  }

  if (error && typeof error === "object") {
    const rawCode = String((error as { code?: unknown }).code ?? "");
    if (RETRYABLE_PG_CODES.has(rawCode)) return true;

    const message = String((error as { message?: unknown }).message ?? "");
    if (
      message.includes("deadlock detected") ||
      message.includes("could not serialize access") ||
      message.includes("40P01") ||
      message.includes("40001")
    ) {
      return true;
    }
  }

  return false;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Thử lại có giới hạn khi PostgreSQL báo deadlock (40P01) hoặc lỗi serialization (40001).
 */
export async function runWithDeadlockRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;
      if (!isDeadlockOrSerializationError(error) || attempt > maxRetries) {
        throw error;
      }
      const backoffMs = 25 * attempt + Math.floor(Math.random() * 40);
      await waitMs(backoffMs);
    }
  }
}

