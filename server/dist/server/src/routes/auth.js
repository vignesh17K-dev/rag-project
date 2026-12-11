import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { createSession, destroySession, resolveUserFromSessionCookie, SESSION_COOKIE, } from "../../../src/lib/server/mongo/session.js";
import { normalizeEmail, UserModel, } from "../../../src/lib/server/mongo/models/User.js";
import { sessionCookieOptions } from "../lib/cookies.js";
import { HttpError } from "../middleware/errors.js";
import { signInSchema, signUpSchema, } from "../../../src/lib/validation/auth.js";
export function createAuthRouter(config) {
    const router = Router();
    const authLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 40,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: "Too many attempts. Try again later." },
    });
    router.use(authLimiter);
    router.get("/auth/me", async (req, res, next) => {
        try {
            const cookie = req.cookies?.[SESSION_COOKIE];
            const user = await resolveUserFromSessionCookie(cookie, config.SESSION_SECRET);
            if (!user) {
                res.status(401).json({ error: "Unauthorized" });
                return;
            }
            res.json({ user });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/auth/signup", async (req, res, next) => {
        try {
            const parsed = signUpSchema.safeParse(req.body);
            if (!parsed.success) {
                throw new HttpError(400, "Validation failed", parsed.error.flatten());
            }
            const { name, email, password } = parsed.data;
            const normalized = normalizeEmail(email);
            if (await UserModel.findOne({ email: normalized })) {
                throw new HttpError(409, "An account with this email already exists");
            }
            const passwordHash = await bcrypt.hash(password, 12);
            const user = await UserModel.create({
                name: name.trim(),
                email: normalized,
                passwordHash,
            });
            const session = await createSession(user, config.SESSION_SECRET);
            res
                .cookie(SESSION_COOKIE, session.cookieValue, sessionCookieOptions(config.NODE_ENV === "production"))
                .status(201)
                .json({
                user: {
                    id: user._id.toString(),
                    name: user.name,
                    email: user.email,
                },
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/auth/login", async (req, res, next) => {
        try {
            const parsed = signInSchema.safeParse(req.body);
            if (!parsed.success) {
                throw new HttpError(400, "Validation failed", parsed.error.flatten());
            }
            const normalized = normalizeEmail(parsed.data.email);
            const user = await UserModel.findOne({ email: normalized });
            const valid = user &&
                (await bcrypt.compare(parsed.data.password, user.passwordHash));
            if (!valid) {
                throw new HttpError(401, "Invalid email or password");
            }
            const session = await createSession(user, config.SESSION_SECRET);
            res
                .cookie(SESSION_COOKIE, session.cookieValue, sessionCookieOptions(config.NODE_ENV === "production"))
                .json({
                user: {
                    id: user._id.toString(),
                    name: user.name,
                    email: user.email,
                },
            });
        }
        catch (err) {
            next(err);
        }
    });
    router.post("/auth/logout", async (req, res, next) => {
        try {
            const cookie = req.cookies?.[SESSION_COOKIE];
            await destroySession(cookie, config.SESSION_SECRET);
            res
                .clearCookie(SESSION_COOKIE, {
                path: "/",
                sameSite: "lax",
                httpOnly: true,
                secure: config.NODE_ENV === "production",
            })
                .status(204)
                .send();
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
