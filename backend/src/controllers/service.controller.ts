import type { Request, Response } from "express";
import {
  getPublicServiceDetail,
  listPublicServices,
} from "../services/serviceCatalog.service";
import type { PublicServiceListQuery } from "../validators/service.validator";

export async function listServicesController(
  _req: Request,
  res: Response
): Promise<void> {
  const query = res.locals.validated.query as PublicServiceListQuery;
  const result = await listPublicServices(query);
  res.status(200).json(result);
}

export async function getServiceDetailController(
  _req: Request,
  res: Response
): Promise<void> {
  const { id } = res.locals.validated.params as { id: string };
  const detail = await getPublicServiceDetail(id);
  res.status(200).json({ data: detail });
}

