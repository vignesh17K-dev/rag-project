"use client";

import { UploadModal } from "@/components/docnest/UploadModal";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Document } from "@/lib/api/types";
import { documentsApi } from "@/lib/api/documents";
import { ApiError } from "@/lib/api/client";
import { isSelectableForChat } from "@/lib/docnest/chat-documents";
import { IconFileText, IconUpload } from "@tabler/icons-react";
import { useCallback, useEffect, useState } from "react";

type Props = {
  onClose: () => void;
  onConfirm: (documentIds: string[]) => Promise<void>;
  initialSelectedIds?: string[];
  onUploadFiles: (files: File[]) => Promise<string[]>;
};

function statusSublabel(doc: Document): string | null {
  if (doc.status === "ready") return "Upload complete";
  if (doc.status === "processing") return "Indexing…";
  return doc.error?.message ?? null;
}

export function ChatDocumentSelectModal({
  onClose,
  onConfirm,
  initialSelectedIds = [],
  onUploadFiles,
}: Props) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selected, setSelected] = useState(
    () => new Set(initialSelectedIds)
  );
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadDocs = useCallback(async () => {
    const res = await documentsApi.list_documents();
    setDocuments(res.documents);
    return res.documents;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadDocs();
      } catch (e) {
        if (active) {
          setError(
            e instanceof ApiError ? e.message : "Failed to load documents."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadDocs]);

  function toggle(id: string, doc: Document) {
    if (!isSelectableForChat(doc.status)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleUpload(files: File[]) {
    await onUploadFiles(files);
    setUploadOpen(false);
    let docs = await loadDocs();
    const started = Date.now();
    while (
      docs.some((d) => d.status === "processing") &&
      Date.now() - started < 60_000
    ) {
      await new Promise((r) => setTimeout(r, 1500));
      docs = await loadDocs();
    }
  }

  async function startChat() {
    if (selected.size === 0) return;
    setConfirming(true);
    setError(null);
    try {
      await onConfirm([...selected]);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not start chat.");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <>
      <Modal open title="Select documents" onClose={onClose}>
        <p className="-mt-2 mb-4 text-sm text-muted">
          Choose or upload the documents you want to chat with.
        </p>
        <Button
          type="button"
          variant="secondary"
          className="mb-4 w-full"
          onClick={() => setUploadOpen(true)}
        >
          <IconUpload className="h-4 w-4" stroke={1.75} />
          Upload document
        </Button>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted">Loading…</p>
        ) : documents.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">
            No documents yet. Upload one to continue.
          </p>
        ) : (
          <ul className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-sidebar-border p-1">
            {documents.map((doc) => {
              const selectable = isSelectableForChat(doc.status);
              const isSelected = selected.has(doc.id);
              return (
                <li key={doc.id}>
                  <div
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-disabled={!selectable}
                    tabIndex={selectable ? 0 : -1}
                    className={`flex items-center gap-3 rounded-md px-3 py-2.5 hover:bg-surface-hover ${
                      selectable
                        ? "cursor-pointer"
                        : "cursor-not-allowed opacity-70"
                    }`}
                    onClick={() => toggle(doc.id, doc)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle(doc.id, doc);
                      }
                    }}
                  >
                    <input
                      type="checkbox"
                      className="pointer-events-none h-4 w-4 rounded border-sidebar-border"
                      checked={isSelected}
                      disabled={!selectable}
                      readOnly
                      tabIndex={-1}
                    />
                    <IconFileText
                      className="h-5 w-5 shrink-0 text-primary"
                      stroke={1.75}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {doc.name}
                      </p>
                      <StatusBadge
                        status={doc.status}
                        sublabel={statusSublabel(doc)}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}

        <div className="mt-6 flex items-center justify-between gap-3">
          <span className="text-sm text-muted">
            {selected.size} selected
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={selected.size === 0}
              loading={confirming}
              onClick={startChat}
            >
              Use selected
            </Button>
          </div>
        </div>
      </Modal>

      {uploadOpen ? (
        <UploadModal
          open
          title="Upload document"
          mode="upload"
          onClose={() => setUploadOpen(false)}
          onUpload={handleUpload}
        />
      ) : null}
    </>
  );
}