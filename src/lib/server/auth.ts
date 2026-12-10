import type { UserPublic } from "@/lib/api/types";
import { MOCK_AUTH_COOKIE, MOCK_USER } from "@/lib/mock/user";
import { cookies } from "next/headers";

/**
 * Mock auth only — real session/signup routes are disabled under `src/app/api/auth/`.
 */

export async function getCurrentUser(): Promise<UserPublic | null> {
  const jar = await cookies();
  if (jar.get(MOCK_AUTH_COOKIE)?.value === "1") {
    return MOCK_USER;
  }
  return null;
}

/** Mock API handlers always run as the demo user. */
export function requireUserFromRequest(req: Request): UserPublic {
  void req;
  return MOCK_USER;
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