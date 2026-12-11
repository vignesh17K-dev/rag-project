import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import {
  signInSchema,
  signUpSchema,
} from "../../../src/lib/validation/auth.js";
import {
  normalizeEmail,
  UserModel,
} from "../../../src/lib/server/mongo/models/User.js";
import {
  createSession,
  destroySession,
  resolveUserFromSessionCookie,
  SESSION_COOKIE,
} from "../../../src/lib/server/mongo/session.js";
import type { AppConfig } from "../config.js";
import { sessionCookieOptions } from "../lib/cookies.js";
import { HttpError } from "../middleware/errors.js";

function toPublicUser(user: {
  _id: { toString(): string };
  name: string;
  email: string;
}) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
  };
}

export function createUserController(config: AppConfig) {
  const isProd = config.NODE_ENV === "production";

  async function me(req: Request, res: Response, next: NextFunction) {
    try {
      const cookie = req.cookies?.[SESSION_COOKIE] as string | undefined;
      const user = await resolveUserFromSessionCookie(
        cookie,
        config.SESSION_SECRET
      );
      if (!user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }

  async function signup(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = signUpSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(400, "Validation failed", parsed.error.flatten());
      }
      const { name, email, password } = parsed.data;
      const normalized = normalizeEmail(email);
      if (await UserModel.findOne({ email: normalized })) {
        throw new HttpError(409, "An account with this email already exists");
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const user = await UserModel.create({
        name: name.trim(),
        email: normalized,
        passwordHash,
      });

      const session = await createSession(user, config.SESSION_SECRET);
      res
        .cookie(
          SESSION_COOKIE,
          session.cookieValue,
          sessionCookieOptions(isProd)
        )
        .status(201)
        .json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  }

  async function login(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = signInSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(400, "Validation failed", parsed.error.flatten());
      }
      const normalized = normalizeEmail(parsed.data.email);
      const user = await UserModel.findOne({ email: normalized });
      const valid =
        user &&
        (await bcrypt.compare(parsed.data.password, user.passwordHash));
      if (!valid) {
        throw new HttpError(401, "Invalid email or password");
      }

      const session = await createSession(user, config.SESSION_SECRET);
      res
        .cookie(
          SESSION_COOKIE,
          session.cookieValue,
          sessionCookieOptions(isProd)
        )
        .json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  }

  async function logout(req: Request, res: Response, next: NextFunction) {
    try {
      const cookie = req.cookies?.[SESSION_COOKIE] as string | undefined;
      await destroySession(cookie, config.SESSION_SECRET);
      res
        .clearCookie(SESSION_COOKIE, {
          path: "/",
          sameSite: "lax",
          httpOnly: true,
          secure: isProd,
        })
        .status(204)
        .send();
    } catch (err) {
      next(err);
    }
  }

  return { me, signup, login, logout };
}