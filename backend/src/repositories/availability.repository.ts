import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export interface LockedOptionRow {
  option_id: string;
  option_code: string;
  option_name: string;
  option_is_active: boolean;
  unit_price_vnd: bigint | null;
  price_status: string;
  min_guests: number;
  max_guests: number | null;
  booking_rules: unknown;
  service_id: string;
  service_type: string;
  service_is_active: boolean;
}

export interface LockedAvailabilityRow {
  option_id: string;
  service_date: Date;
  capacity: number;
  reserved_count: number;
  is_simulated: boolean;
}

export async function findAvailabilityByDates(
  optionId: string,
  dates: string[]
) {
  const dateObjects = dates.map((d) => new Date(`${d}T00:00:00.000Z`));
  return prisma.availability.findMany({
    where: {
      optionId,
      serviceDate: { in: dateObjects },
    },
    orderBy: { serviceDate: "asc" },
  });
}

export async function lockOptionWithServiceTx(
  tx: Prisma.TransactionClient,
  optionId: string
): Promise<LockedOptionRow | null> {
  const rows = await tx.$queryRaw<LockedOptionRow[]>(Prisma.sql`
    SELECT
      o.id::text AS option_id,
      o.code AS option_code,
      o.name AS option_name,
      o.is_active AS option_is_active,
      o.unit_price_vnd,
      o.price_status,
      o.min_guests,
      o.max_guests,
      o.booking_rules,
      s.id::text AS service_id,
      s.type AS service_type,
      s.is_active AS service_is_active
    FROM service_options o
    INNER JOIN services s ON s.id = o.service_id
    WHERE o.id = ${optionId}::uuid
    FOR UPDATE OF o
  `);
  return rows[0] ?? null;
}

export async function lockAvailabilityRowsTx(
  tx: Prisma.TransactionClient,
  optionId: string,
  dates: string[]
): Promise<LockedAvailabilityRow[]> {
  return tx.$queryRaw<LockedAvailabilityRow[]>(Prisma.sql`
    SELECT
      option_id::text AS option_id,
      service_date,
      capacity,
      reserved_count,
      is_simulated
    FROM availability
    WHERE option_id = ${optionId}::uuid
      AND service_date = ANY(${dates}::date[])
    ORDER BY service_date ASC
    FOR UPDATE
  `);
}

export async function incrementReservedCountTx(
  tx: Prisma.TransactionClient,
  optionId: string,
  dates: string[],
  quantity: number
): Promise<number> {
  const updatedCount = await tx.$executeRaw(Prisma.sql`
    UPDATE availability
    SET reserved_count = reserved_count + ${quantity}
    WHERE option_id = ${optionId}::uuid
      AND service_date = ANY(${dates}::date[])
      AND reserved_count + ${quantity} <= capacity
  `);
  return Number(updatedCount);
}

export async function decrementReservedCountTx(
  tx: Prisma.TransactionClient,
  optionId: string,
  dates: string[],
  quantity: number
): Promise<number> {
  const updatedCount = await tx.$executeRaw(Prisma.sql`
    UPDATE availability
    SET reserved_count = reserved_count - ${quantity}
    WHERE option_id = ${optionId}::uuid
      AND service_date = ANY(${dates}::date[])
      AND reserved_count >= ${quantity}
  `);
  return Number(updatedCount);
}

export async function upsertAvailabilityRowTx(
  tx: Prisma.TransactionClient,
  params: {
    optionId: string;
    serviceDate: Date;
    capacity: number;
    isSimulated: boolean;
    note: string | null;
  }
) {
  return tx.availability.upsert({
    where: {
      optionId_serviceDate: {
        optionId: params.optionId,
        serviceDate: params.serviceDate,
      },
    },
    update: {
      capacity: params.capacity,
      isSimulated: params.isSimulated,
      note: params.note,
    },
    create: {
      optionId: params.optionId,
      serviceDate: params.serviceDate,
      capacity: params.capacity,
      reservedCount: 0,
      isSimulated: params.isSimulated,
      note: params.note,
    },
  });
}

