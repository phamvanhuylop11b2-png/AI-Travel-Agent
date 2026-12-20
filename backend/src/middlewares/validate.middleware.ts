import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/appError";

type ValidationTarget = "body" | "query" | "params";

/**
 * Middleware kiểm tra dữ liệu đầu vào bằng Zod.
 * Kết quả đã chuẩn hóa được lưu tại res.locals.validated[target] (và gán lại req.body nếu target = "body").
 */
export function validate<T>(
  schema: ZodType<T>,
  target: ValidationTarget = "body"
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const fields = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || target,
        message: issue.message,
      }));

      next(
        new AppError(
          400,
          "INVALID_INPUT",
          "Dữ liệu đầu vào không hợp lệ.",
          fields
        )
      );
      return;
    }

    if (target === "body") {
      req.body = result.data;
    }

    res.locals.validated = {
      ...(res.locals.validated ?? {}),
      [target]: result.data,
    };

    next();
  };
}

