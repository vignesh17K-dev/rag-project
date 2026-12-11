"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_MAX_AGE_MS = exports.SESSION_COOKIE = void 0;
exports.createSession = createSession;
exports.destroySession = destroySession;
exports.resolveUserFromSessionCookie = resolveUserFromSessionCookie;
const node_crypto_1 = require("node:crypto");
const Session_1 = require("./models/Session");
const User_1 = require("./models/User");
exports.SESSION_COOKIE = "docnest_session";
exports.SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
function signToken(token, secret) {
    const sig = (0, node_crypto_1.createHmac)("sha256", secret).update(token).digest("base64url");
    return `${token}.${sig}`;
}
function verifySigned(value, secret) {
    const idx = value.lastIndexOf(".");
    if (idx <= 0)
        return null;
    const token = value.slice(0, idx);
    const sig = value.slice(idx + 1);
    const expected = (0, node_crypto_1.createHmac)("sha256", secret)
        .update(token)
        .digest("base64url");
    try {
        const a = Buffer.from(sig);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !(0, node_crypto_1.timingSafeEqual)(a, b))
            return null;
    }
    catch {
        return null;
    }
    return token;
}
async function createSession(user, secret) {
    await Session_1.SessionModel.deleteMany({ userId: user._id });
    const token = (0, node_crypto_1.randomBytes)(32).toString("base64url");
    const expiresAt = new Date(Date.now() + exports.SESSION_MAX_AGE_MS);
    await Session_1.SessionModel.create({ token, userId: user._id, expiresAt });
    return { cookieValue: signToken(token, secret), expiresAt };
}
async function destroySession(signedCookie, secret) {
    if (!signedCookie)
        return;
    const token = verifySigned(signedCookie, secret);
    if (!token)
        return;
    await Session_1.SessionModel.deleteOne({ token });
}
async function resolveUserFromSessionCookie(signedCookie, secret) {
    if (!signedCookie)
        return null;
    const token = verifySigned(signedCookie, secret);
    if (!token)
        return null;
    const session = await Session_1.SessionModel.findOne({ token }).populate("userId");
    if (!session || session.expiresAt.getTime() <= Date.now()) {
        if (session)
            await Session_1.SessionModel.deleteOne({ _id: session._id });
        return null;
    }
    const user = session.userId;
    if (!user || typeof user === "string")
        return null;
    return (0, User_1.toUserPublic)(user);
}
