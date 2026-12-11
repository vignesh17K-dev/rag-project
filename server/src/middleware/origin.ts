import type { NextFunction, Request, Response } from "express";
import { HttpError } from "./errors.js";

export function assertTrustedOrigin(allowedOrigin: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (!origin || origin === allowedOrigin) {
      next();
      return;
    }
    next(new HttpError(403, "Forbidden"));
  };
}
