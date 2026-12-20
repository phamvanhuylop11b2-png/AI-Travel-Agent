import { Router } from "express";
import {
  checkAvailabilityController,
  createBookingController,
  getBookingByIdController,
} from "../controllers/booking.controller";
import { optionalAuthenticate } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import {
  availabilityCheckSchema,
  createBookingSchema,
} from "../validators/booking.validator";
import { uuidParamSchema } from "../validators/service.validator";

const router = Router();

router.post(
  "/availability/check",
  validate(availabilityCheckSchema, "body"),
  checkAvailabilityController
);

router.post(
  "/bookings",
  optionalAuthenticate,
  validate(createBookingSchema, "body"),
  createBookingController
);

router.get(
  "/bookings/:id",
  validate(uuidParamSchema, "params"),
  getBookingByIdController
);

export default router;

