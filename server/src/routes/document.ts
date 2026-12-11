import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import type { AppConfig } from "../config.js";
import { createDocumentController } from "../controller/documentcontroller.js";
import { ApiError } from "../middleware/errors.js";
import { createRequireSession } from "../middleware/requireSession.js";
import { createSupabaseStorage } from "../services/supabaseStorage.js";

function createUploadMiddleware(maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
  }).single("file");
}

export function createDocumentRouter(config: AppConfig): Router {
  const router = Router();
  const requireSession = createRequireSession(config);
  const storage = createSupabaseStorage(config);
  const controller = createDocumentController(config, storage);
  const upload = createUploadMiddleware(config.DOCUMENT_MAX_BYTES);

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many upload attempts. Try again later.",
      },
    },
  });

  router.use(requireSession);

  function handleUpload(
    req: Parameters<typeof upload>[0],
    res: Parameters<typeof upload>[1],
    next: Parameters<typeof upload>[2]
  ) {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          next(
            new ApiError(
              413,
              "FILE_TOO_LARGE",
              `Files must be at most ${Math.floor(config.DOCUMENT_MAX_BYTES / (1024 * 1024))} MB.`
            )
          );
          return;
        }
        next(
          new ApiError(400, "INVALID_FILE", err.message || "Invalid upload.")
        );
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  }

  router.route("/documents").get(controller.get_documents_list);
  router.route(
    "/documents",
  ).post(
    uploadLimiter,
    handleUpload,
    controller.upload_create
  );
  router.route("/documents_details/:id").get(controller.get_document_details);
  router.route("/documents_file/:id").get(controller.get_document_file);
  router.route(
    "/documents/:id/content"
  ).put(uploadLimiter,
    handleUpload,
    controller.upload_replace_document);
  router.route("/documents/:id").delete(controller.delete_document);

  return router;
}