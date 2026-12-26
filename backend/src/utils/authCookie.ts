import crypto from "node:crypto";
import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env";
import { parseDurationToMs } from "./jwt";

export const AUTH_COOKIE_NAME = "travel_ai_auth";
export const CSRF_COOKIE_NAME = "travel_ai_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

export type AuthTransport = "cookie" | "bearer";

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};

  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const separatorIndex = part.indexOf("=");
    if (separatorIndex <= 0) continue;
    const rawKey = part.slice(0, separatorIndex).trim();
    const rawVal = part.slice(separatorIndex + 1).trim();
    if (!rawKey) continue;
    try {
      result[rawKey] = decodeURIComponent(rawVal);
    } catch {
      result[rawKey] = rawVal;
    }
  }
  return result;
}

function getBaseCookieOptions(): CookieOptions {
  return {
    path: "/",
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
  };
}

export function getAuthCookieMaxAgeMs(): number {
  return parseDurationToMs(env.JWT_EXPIRES_IN);
}

export function setAuthCookies(res: Response, accessToken: string): void {
  const maxAge = getAuthCookieMaxAgeMs();
  const base = getBaseCookieOptions();
  const csrfToken = crypto.randomBytes(32).toString("hex");

  res.cookie(AUTH_COOKIE_NAME, accessToken, {
    ...base,
    httpOnly: true,
    maxAge,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...base,
    httpOnly: false,
    maxAge,
  });
}

export function ensureCsrfCookie(req: Request, res: Response): void {
  const cookies = parseCookies(req);
  if (cookies[CSRF_COOKIE_NAME]) return;

  const csrfToken = crypto.randomBytes(32).toString("hex");
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    ...getBaseCookieOptions(),
    httpOnly: false,
    maxAge: getAuthCookieMaxAgeMs(),
  });
}

export function clearAuthCookies(res: Response): void {
  const base = getBaseCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, { ...base, httpOnly: true });
  res.clearCookie(CSRF_COOKIE_NAME, { ...base, httpOnly: false });
}

/**
 * Trích xuất access token theo cơ chế thống nhất:
 * - Ưu tiên header Authorization: Bearer (cho Postman / API client chuyên biệt).
 * - Nếu không có Bearer header thì đọc HttpOnly Cookie `travel_ai_auth` (cho ứng dụng Web).
 */
export function extractAccessToken(
  req: Request
): { token: string; transport: AuthTransport } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      return { token, transport: "bearer" };
    }
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[AUTH_COOKIE_NAME]?.trim();
  if (cookieToken) {
    return { token: cookieToken, transport: "cookie" };
  }

  return null;
}

