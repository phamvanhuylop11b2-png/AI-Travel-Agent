import type { UserRole } from "@/api/authApi";
import { ROUTES } from "@/constants/appConfig";

const AUTH_EXCLUDED_PATHS = new Set<string>([ROUTES.LOGIN, ROUTES.REGISTER]);

/**
 * Chỉ chấp nhận đường dẫn nội bộ an toàn (bắt đầu bằng '/', không phải '//' và không trỏ ra ngoài).
 */
export function sanitizeInternalRedirectPath(
  candidate: unknown
): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (/[\r\n\\]/.test(trimmed)) return null;

  const pathnameOnly = trimmed.split(/[?#]/)[0];
  if (AUTH_EXCLUDED_PATHS.has(pathnameOnly)) {
    return null;
  }
  return trimmed;
}

export function resolvePostLoginDestination(
  role: UserRole,
  requestedFrom: unknown
): string {
  if (role === "ADMIN") {
    return ROUTES.ADMIN;
  }

  const safePath = sanitizeInternalRedirectPath(requestedFrom);
  if (!safePath) {
    return ROUTES.HOME;
  }

  const pathnameOnly = safePath.split(/[?#]/)[0];
  if (pathnameOnly === ROUTES.ADMIN || pathnameOnly.startsWith(`${ROUTES.ADMIN}/`)) {
    return ROUTES.HOME;
  }

  return safePath;
}

