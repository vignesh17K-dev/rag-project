import type { NextFunction, Request, Response } from "express";

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

function isMongooseValidationError(
  err: unknown
): err is { message: string; errors?: Record<string, { message?: string }> } {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name: string }).name === "ValidationError"
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  if (isMongooseValidationError(err)) {
    res.status(400).json({ error: err.message, details: err.errors });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}
