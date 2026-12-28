import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { logger } from "../lib/logger.js";

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function notFound(req: Request, res: Response) {
  const requestId = (req as Request & { requestId?: string }).requestId;
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Resource not found", ...(requestId ? { requestId } : {}) },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const requestId = (req as Request & { requestId?: string }).requestId;
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        ...(requestId ? { requestId } : {}),
      },
    });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: err.issues,
        ...(requestId ? { requestId } : {}),
      },
    });
  }
  logger.error(err);
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL",
      message: "Internal server error",
      ...(requestId ? { requestId } : {}),
    },
  });
}
