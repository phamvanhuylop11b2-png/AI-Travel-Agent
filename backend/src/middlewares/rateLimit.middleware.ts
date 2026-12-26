import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/appError";
import type { AuthenticatedRequest } from "./auth.middleware";

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface RateLimiterOptions {
  windowMs: number;
  maxPerKey: number;
  maxPerIp: number;
  keyExtractor?: (req: Request) => string | undefined;
  message?: string;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

function consumeBucket(
  store: Map<string, RateLimitBucket>,
  bucketKey: string,
  now: number,
  windowMs: number,
  maxRequests: number
): { allowed: boolean; retryAfterSeconds: number } {
  const existing = store.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    store.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function pruneExpiredBuckets(
  store: Map<string, RateLimitBucket>,
  now: number
): void {
  if (store.size < 500) return;
  for (const [key, bucket] of store.entries()) {
    if (bucket.resetAt <= now) {
      store.delete(key);
    }
  }
}

export function createRateLimiter(options: RateLimiterOptions) {
  const perKeyStore = new Map<string, RateLimitBucket>();
  const perIpStore = new Map<string, RateLimitBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    pruneExpiredBuckets(perKeyStore, now);
    pruneExpiredBuckets(perIpStore, now);

    const ip = getClientIp(req);
    const ipCheck = consumeBucket(
      perIpStore,
      `ip:${ip}`,
      now,
      options.windowMs,
      options.maxPerIp
    );
    if (!ipCheck.allowed) {
      res.setHeader("Retry-After", String(ipCheck.retryAfterSeconds));
      next(
        new AppError(
          429,
          "RATE_LIMIT_EXCEEDED",
          options.message ||
            "Bạn đang gửi quá nhiều yêu cầu tra cứu liên tiếp. Vui lòng đợi ít giây rồi thử lại.",
          undefined,
          { retryAfterSeconds: ipCheck.retryAfterSeconds }
        )
      );
      return;
    }

    const extracted = options.keyExtractor?.(req);
    if (extracted) {
      const keyCheck = consumeBucket(
        perKeyStore,
        `key:${ip}:${extracted}`,
        now,
        options.windowMs,
        options.maxPerKey
      );
      if (!keyCheck.allowed) {
        res.setHeader("Retry-After", String(keyCheck.retryAfterSeconds));
        next(
          new AppError(
            429,
            "RATE_LIMIT_EXCEEDED",
            options.message ||
              "Bạn đang tra cứu mã giao dịch này quá nhanh. Vui lòng đợi ít giây rồi kiểm tra lại.",
            undefined,
            { retryAfterSeconds: keyCheck.retryAfterSeconds }
          )
        );
        return;
      }
    }

    next();
  };
}

export const bookingLookupRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxPerKey: 10,
  maxPerIp: 60,
  keyExtractor: (req) => {
    const body = req.body as { requestKey?: unknown } | undefined;
    return typeof body?.requestKey === "string" ? body.requestKey.trim() : undefined;
  },
});

export const bookingDetailRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxPerKey: 30,
  maxPerIp: 120,
  keyExtractor: (req) =>
    typeof req.params?.id === "string" ? req.params.id.trim() : undefined,
});

function extractNormalizedBodyEmail(req: Request): string | undefined {
  const body = req.body as { email?: unknown } | undefined;
  if (typeof body?.email !== "string") return undefined;
  const normalized = body.email.trim().toLowerCase();
  return normalized.length > 0 ? normalized : undefined;
}

export const authLoginRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  maxPerKey: env.AUTH_LOGIN_MAX_ATTEMPTS,
  maxPerIp: Math.max(60, env.AUTH_LOGIN_MAX_ATTEMPTS * 6),
  keyExtractor: extractNormalizedBodyEmail,
  message:
    "Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng đợi một lúc rồi thử lại.",
});

export const authRegisterRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  maxPerKey: env.AUTH_REGISTER_MAX_ATTEMPTS,
  maxPerIp: Math.max(30, env.AUTH_REGISTER_MAX_ATTEMPTS * 6),
  keyExtractor: extractNormalizedBodyEmail,
  message:
    "Bạn đang gửi quá nhiều yêu cầu đăng ký liên tiếp. Vui lòng đợi một lúc rồi thử lại.",
});

export const authPasswordChangeRateLimiter = createRateLimiter({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  maxPerKey: env.AUTH_PASSWORD_CHANGE_MAX_ATTEMPTS,
  maxPerIp: Math.max(40, env.AUTH_PASSWORD_CHANGE_MAX_ATTEMPTS * 4),
  keyExtractor: (req) => (req as AuthenticatedRequest).user?.userId,
  message:
    "Bạn đã gửi quá nhiều yêu cầu đổi mật khẩu liên tiếp. Vui lòng đợi một lúc rồi thử lại.",
});

