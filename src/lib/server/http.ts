import { NextResponse } from "next/server";
import { isUnauthorizedError } from "./auth";
import { FileValidationError } from "./documents";

export function json<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function errorResponse(
  message: string,
  status: number,
  details?: unknown
): NextResponse {
  return NextResponse.json({ error: message, details }, { status });
}

export function handleRouteError(err: unknown): NextResponse {
  if (isUnauthorizedError(err)) {
    return errorResponse(err.message, err.status);
  }
  if (err instanceof FileValidationError) {
    return errorResponse(err.message, err.status);
  }
  if (err instanceof Error && "status" in err && typeof err.status === "number") {
    return errorResponse(err.message, err.status);
  }
  console.error(err);
  return errorResponse("Internal server error", 500);
}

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