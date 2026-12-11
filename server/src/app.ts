import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import type { AppConfig } from "./config.js";
import { errorHandler } from "./middleware/errors.js";
import { assertTrustedOrigin } from "./middleware/origin.js";
import { createAuthRouter } from "./routes/auth.js";
import { createChatRouter } from "./routes/chat.js";
import { createDocumentRouter } from "./routes/document.js";
import { healthRouter } from "./routes/health.js";

export function createApp(config: AppConfig) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    cors({ origin: config.WEB_ORIGIN, credentials: true })
  );
  app.use(express.json({ limit: "64kb" }));
  app.use(cookieParser());
  //routes
  app.use("/api", healthRouter);
  //auth api routes
  app.use(
    "/api",
    assertTrustedOrigin(config.WEB_ORIGIN),
    createAuthRouter(config)
  );
  //document api routes
  app.use(
    "/api",
    assertTrustedOrigin(config.WEB_ORIGIN),
    createDocumentRouter(config)
  );
  //chat api routes
  app.use(
    "/api",
    assertTrustedOrigin(config.WEB_ORIGIN),
    createChatRouter(config)
  );

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use(errorHandler);
  return app;
}
