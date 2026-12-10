/**
 * Auth backend disabled — see `src/lib/mock/user.ts`.
 */

import { errorResponse } from "@/lib/server/http";

export async function POST() {
  return errorResponse("Auth API disabled. Use mock sign-up in the UI.", 501);
}