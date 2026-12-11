import type { Express } from "express";
import { ApiError } from "../middleware/errors.js";

export type DocumentType = "pdf" | "txt" | "md" | "csv" | "docx";

export type ParsedUpload = {
  buffer: Buffer;
  originalName: string;
  documentType: DocumentType;
  mimeType: string;
  size: number;
};

const PDF_MIME = "application/pdf";
const TXT_MIME = "text/plain";
const MD_MIME = "text/markdown";
const CSV_MIME = "text/csv";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const SUPPORTED_MESSAGE =
  "Only PDF, TXT, MD, CSV, and DOCX files are supported.";

function basenameSafe(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "").trim();
  return base || "document";
}

function assertNoNullBytes(buf: Buffer): void {
  if (buf.includes(0)) {
    throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", SUPPORTED_MESSAGE);
  }
}

export function parseAndValidateUpload(
  file: Express.Multer.File | undefined,
  maxBytes: number
): ParsedUpload {
  if (!file || !file.buffer?.length) {
    throw new ApiError(400, "FILE_REQUIRED", "A file upload is required.");
  }

  if (file.size > maxBytes) {
    throw new ApiError(
      413,
      "FILE_TOO_LARGE",
      `Files must be at most ${Math.floor(maxBytes / (1024 * 1024))} MB.`
    );
  }

  const originalName = basenameSafe(file.originalname);
  const ext = originalName.toLowerCase().split(".").pop() ?? "";
  const buf = file.buffer;

  if (ext === "pdf" || file.mimetype === PDF_MIME) {
    if (!buf.subarray(0, 5).toString("utf8").startsWith("%PDF-")) {
      throw new ApiError(
        400,
        "INVALID_FILE",
        "The file does not appear to be a valid PDF."
      );
    }
    return {
      buffer: buf,
      originalName,
      documentType: "pdf",
      mimeType: PDF_MIME,
      size: file.size,
    };
  }

  if (ext === "txt" || file.mimetype === TXT_MIME) {
    assertNoNullBytes(buf);
    return {
      buffer: buf,
      originalName,
      documentType: "txt",
      mimeType: TXT_MIME,
      size: file.size,
    };
  }

  if (ext === "md" || file.mimetype === MD_MIME) {
    assertNoNullBytes(buf);
    return {
      buffer: buf,
      originalName,
      documentType: "md",
      mimeType: MD_MIME,
      size: file.size,
    };
  }

  if (ext === "csv" || file.mimetype === CSV_MIME) {
    assertNoNullBytes(buf);
    return {
      buffer: buf,
      originalName,
      documentType: "csv",
      mimeType: CSV_MIME,
      size: file.size,
    };
  }

  if (ext === "docx" || file.mimetype === DOCX_MIME) {
    return {
      buffer: buf,
      originalName,
      documentType: "docx",
      mimeType: DOCX_MIME,
      size: file.size,
    };
  }

  throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", SUPPORTED_MESSAGE);
}
