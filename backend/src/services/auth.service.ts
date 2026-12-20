import { env } from "../config/env";
import { findUserByEmail, findUserById } from "../repositories/user.repository";
import { AppError } from "../utils/appError";
import { signAccessToken, type UserRole } from "../utils/jwt";
import { comparePassword } from "../utils/password";
import type { LoginInput } from "../validators/auth.validator";

export async function loginWithEmailPassword(input: LoginInput) {
  const user = await findUserByEmail(input.email);
  if (!user) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Email hoặc mật khẩu không chính xác."
    );
  }

  const isPasswordMatch = await comparePassword(
    input.password,
    user.passwordHash
  );
  if (!isPasswordMatch) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Email hoặc mật khẩu không chính xác."
    );
  }

  const role = user.role as UserRole;
  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    role,
  });

  return {
    accessToken,
    tokenType: "Bearer",
    expiresIn: env.JWT_EXPIRES_IN,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role,
    },
  };
}

export async function getAuthenticatedProfile(userId: string) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(
      401,
      "AUTH_REQUIRED",
      "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa."
    );
  }
  return user;
}

