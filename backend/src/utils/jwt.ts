import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";

export type UserRole = "CUSTOMER" | "ADMIN";

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  tokenVersion: number;
}

export interface SignAccessTokenInput {
  userId: string;
  email: string;
  role: UserRole;
  tokenVersion?: number;
}

const DEFAULT_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function parseDurationToMs(durationExpr: string): number {
  const trimmed = durationExpr.trim();
  const numericSeconds = Number(trimmed);
  if (Number.isFinite(numericSeconds) && numericSeconds > 0) {
    return Math.round(numericSeconds * 1000);
  }

  const match = /^(\d+)\s*(ms|s|m|h|d)$/i.exec(trimmed);
  if (!match) {
    return DEFAULT_TOKEN_TTL_MS;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] ?? 1000);
}

export function signAccessToken(
  payload: SignAccessTokenInput,
  expiresInOverride?: string
): string {
  const normalizedPayload: JwtPayload = {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    tokenVersion: payload.tokenVersion ?? 1,
  };
  const options: SignOptions = {
    expiresIn: (expiresInOverride ??
      env.JWT_EXPIRES_IN) as SignOptions["expiresIn"],
  };
  return jwt.sign(normalizedPayload, env.JWT_SECRET, options);
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}
