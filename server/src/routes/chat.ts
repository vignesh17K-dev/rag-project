import { Router } from "express";
import type { AppConfig } from "../config.js";
import { createChatController } from "../controller/chatcontroller.js";
import { createRequireSession } from "../middleware/requireSession.js";

export function createChatRouter(config: AppConfig): Router {
  const router = Router();
  const requireSession = createRequireSession(config);
  const controller = createChatController(config);

  router.use(requireSession);

  router.route("/chats").get(controller.list_chats).post(controller.create_chat);

  router.route("/chats/:chatId").delete(controller.delete_chat);

  router
    .route("/chats/:chatId/messages")
    .get(controller.get_chat_messages)
    .post(controller.post_chat_message);

  router
    .route("/chats/:chatId/selection")
    .put(controller.update_chat_selection);

  return router;
}