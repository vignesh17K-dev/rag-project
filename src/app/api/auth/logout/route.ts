/**
 * Auth backend disabled — logout clears `docnest_mock_auth` cookie in the client.
 */

import { errorResponse } from "@/lib/server/http";

export async function POST() {
  return errorResponse("Auth API disabled. Use logout in the sidebar.", 501);
}