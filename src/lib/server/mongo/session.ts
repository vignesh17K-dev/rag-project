import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { UserDocument } from "./models/User";
import { SessionModel } from "./models/Session";
import { toUserPublic } from "./models/User";

export const SESSION_COOKIE = "docnest_session";
export const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export type UserPublic = ReturnType<typeof toUserPublic>;

function signToken(token: string, secret: string): string {
  const sig = createHmac("sha256", secret).update(token).digest("base64url");
  return `${token}.${sig}`;
}

function verifySigned(value: string, secret: string): string | null {
  const idx = value.lastIndexOf(".");
  if (idx <= 0) return null;
  const token = value.slice(0, idx);
  const sig = value.slice(idx + 1);
  const expected = createHmac("sha256", secret)
    .update(token)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return token;
}

export async function createSession(
  user: UserDocument,
  secret: string
): Promise<{ cookieValue: string; expiresAt: Date }> {
  await SessionModel.deleteMany({ userId: user._id });

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);
  await SessionModel.create({ token, userId: user._id, expiresAt });

  return { cookieValue: signToken(token, secret), expiresAt };
}

export async function destroySession(
  signedCookie: string | undefined,
  secret: string
) {
  if (!signedCookie) return;
  const token = verifySigned(signedCookie, secret);
  if (!token) return;
  await SessionModel.deleteOne({ token });
}

export async function resolveUserFromSessionCookie(
  signedCookie: string | undefined,
  secret: string
): Promise<UserPublic | null> {
  if (!signedCookie) return null;
  const token = verifySigned(signedCookie, secret);
  if (!token) return null;

  const session = await SessionModel.findOne({ token }).populate<{
    userId: UserDocument;
  }>("userId");
  if (!session || session.expiresAt.getTime() <= Date.now()) {
    if (session) await SessionModel.deleteOne({ _id: session._id });
    return null;
  }

  const user = session.userId;
  if (!user || typeof user === "string") return null;
  return toUserPublic(user);
}
