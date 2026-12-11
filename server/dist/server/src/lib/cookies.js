import { SESSION_MAX_AGE_MS } from "../../../src/lib/server/mongo/session.js";
export function sessionCookieOptions(isProd) {
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE_MS,
    };
}
