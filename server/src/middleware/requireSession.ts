import type { NextFunction, Request, Response } from "express";
import {
  resolveUserFromSessionCookie,
  SESSION_COOKIE,
  type UserPublic,
} from "../../../src/lib/server/mongo/session.js";
import type { AppConfig } from "../config.js";
import { ApiError } from "./errors.js";

declare global {
  namespace Express {
    interface Request {
      user?: UserPublic;
    }
  }
}

export function createRequireSession(config: AppConfig) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const cookie = req.cookies?.[SESSION_COOKIE] as string | undefined;
      const user = await resolveUserFromSessionCookie(
        cookie,
        config.SESSION_SECRET
      );
      if (!user) {
        throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}