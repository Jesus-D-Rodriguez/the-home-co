import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError, type ZodTypeAny } from "zod";
import { ApiError } from "../utils/errors.js";

type Source = "body" | "query" | "params";

export function validate<T extends ZodTypeAny>(
  schema: T,
  source: Source = "body",
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      next(
        new ApiError(
          400,
          "VALIDATION_ERROR",
          "Please check the highlighted fields and try again.",
          details,
        ),
      );
      return;
    }
    req.validated = result.data;
    if (source !== "query") {
      (req as unknown as Record<Source, unknown>)[source] = result.data;
    }
    next();
  };
}

export function zodDetails(error: ZodError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}
