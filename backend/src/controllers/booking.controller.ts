import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { checkAvailability } from "../services/availability.service";
import { createBooking } from "../services/booking.service";
import {
  getBookingById,
  listMyBookings,
  lookupBookingByKey,
} from "../services/bookingLookup.service";
import type {
  AvailabilityCheckInput,
  CreateBookingInput,
  LookupBookingByKeyInput,
  MyBookingListQuery,
} from "../validators/booking.validator";

export async function checkAvailabilityController(
  req: Request,
  res: Response
): Promise<void> {
  const result = await checkAvailability(req.body as AvailabilityCheckInput);
  res.status(200).json({ data: result });
}

export async function createBookingController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const idempotencyKeyHeader = req.header("Idempotency-Key");
  const bookingSessionHeader = req.header("X-Booking-Session");

  // Endpoint công khai luôn do Backend xác định nguồn source = MANUAL
  const { booking, replayed, bookingSessionId } = await createBooking(
    req.body as CreateBookingInput,
    {
      userId: req.user?.userId,
      source: "MANUAL",
      idempotencyKeyHeader,
      bookingSessionHeader,
    }
  );

  if (bookingSessionId) {
    res.setHeader("X-Booking-Session", bookingSessionId);
  }

  res.status(replayed ? 200 : 201).json({
    data: booking,
    meta: {
      idempotentReplay: replayed,
      ...(bookingSessionId ? { bookingSession: bookingSessionId } : {}),
    },
  });
}

export async function lookupBookingByKeyController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const bookingSessionHeader = req.header("X-Booking-Session");
  const result = await lookupBookingByKey(
    req.body as LookupBookingByKeyInput,
    {
      userId: req.user?.userId,
      userRole: req.user?.role,
      bookingSessionHeader,
    }
  );
  res.status(200).json({ data: result });
}

export async function listMyBookingsController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const query = res.locals.validated.query as MyBookingListQuery;
  const result = await listMyBookings(req.user!.userId, query);
  res.status(200).json({
    data: result.items,
    meta: result.meta,
  });
}

export async function getBookingByIdController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const booking = await getBookingById(id, {
    userId: req.user?.userId,
    userRole: req.user?.role,
    bookingSessionHeader: req.header("X-Booking-Session"),
  });
  res.status(200).json({ data: booking });
}
