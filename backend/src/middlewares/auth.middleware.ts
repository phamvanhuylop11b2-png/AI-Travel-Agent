import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/appError";
import {
  verifyAccessToken,
  type JwtPayload,
  type UserRole,
} from "../utils/jwt";

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

export function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(
      new AppError(401, "AUTH_REQUIRED", "Vui lòng đăng nhập để tiếp tục.")
    );
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    next(
      new AppError(
        401,
        "AUTH_REQUIRED",
        "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."
      )
    );
  }
}

export function optionalAuthenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next();
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    req.user = verifyAccessToken(token);
  } catch {
    // Bỏ qua token lỗi với các route cho phép khách vãng lai
  }
  next();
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
