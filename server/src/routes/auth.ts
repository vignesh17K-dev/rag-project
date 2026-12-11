import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { AppConfig } from "../config.js";
import { createUserController } from "../controller/usercontroller.js";

export function createAuthRouter(config: AppConfig): Router {
  const router = Router();
  const userController = createUserController(config);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again later." },
  });

  router.route("/auth/me").get(userController.me);
  router.route("/auth/logout").post(userController.logout);
  router.route("/auth/signup").post(authLimiter, userController.signup);
  router.route("/auth/login").post(authLimiter, userController.login);

  return router;
}
