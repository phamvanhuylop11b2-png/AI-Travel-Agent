import { Router } from "express";
import { getMeController, loginController } from "../controllers/auth.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { loginSchema } from "../validators/auth.validator";

const router = Router();

router.post("/login", validate(loginSchema, "body"), loginController);
router.get("/me", authenticate, getMeController);

export default router;

