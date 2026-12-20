import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { checkAvailability } from "../services/availability.service";
import { createBooking, getBookingById } from "../services/booking.service";
import type {
  AvailabilityCheckInput,
  CreateBookingInput,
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
  const { booking, replayed } = await createBooking(
    req.body as CreateBookingInput,
    {
      userId: req.user?.userId,
      idempotencyKeyHeader,
    }
  );

  res.status(replayed ? 200 : 201).json({
    data: booking,
    meta: { idempotentReplay: replayed },
  });
}

export async function getBookingByIdController(
  _req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const booking = await getBookingById(id);
  res.status(200).json({ data: booking });
}
