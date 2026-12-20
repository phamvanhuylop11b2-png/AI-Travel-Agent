import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import {
  getAuthenticatedProfile,
  loginWithEmailPassword,
} from "../services/auth.service";
import type { LoginInput } from "../validators/auth.validator";

export async function loginController(
  req: Request,
  res: Response
): Promise<void> {
  const payload = req.body as LoginInput;
  const result = await loginWithEmailPassword(payload);
  res.status(200).json({ data: result });
}

export async function getMeController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const profile = await getAuthenticatedProfile(req.user!.userId);
  res.status(200).json({ data: profile });
}

