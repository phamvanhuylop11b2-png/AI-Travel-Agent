import { Prisma } from "@prisma/client";
import { env } from "../config/env";
import {
  createCustomerUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordById,
  incrementUserTokenVersion,
  updatePasswordAndInvalidateSessions,
  updateUserProfile,
} from "../repositories/user.repository";
import { AppError } from "../utils/appError";
import { signAccessToken, type UserRole } from "../utils/jwt";
import {
  comparePassword,
  hashPassword,
  runDummyPasswordCheck,
} from "../utils/password";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from "../validators/auth.validator";

export interface PublicUserDto {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function serializeUserProfile(user: {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PublicUserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role as UserRole,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export async function registerCustomer(
  input: RegisterInput
): Promise<PublicUserDto> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw new AppError(
      409,
      "EMAIL_ALREADY_EXISTS",
      "Địa chỉ email này đã được đăng ký. Vui lòng sử dụng email khác hoặc đăng nhập.",
      [{ field: "email", message: "Email đã tồn tại trong hệ thống." }]
    );
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const created = await createCustomerUser({
      fullName: input.fullName,
      email: normalizedEmail,
      phone: input.phone ?? null,
      passwordHash,
    });
    return serializeUserProfile(created);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "Địa chỉ email này đã được đăng ký. Vui lòng sử dụng email khác hoặc đăng nhập.",
        [{ field: "email", message: "Email đã tồn tại trong hệ thống." }]
      );
    }
    throw error;
  }
}

export async function loginWithEmailPassword(input: LoginInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await findUserByEmail(normalizedEmail);

  if (!user) {
    await runDummyPasswordCheck(input.password);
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

  if (!user.isActive) {
    throw new AppError(
      403,
      "ACCOUNT_DISABLED",
      "Tài khoản của bạn hiện đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên."
    );
  }

  const role = user.role as UserRole;
  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    role,
    tokenVersion: user.tokenVersion,
  });

  return {
    accessToken,
    tokenType: "Bearer" as const,
    expiresIn: env.JWT_EXPIRES_IN,
    user: serializeUserProfile(user),
  };
}

export async function logoutUser(userId: string): Promise<void> {
  await incrementUserTokenVersion(userId);
}

export async function getAuthenticatedProfile(
  userId: string
): Promise<PublicUserDto> {
  const user = await findUserById(userId);
  if (!user || !user.isActive) {
    throw new AppError(
      401,
      "AUTH_REQUIRED",
      "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa."
    );
  }
  return serializeUserProfile(user);
}

export async function updateAuthenticatedProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<PublicUserDto> {
  const existing = await findUserById(userId);
  if (!existing || !existing.isActive) {
    throw new AppError(
      401,
      "AUTH_REQUIRED",
      "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa."
    );
  }

  const updated = await updateUserProfile(userId, {
    fullName: input.fullName,
    phone: input.phone,
  });
  return serializeUserProfile(updated);
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput
): Promise<void> {
  const user = await findUserWithPasswordById(userId);
  if (!user || !user.isActive) {
    throw new AppError(
      401,
      "AUTH_REQUIRED",
      "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa."
    );
  }

  const isCurrentValid = await comparePassword(
    input.currentPassword,
    user.passwordHash
  );
  if (!isCurrentValid) {
    throw new AppError(
      401,
      "INVALID_CURRENT_PASSWORD",
      "Mật khẩu hiện tại không chính xác.",
      [{ field: "currentPassword", message: "Mật khẩu hiện tại không đúng." }]
    );
  }

  const newHash = await hashPassword(input.newPassword);
  await updatePasswordAndInvalidateSessions(userId, newHash);
}
