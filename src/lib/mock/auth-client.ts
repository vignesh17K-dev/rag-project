"use client";

import { MOCK_AUTH_COOKIE } from "@/lib/mock/user";

const MAX_AGE_DAYS = 7;

export function setMockLoggedIn(): void {
  const maxAge = MAX_AGE_DAYS * 24 * 60 * 60;
  document.cookie = `${MOCK_AUTH_COOKIE}=1; path=/; max-age=${maxAge}; samesite=lax`;
}

export function clearMockLoggedIn(): void {
  document.cookie = `${MOCK_AUTH_COOKIE}=; path=/; max-age=0; samesite=lax`;
}