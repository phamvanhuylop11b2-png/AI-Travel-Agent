import { Router } from "express";
import {
  cancelAdminBookingController,
  createAdminOptionController,
  createAdminServiceController,
  listAdminBookingsController,
  listAdminServicesController,
  updateAdminOptionController,
  updateAdminServiceController,
  upsertAdminAvailabilityController,
} from "../controllers/adminService.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { adminBookingListQuerySchema } from "../validators/booking.validator";
import {
  adminServiceListQuerySchema,
  createOptionSchema,
  createServiceSchema,
  optionDateParamSchema,
  updateOptionSchema,
  updateServiceSchema,
  upsertAvailabilitySchema,
  uuidParamSchema,
} from "../validators/service.validator";

const router = Router();

// Mọi route /api/v1/admin/* bắt buộc đăng nhập và có quyền ADMIN
router.use(authenticate, authorize("ADMIN"));

router.get(
  "/services",
  validate(adminServiceListQuerySchema, "query"),
  listAdminServicesController
);

router.post(
  "/services",
  validate(createServiceSchema, "body"),
  createAdminServiceController
);

router.patch(
  "/services/:id",
  validate(uuidParamSchema, "params"),
  validate(updateServiceSchema, "body"),
  updateAdminServiceController
);

router.post(
  "/services/:id/options",
  validate(uuidParamSchema, "params"),
  validate(createOptionSchema, "body"),
  createAdminOptionController
);

router.patch(
  "/options/:id",
  validate(uuidParamSchema, "params"),
  validate(updateOptionSchema, "body"),
  updateAdminOptionController
);

router.put(
  "/options/:id/availability/:date",
  validate(optionDateParamSchema, "params"),
  validate(upsertAvailabilitySchema, "body"),
  upsertAdminAvailabilityController
);

router.get(
  "/bookings",
  validate(adminBookingListQuerySchema, "query"),
  listAdminBookingsController
);

router.post(
  "/bookings/:id/cancel",
  validate(uuidParamSchema, "params"),
  cancelAdminBookingController
);

export default router;

