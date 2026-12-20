import type { Request, Response } from "express";
import { checkDatabaseConnection } from "../config/prisma";

export async function getHealthStatus(
  _req: Request,
  res: Response
): Promise<void> {
  let databaseStatus: "connected" | "disconnected" = "disconnected";

  try {
    await checkDatabaseConnection();
    databaseStatus = "connected";
  } catch {
    databaseStatus = "disconnected";
  }

  const statusCode = databaseStatus === "connected" ? 200 : 503;

  res.status(statusCode).json({
    data: {
      status: databaseStatus === "connected" ? "ok" : "degraded",
      service: "travel-ai-agent-backend",
      database: databaseStatus,
      timestamp: new Date().toISOString(),
    },
  });
}

