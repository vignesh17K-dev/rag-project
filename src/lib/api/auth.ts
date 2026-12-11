/**
 * Frontend → backend auth (Express via same-origin `/api` + Next rewrite).
 * Uses HttpOnly session cookies (`credentials: "include"` in apiClient).
 */
import { apiClient } from "@/lib/api/client";
import type { AuthUserResponse } from "@/lib/api/types";
import type { SignInInput, SignUpInput } from "@/lib/validation/auth";

export const authApi = {
  login: (body: SignInInput) =>
    apiClient.post<AuthUserResponse>("/api/auth/login", body),

  signup: (body: SignUpInput) =>
    apiClient.post<AuthUserResponse>("/api/auth/signup", body),

  logout: () => apiClient.post<void>("/api/auth/logout"),

  me: () => apiClient.get<AuthUserResponse>("/api/auth/me"),
};