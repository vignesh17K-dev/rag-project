/**
 * Auth backend disabled — mock user flow uses `src/lib/mock/user.ts` and
 * client cookie helpers in `src/lib/mock/auth-client.ts`.
 *
 * Previous implementation: bcrypt login + HttpOnly session cookie.
 */

import { errorResponse } from "@/lib/server/http";

export async function POST() {
  return errorResponse("Auth API disabled. Use mock sign-in in the UI.", 501);
}