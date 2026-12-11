import { ApiError } from "../middleware/errors.js";

export function requireParam(
  value: string | string[] | undefined,
  name: string
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) {
    throw new ApiError(400, "INVALID_REQUEST", `Missing route parameter: ${name}`);
  }
  return raw;
}