import type { UserPublic } from "@/lib/api/types";

/** Stand-in user while auth API / session layer is disabled. */
export const MOCK_USER: UserPublic = {
  id: "mock-user-1",
  name: "Demo User",
  email: "demo@docnest.local",
};

export const MOCK_AUTH_COOKIE = "docnest_mock_auth";