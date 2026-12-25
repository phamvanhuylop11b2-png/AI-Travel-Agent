import type { Request, Response } from "express";
import { listAdminBookings } from "../services/booking.service";
import { cancelAdminBooking } from "../services/bookingCancellation.service";
import {
  createAdminOption,
  createAdminService,
  listAdminServices,
  updateAdminOption,
  updateAdminService,
  upsertAdminAvailability,
} from "../services/serviceCatalog.service";
import type { AdminBookingListQuery } from "../validators/booking.validator";
import type {
  AdminServiceListQuery,
  CreateOptionInput,
  CreateServiceInput,
  UpdateOptionInput,
  UpdateServiceInput,
  UpsertAvailabilityInput,
} from "../validators/service.validator";

export async function listAdminServicesController(
  _req: Request,
  res: Response
): Promise<void> {
  const query = res.locals.validated.query as AdminServiceListQuery;
  const result = await listAdminServices(query);
  res.status(200).json(result);
}

export async function createAdminServiceController(
  req: Request,
  res: Response
): Promise<void> {
  const created = await createAdminService(req.body as CreateServiceInput);
  res.status(201).json({ data: created });
}

export async function updateAdminServiceController(
  req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const updated = await updateAdminService(id, req.body as UpdateServiceInput);
  res.status(200).json({ data: updated });
}

export async function createAdminOptionController(
  req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const created = await createAdminOption(id, req.body as CreateOptionInput);
  res.status(201).json({ data: created });
}

export async function updateAdminOptionController(
  req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const updated = await updateAdminOption(id, req.body as UpdateOptionInput);
  res.status(200).json({ data: updated });
}

export async function upsertAdminAvailabilityController(
  req: Request,
  res: Response
): Promise<void> {
  const { id, date } = res.locals.validated.params as {
    id: string;
    date: string;
  };
  const saved = await upsertAdminAvailability(
    id,
    date,
    req.body as UpsertAvailabilityInput
  );
  res.status(200).json({ data: saved });
}

export async function listAdminBookingsController(
  _req: Request,
  res: Response
): Promise<void> {
  const query = res.locals.validated.query as AdminBookingListQuery;
  const result = await listAdminBookings(query);
  res.status(200).json(result);
}

export async function cancelAdminBookingController(
  _req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const result = await cancelAdminBooking(id);
  res.status(200).json({
    data: result.booking,
    meta: {
      restoredDates: result.restoredDates,
      restoredQuantity: result.restoredQuantity,
    },
  });
}

