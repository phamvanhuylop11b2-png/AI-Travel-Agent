import type { NextFunction, Request, Response } from "express";
import { findUserAuthStateById } from "../repositories/user.repository";
import { AppError } from "../utils/appError";
import {
  clearAuthCookies,
  extractAccessToken,
  type AuthTransport,
} from "../utils/authCookie";
import {
  verifyAccessToken,
  type JwtPayload,
  type UserRole,
} from "../utils/jwt";

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
  authTransport?: AuthTransport;
}

async function resolveVerifiedSession(
  token: string
): Promise<JwtPayload | null> {
  let payload: JwtPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return null;
  }

  if (
    !payload.userId ||
    typeof payload.tokenVersion !== "number"
  ) {
    return null;
  }

  const user = await findUserAuthStateById(payload.userId);
  if (!user || !user.isActive || user.tokenVersion !== payload.tokenVersion) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    tokenVersion: user.tokenVersion,
  };
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const extracted = extractAccessToken(req);
  if (!extracted) {
    next(
      new AppError(401, "AUTH_REQUIRED", "Vui lòng đăng nhập để tiếp tục.")
    );
    return;
  }

  try {
    const verifiedUser = await resolveVerifiedSession(extracted.token);
    if (!verifiedUser) {
      if (extracted.transport === "cookie") {
        clearAuthCookies(res);
      }
      next(
        new AppError(
          401,
          "AUTH_REQUIRED",
          "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
        )
      );
      return;
    }

    req.user = verifiedUser;
    req.authTransport = extracted.transport;
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuthenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const extracted = extractAccessToken(req);
  if (!extracted) {
    next();
    return;
  }

  try {
    const verifiedUser = await resolveVerifiedSession(extracted.token);
    if (verifiedUser) {
      req.user = verifiedUser;
      req.authTransport = extracted.transport;
    }
  } catch {
    // Bỏ qua token lỗi với các route cho phép khách vãng lai
  }
  next();
}

/**
 * Dùng cho luồng tạo đơn đặt dịch vụ:
 * - Khách vãng lai (không gửi cookie/Bearer): đi tiếp bình thường (req.user = undefined).
 * - Người dùng có phiên đăng nhập nhưng cookie/token đã hết hạn hoặc bị thu hồi:
 *   xóa cookie chết và trả 401 AUTH_REQUIRED để không tự hạ cấp âm thầm thành đơn vãng lai.
 */
export async function authenticateIfPresent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const extracted = extractAccessToken(req);
  if (!extracted) {
    next();
    return;
  }

  try {
    const verifiedUser = await resolveVerifiedSession(extracted.token);
    if (!verifiedUser) {
      if (extracted.transport === "cookie") {
        clearAuthCookies(res);
      }
      next(
        new AppError(
          401,
          "AUTH_REQUIRED",
          "Phiên đăng nhập đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại (hoặc gửi lại yêu cầu để đặt với tư cách khách)."
        )
      );
      return;
    }

    req.user = verifiedUser;
    req.authTransport = extracted.transport;
    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      next(
        new AppError(401, "AUTH_REQUIRED", "Vui lòng đăng nhập để tiếp tục.")
      );
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "Bạn không có quyền thực hiện thao tác này."
        )
      );
      return;
    }

    next();
  };
}

export const requireRole = authorize;
