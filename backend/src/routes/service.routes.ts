import { Router } from "express";
import {
  getServiceDetailController,
  listServicesController,
} from "../controllers/service.controller";
import { validate } from "../middlewares/validate.middleware";
import {
  publicServiceListQuerySchema,
  uuidParamSchema,
} from "../validators/service.validator";

const router = Router();

router.get(
  "/",
  validate(publicServiceListQuerySchema, "query"),
  listServicesController
);
router.get(
  "/:id",
  validate(uuidParamSchema, "params"),
  getServiceDetailController
);

export default router;

