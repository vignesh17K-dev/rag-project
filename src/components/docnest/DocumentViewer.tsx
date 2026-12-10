"use client";

import type { DocumentSummary } from "@/lib/api/types";
import { ApiError, apiClient } from "@/lib/api/client";
import { IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export function DocumentViewer({ documentId }: { documentId: string }) {
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);

  const fileUrl = `/api/documents/${documentId}/file`;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{ document: DocumentSummary }>(
          `/api/documents/${documentId}`
        );
        if (!active) return;
        setDoc(res.document);
        if (res.document.fileType === "TXT") {
          const fileRes = await fetch(fileUrl, { credentials: "include" });
          if (fileRes.ok) {
            setTextPreview(await fileRes.text());
          }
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
            {doc?.originalName ?? "Document"}
          </p>
          {doc ? (
            <p className="text-xs text-muted">
              {doc.fileType} · {(doc.size / 1024).toFixed(1)} KB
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
      ) : doc.fileType === "PDF" ? (
        <iframe
          title={doc.originalName}
          src={fileUrl}
          className="min-h-[calc(100vh-8rem)] w-full flex-1 border-0 bg-gray-100"
        />
      ) : (
        <pre className="m-6 max-h-[calc(100vh-8rem)] overflow-auto rounded-xl border border-sidebar-border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap lg:mx-10">
          {textPreview ?? "Loading text…"}
        </pre>
      )}
    </div>
  );
}