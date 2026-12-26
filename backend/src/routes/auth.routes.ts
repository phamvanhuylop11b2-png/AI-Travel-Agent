import { Router } from "express";
import {
  changePasswordController,
  getMeController,
  loginController,
  logoutController,
  registerController,
  updateMeController,
} from "../controllers/auth.controller";
import { authenticate } from "../middlewares/auth.middleware";
import {
  authLoginRateLimiter,
  authPasswordChangeRateLimiter,
  authRegisterRateLimiter,
} from "../middlewares/rateLimit.middleware";
import { validate } from "../middlewares/validate.middleware";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "../validators/auth.validator";

const router = Router();

router.post(
  "/register",
  authRegisterRateLimiter,
  validate(registerSchema, "body"),
  registerController
);

router.post(
  "/login",
  authLoginRateLimiter,
  validate(loginSchema, "body"),
  loginController
);

router.post("/logout", authenticate, logoutController);

router.get("/me", authenticate, getMeController);

router.patch(
  "/me",
  authenticate,
  validate(updateProfileSchema, "body"),
  updateMeController
);

router.post(
  "/change-password",
  authenticate,
  authPasswordChangeRateLimiter,
  validate(changePasswordSchema, "body"),
  changePasswordController
);

export default router;
