import { readFileSync } from "node:fs";
import path from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { OptionScheduleTarget } from "./availabilityBuilder";

export interface SeedOptionInput {
  code: string;
  name: string;
  unitPriceVnd: number | null;
  priceStatus: "VERIFIED" | "REFERENCE" | "UNVERIFIED";
  priceNote: string | null;
  sourceUrl: string | null;
  minGuests?: number;
  maxGuests?: number | null;
  bookingRules?: Record<string, unknown> | null;
  isActive: boolean;
}

export interface SeedServiceInput {
  code: string;
  type: "HOTEL" | "TOUR";
  name: string;
  area: string;
  address: string | null;
  addressNote: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  latitude: number | null;
  longitude: number | null;
  coordinatesVerified: boolean;
  amenities?: string[];
  destinations?: string[];
  durationDays?: number;
  itinerary?: Array<{ time: string; activity: string }>;
  conditions?: string;
  description: string | null;
  imageUrl: string | null;
  imageAttribution: Record<string, unknown> | null;
  sourceUrls: Array<{ label: string; url: string }>;
  isActive: boolean;
  options: SeedOptionInput[];
}

export interface CatalogFile {
  hotels: SeedServiceInput[];
  tours: SeedServiceInput[];
}

export function readCatalogFile(): CatalogFile {
  const fullPath = path.resolve(__dirname, "data/thaiNguyenCatalog.json");
  return JSON.parse(readFileSync(fullPath, "utf8")) as CatalogFile;
}

export async function upsertCatalogServices(
  prisma: PrismaClient,
  services: SeedServiceInput[]
): Promise<OptionScheduleTarget[]> {
  const targets: OptionScheduleTarget[] = [];

  for (const svc of services) {
    const serviceData = {
      type: svc.type,
      name: svc.name,
      area: svc.area,
      address: svc.address,
      addressNote: svc.addressNote,
      contactPhone: svc.contactPhone,
      contactEmail: svc.contactEmail,
      latitude: svc.latitude,
      longitude: svc.longitude,
      coordinatesVerified: svc.coordinatesVerified,
      description: svc.description,
      amenities: svc.amenities ?? Prisma.DbNull,
      destinations: svc.destinations ?? Prisma.DbNull,
      durationDays: svc.durationDays ?? null,
      itinerary: svc.itinerary ?? Prisma.DbNull,
      conditions: svc.conditions ?? null,
      imageUrl: svc.imageUrl,
      imageAttribution: (svc.imageAttribution ?? Prisma.DbNull) as Prisma.InputJsonValue,
      sourceUrls: svc.sourceUrls as Prisma.InputJsonValue,
      isActive: svc.isActive,
    };

    const savedService = await prisma.service.upsert({
      where: { code: svc.code },
      update: serviceData,
      create: { code: svc.code, ...serviceData },
    });

    for (const opt of svc.options) {
      const optionData = {
        serviceId: savedService.id,
        name: opt.name,
        unitPriceVnd: opt.unitPriceVnd === null ? null : BigInt(opt.unitPriceVnd),
        priceStatus: opt.priceStatus,
        priceNote: opt.priceNote,
        sourceUrl: opt.sourceUrl,
        minGuests: opt.minGuests ?? 1,
        maxGuests: opt.maxGuests ?? null,
        bookingRules: (opt.bookingRules ?? Prisma.DbNull) as Prisma.InputJsonValue,
        isActive: opt.isActive,
      };

      const savedOption = await prisma.serviceOption.upsert({
        where: { code: opt.code },
        update: optionData,
        create: { code: opt.code, ...optionData },
      });

      targets.push({
        id: savedOption.id,
        code: opt.code,
        serviceType: svc.type,
      });
    }
  }

  return targets;
}

