import { httpClient } from "@/api/httpClient";

export type UserRole = "CUSTOMER" | "ADMIN";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponseData {
  expiresIn: string;
  user: AuthUser;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
  confirmPassword: string;
}

export interface RegisterResponseData {
  user: AuthUser;
  message: string;
}

export interface UpdateProfilePayload {
  fullName: string;
  phone: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface ChangePasswordResponseData {
  passwordChanged: boolean;
  requireRelogin: boolean;
  message: string;
}

export async function loginAccount(
  payload: LoginPayload
): Promise<LoginResponseData> {
  const res = await httpClient.post<{ data: LoginResponseData }>(
    "/auth/login",
    payload,
    {
      headers: {
        "X-Client-Type": "web",
      },
    }
  );
  return res.data.data;
}

export async function registerAccount(
  payload: RegisterPayload
): Promise<RegisterResponseData> {
  const res = await httpClient.post<{ data: RegisterResponseData }>(
    "/auth/register",
    payload
  );
  return res.data.data;
}

export async function logoutAccount(): Promise<void> {
  await httpClient.post("/auth/logout", undefined, {
    skipSessionExpiredHandler: true,
  } as Record<string, unknown>);
}

export async function fetchCurrentUser(
  signal?: AbortSignal,
  options?: { skipSessionExpiredHandler?: boolean }
): Promise<AuthUser> {
  const res = await httpClient.get<{ data: AuthUser }>("/auth/me", {
    signal,
    ...(options?.skipSessionExpiredHandler
      ? { skipSessionExpiredHandler: true }
      : {}),
  } as Record<string, unknown>);
  return res.data.data;
}

export async function updateProfile(
  payload: UpdateProfilePayload
): Promise<AuthUser> {
  const res = await httpClient.patch<{ data: AuthUser }>("/auth/me", payload);
  return res.data.data;
}

export async function changePassword(
  payload: ChangePasswordPayload
): Promise<ChangePasswordResponseData> {
  const res = await httpClient.post<{ data: ChangePasswordResponseData }>(
    "/auth/change-password",
    payload
  );
  return res.data.data;
}

