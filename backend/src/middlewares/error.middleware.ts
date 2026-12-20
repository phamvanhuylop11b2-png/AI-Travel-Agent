import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/appError";

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  next(
    new AppError(
      404,
      "NOT_FOUND",
      `Không tìm thấy đường dẫn: ${req.method} ${req.originalUrl}`
    )
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && "status" in err) {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Định dạng JSON gửi lên không hợp lệ.",
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "INVALID_INPUT",
        message: "Dữ liệu đầu vào không hợp lệ.",
        fields: err.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        error: {
          code: "DUPLICATE_RESOURCE",
          message: "Dữ liệu bị trùng lặp với bản ghi đã tồn tại.",
        },
      });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({
        error: {
          code: "NOT_FOUND",
          message: "Không tìm thấy bản ghi yêu cầu.",
        },
      });
      return;
    }
  }

  if (env.NODE_ENV !== "production") {
    console.error("[Unhandled Error]", err);
  }

  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau.",
    },
  });
}
