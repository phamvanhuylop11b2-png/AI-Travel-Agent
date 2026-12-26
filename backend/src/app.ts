import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { createCsrfProtection } from "./middlewares/csrf.middleware";
import {
  errorHandler,
  notFoundHandler,
} from "./middlewares/error.middleware";
import apiV1Routes from "./routes";

export function createApp() {
  const app = express();

  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-CSRF-Token",
        "X-Client-Type",
        "Idempotency-Key",
        "X-Booking-Session",
      ],
      exposedHeaders: ["X-Booking-Session", "Retry-After"],
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(createCsrfProtection(allowedOrigins));

  app.get("/", (_req, res) => {
    res.json({
      data: {
        name: "Travel AI Agent Backend API",
        version: "1.0.0",
        health: "/api/v1/health",
      },
    });
  });

  app.use("/api/v1", apiV1Routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
