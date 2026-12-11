"use client";

import type { Document } from "@/lib/api/types";
import { documentsApi } from "@/lib/api/documents";
import { ApiError } from "@/lib/api/client";
import { IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const TEXT_PREVIEW_TYPES = new Set(["txt", "md", "csv"]);

export function DocumentViewer({ documentId }: { documentId: string }) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);

  const fileUrl = documentsApi.fileUrl(documentId);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await documentsApi.get_document_details(documentId);
        if (!active) return;
        setDoc(res.document);
        if (TEXT_PREVIEW_TYPES.has(res.document.document_type)) {
          setTextPreview(await documentsApi.fetchFileText(documentId));
        }
      } catch (e) {
        if (!active) return;
        setError(
          e instanceof ApiError ? e.message : "Could not load document."
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [documentId, fileUrl]);

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center gap-4 border-b border-sidebar-border bg-card px-6 py-4 lg:px-10">
        <Link
          href="/documents"
          className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-foreground"
        >
          <IconArrowLeft className="h-4 w-4" stroke={1.75} />
          Documents
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {doc?.name ?? "Document"}
          </p>
          {doc ? (
            <p className="text-xs uppercase text-muted">
              {doc.document_type} · {(doc.size / 1024).toFixed(1)} KB
            </p>
          ) : null}
        </div>
        {doc?.status === "ready" ? (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-sm font-medium text-primary hover:underline"
          >
            Open in new tab
          </a>
        ) : null}
      </header>

      {error ? (
        <p className="px-6 py-8 text-sm text-danger lg:px-10">{error}</p>
      ) : !doc ? (
        <p className="px-6 py-8 text-sm text-muted lg:px-10">Loading…</p>
      ) : doc.status !== "ready" ? (
        <p className="px-6 py-8 text-sm text-muted lg:px-10">
          This document is not ready to view yet ({doc.status}).
        </p>
      ) : doc.document_type === "pdf" ? (
        <iframe
          title={doc.name}
          src={fileUrl}
          className="min-h-[calc(100vh-8rem)] w-full flex-1 border-0 bg-bubble-assistant"
        />
      ) : doc.document_type === "docx" ? (
        <p className="px-6 py-8 text-sm text-muted lg:px-10">
          DOCX preview is not available in the browser. Use{" "}
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary hover:underline"
          >
            Open in new tab
          </a>{" "}
          to download the file.
        </p>
      ) : (
        <pre className="m-6 max-h-[calc(100vh-8rem)] overflow-auto rounded-xl border border-sidebar-border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap lg:mx-10">
          {textPreview ?? "Loading text…"}
        </pre>
      )}
    </div>
  );
}
