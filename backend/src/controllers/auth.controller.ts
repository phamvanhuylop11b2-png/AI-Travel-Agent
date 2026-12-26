import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import {
  changeUserPassword,
  getAuthenticatedProfile,
  loginWithEmailPassword,
  logoutUser,
  registerCustomer,
  updateAuthenticatedProfile,
} from "../services/auth.service";
import {
  clearAuthCookies,
  ensureCsrfCookie,
  setAuthCookies,
} from "../utils/authCookie";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from "../validators/auth.validator";

export async function registerController(
  req: Request,
  res: Response
): Promise<void> {
  const payload = req.body as RegisterInput;
  const user = await registerCustomer(payload);
  res.status(201).json({
    data: {
      user,
      message: "Đăng ký tài khoản thành công. Vui lòng đăng nhập để tiếp tục.",
    },
  });
}

export async function loginController(
  req: Request,
  res: Response
): Promise<void> {
  const payload = req.body as LoginInput;
  const result = await loginWithEmailPassword(payload);

  // Thiết lập HttpOnly Cookie phiên đăng nhập + CSRF cookie cho ứng dụng web
  setAuthCookies(res, result.accessToken);

  const isWebClient =
    req.header("X-Client-Type")?.trim().toLowerCase() === "web";

  if (isWebClient) {
    res.status(200).json({
      data: {
        expiresIn: result.expiresIn,
        user: result.user,
      },
    });
    return;
  }

  res.status(200).json({ data: result });
}

export async function logoutController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  await logoutUser(req.user!.userId);
  clearAuthCookies(res);
  res.status(200).json({
    data: {
      loggedOut: true,
      message: "Đăng xuất thành công.",
    },
  });
}

export async function getMeController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const profile = await getAuthenticatedProfile(req.user!.userId);
  if (req.authTransport === "cookie") {
    ensureCsrfCookie(req, res);
  }
  res.status(200).json({ data: profile });
}

export async function updateMeController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const payload = req.body as UpdateProfileInput;
  const updated = await updateAuthenticatedProfile(req.user!.userId, payload);
  res.status(200).json({ data: updated });
}

export async function changePasswordController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const payload = req.body as ChangePasswordInput;
  await changeUserPassword(req.user!.userId, payload);
  clearAuthCookies(res);
  res.status(200).json({
    data: {
      passwordChanged: true,
      requireRelogin: true,
      message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại.",
    },
  });
}
