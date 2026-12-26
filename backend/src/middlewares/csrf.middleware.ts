import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError";
import {
  AUTH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  parseCookies,
} from "../utils/authCookie";

const SAFE_HTTP_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Các endpoint xác thực công khai chưa yêu cầu có sẵn CSRF cookie trước khi đăng nhập
const PRE_AUTH_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
]);

function extractRequestOrigin(req: Request): string | null {
  const originHeader = req.headers.origin;
  if (typeof originHeader === "string" && originHeader.trim().length > 0) {
    return originHeader.trim();
  }

  const refererHeader = req.headers.referer;
  if (typeof refererHeader === "string" && refererHeader.trim().length > 0) {
    try {
      return new URL(refererHeader).origin;
    } catch {
      return null;
    }
  }

  return null;
}

function timingSafeEqualString(left: string, right: string): boolean {
  const leftBuf = Buffer.from(left, "utf8");
  const rightBuf = Buffer.from(right, "utf8");
  if (leftBuf.length !== rightBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuf, rightBuf);
}

/**
 * Bảo vệ CSRF hai lớp cho các yêu cầu thay đổi trạng thái (POST/PUT/PATCH/DELETE):
 * 1. Kiểm tra Origin/Referer thuộc danh sách CORS_ORIGIN được phép (khi header tồn tại).
 * 2. Khi xác thực bằng HttpOnly Cookie (không dùng Bearer header), bắt buộc khớp
 *    Double-Submit Token giữa cookie `travel_ai_csrf` và header `X-CSRF-Token`.
 */
export function createCsrfProtection(allowedOrigins: string[]) {
  const allowedSet = new Set(allowedOrigins);

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (SAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const requestOrigin = extractRequestOrigin(req);
    if (requestOrigin && allowedSet.size > 0 && !allowedSet.has(requestOrigin)) {
      next(
        new AppError(
          403,
          "CSRF_ORIGIN_FORBIDDEN",
          "Nguồn gửi yêu cầu không hợp lệ hoặc không được phép."
        )
      );
      return;
    }

    const hasBearerHeader = Boolean(
      req.headers.authorization &&
        req.headers.authorization.startsWith("Bearer ")
    );
    if (hasBearerHeader) {
      next();
      return;
    }

    const cookies = parseCookies(req);
    const hasAuthCookie = Boolean(cookies[AUTH_COOKIE_NAME]);
    const normalizedPath = req.path.replace(/\/+$/, "");

    if (!hasAuthCookie || PRE_AUTH_PATHS.has(normalizedPath)) {
      next();
      return;
    }

    const cookieCsrf = cookies[CSRF_COOKIE_NAME]?.trim() || "";
    const headerCsrf =
      typeof req.headers[CSRF_HEADER_NAME] === "string"
        ? req.headers[CSRF_HEADER_NAME].trim()
        : "";

    if (
      !cookieCsrf ||
      !headerCsrf ||
      !timingSafeEqualString(cookieCsrf, headerCsrf)
    ) {
      next(
        new AppError(
          403,
          "CSRF_TOKEN_INVALID",
          "Mã xác thực chống giả mạo yêu cầu (CSRF) không hợp lệ hoặc bị thiếu."
        )
      );
      return;
    }

    next();
  };
}

