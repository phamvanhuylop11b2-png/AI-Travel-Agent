import { Router } from "express";
import {
  checkAvailabilityController,
  createBookingController,
  getBookingByIdController,
  lookupBookingByKeyController,
} from "../controllers/booking.controller";
import { optionalAuthenticate } from "../middlewares/auth.middleware";
import {
  bookingDetailRateLimiter,
  bookingLookupRateLimiter,
} from "../middlewares/rateLimit.middleware";
import { validate } from "../middlewares/validate.middleware";
import {
  availabilityCheckSchema,
  createBookingSchema,
  lookupBookingByKeySchema,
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

router.post(
  "/bookings/lookup-by-key",
  optionalAuthenticate,
  bookingLookupRateLimiter,
  validate(lookupBookingByKeySchema, "body"),
  lookupBookingByKeyController
);

router.get(
  "/bookings/:id",
  optionalAuthenticate,
  bookingDetailRateLimiter,
  validate(uuidParamSchema, "params"),
  getBookingByIdController
);

export default router;

