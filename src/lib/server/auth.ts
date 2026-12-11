import type { AuthUserResponse, UserPublic } from "@/lib/api/types";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { connectDb } from "@/lib/server/mongo/connect";
import {
  resolveUserFromSessionCookie,
  SESSION_COOKIE,
} from "@/lib/server/mongo/session";

function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

async function resolveCurrentUserFromCookies(): Promise<UserPublic | null> {
  const secret = sessionSecret();
  const uri = process.env.MONGODB_URI;
  if (!secret || !uri) return null;

  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  if (!value) return null;

  // Mongoose reads the clock during connect; wait for the request first
  // so Cache Components prerender does not hit Date.now().
  await connection();
  await connectDb(uri);
  return resolveUserFromSessionCookie(value, secret);
}

export async function getCurrentUser(): Promise<UserPublic | null> {
  return resolveCurrentUserFromCookies();
}

/** Server Components: call Express `GET /api/auth/me` via Next (rewrite) or direct API URL. */
export async function getAuthMe(): Promise<UserPublic | null> {
  const jar = await cookies();
  const cookieHeader = jar
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  const origin =
    process.env.WEB_ORIGIN ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";

  const res = await fetch(`${origin}/api/auth/me`, {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }
  if (!res.ok) {
    return null;
  }

  const body = (await res.json()) as AuthUserResponse;
  return body.user;
}

export type UnauthorizedError = Error & { status: 401 };

export function unauthorized(): UnauthorizedError {
  const err = new Error("Unauthorized") as UnauthorizedError;
  err.name = "UnauthorizedError";
  err.status = 401;
  return err;
}

export function isUnauthorizedError(err: unknown): err is UnauthorizedError {
  return (
    err instanceof Error &&
    "status" in err &&
    (err as UnauthorizedError).status === 401
  );
}