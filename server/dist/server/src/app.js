import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { errorHandler } from "./middleware/errors.js";
import { assertTrustedOrigin } from "./middleware/origin.js";
import { createAuthRouter } from "./routes/auth.js";
import { healthRouter } from "./routes/health.js";
export function createApp(config) {
    const app = express();
    app.set("trust proxy", 1);
    app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
    app.use(express.json({ limit: "64kb" }));
    app.use(cookieParser());
    app.use("/api", healthRouter);
    app.use("/api", assertTrustedOrigin(config.WEB_ORIGIN), createAuthRouter(config));
    app.use(errorHandler);
    return app;
}
