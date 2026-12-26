import { Router } from "express";
import {
  checkAvailabilityController,
  createBookingController,
  getBookingByIdController,
  listMyBookingsController,
  lookupBookingByKeyController,
} from "../controllers/booking.controller";
import {
  authenticate,
  authenticateIfPresent,
  optionalAuthenticate,
} from "../middlewares/auth.middleware";
import {
  bookingDetailRateLimiter,
  bookingLookupRateLimiter,
} from "../middlewares/rateLimit.middleware";
import { validate } from "../middlewares/validate.middleware";
import {
  availabilityCheckSchema,
  createBookingSchema,
  lookupBookingByKeySchema,
  myBookingListQuerySchema,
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
  authenticateIfPresent,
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

// Route tĩnh /bookings/my phải khai báo TRƯỚC route động /bookings/:id
router.get(
  "/bookings/my",
  authenticate,
  validate(myBookingListQuerySchema, "query"),
  listMyBookingsController
);

router.get(
  "/bookings/:id",
  optionalAuthenticate,
  bookingDetailRateLimiter,
  validate(uuidParamSchema, "params"),
  getBookingByIdController
);

export default router;
