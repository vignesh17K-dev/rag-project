/**
 * Auth backend disabled — server layouts call `getCurrentUser()` from `src/lib/server/auth.ts`.
 */

import { getCurrentUser } from "@/lib/server/auth";
import { errorResponse, json } from "@/lib/server/http";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return errorResponse("Unauthorized", 401);
  }
  return json({ user });
}