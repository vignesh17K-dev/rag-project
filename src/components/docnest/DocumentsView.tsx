"use client";

import { UploadModal } from "@/components/docnest/UploadModal";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { DocumentSummary } from "@/lib/api/types";
import { ApiError, apiClient } from "@/lib/api/client";
import {
  IconDotsVertical,
  IconFileText,
  IconMessage,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function processingLabel(doc: DocumentSummary): string | null {
  if (doc.status === "processing" || doc.status === "updating") {
    if (doc.processingStage === "extracting") return "Extracting text";
    if (doc.processingStage === "indexing") return "Indexing";
    return doc.status === "updating" ? "Updating" : "Processing";
  }
  if (doc.status === "ready") return "Upload complete";
  return doc.error;
}

export function DocumentsView() {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<DocumentSummary | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);


  const load = useCallback(async () => {
    try {
      const data = await apiClient.get<{ documents: DocumentSummary[] }>(
        "/api/documents"
      );
      setDocuments(data.documents);
      setSelectedIds((prev) => {
        const next = new Set<string>();
        const ids = new Set(data.documents.map((d) => d.id));
        for (const id of prev) {
          if (ids.has(id)) next.add(id);
        }
        return next;
      });
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiClient.get<{ documents: DocumentSummary[] }>(
          "/api/documents"
        );
        if (!active) return;
        setDocuments(data.documents);
        setError(null);
      } catch (e) {
        if (!active) return;
        setError(
          e instanceof ApiError ? e.message : "Failed to load documents."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const anyProcessing = documents.some(
    (d) => d.status === "processing" || d.status === "updating"
  );

  useEffect(() => {
    if (!anyProcessing) return;
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, [anyProcessing, load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.originalName.toLowerCase().includes(q) ||
        d.fileType.toLowerCase().includes(q)
    );
  }, [documents, search]);

  const readyFiltered = filtered.filter((d) => d.status === "ready");
  const selectedReadyIds = [...selectedIds].filter((id) => {
    const doc = documents.find((d) => d.id === id);
    return doc?.status === "ready";
  });

  const allReadySelected =
    readyFiltered.length > 0 &&
    readyFiltered.every((d) => selectedIds.has(d.id));

  function toggleRow(id: string, doc: DocumentSummary) {
    if (doc.status !== "ready") return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllReady() {
    if (allReadySelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const d of readyFiltered) next.delete(d.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const d of readyFiltered) next.add(d.id);
        return next;
      });
    }
  }

  async function uploadFiles(files: File[]) {
    for (const file of files) {
      const form = new FormData();
      form.set("file", file);
      await apiClient.postForm("/api/documents", form);
    }
    await load();
  }

  async function replaceFile(files: File[]) {
    if (!replaceTarget || files.length === 0) return;
    const form = new FormData();
    form.set("file", files[0]);
    await apiClient.put(
      `/api/documents/${replaceTarget.id}/content`,
      form
    );
    setReplaceTarget(null);
    await load();
  }

  async function deleteDoc() {
    if (!deleteTarget) return;
    await apiClient.delete(`/api/documents/${deleteTarget.id}`);
    setDeleteTarget(null);
    setMenuOpenId(null);
    await load();
  }

  async function retry(doc: DocumentSummary) {
    await apiClient.post(`/api/documents/${doc.id}/retry`);
    await load();
  }

  async function chatWithSelected() {
    if (selectedReadyIds.length === 0) return;
    setChatLoading(true);
    try {
      await apiClient.put("/api/chat/selection", {
        documentIds: selectedReadyIds,
      });
      setSelectedIds(new Set());
      router.push("/chat");
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Could not start chat."
      );
    } finally {
      setChatLoading(false);
    }
  }

  const hasDocuments = documents.length > 0;

  return (
    <main className="px-6 py-8 lg:px-10">
      <PageHeader
        title="Your documents"
        description="Manage your documents and chat with them."
        actions={
          hasDocuments ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setUploadOpen(true)}
              >
                <IconUpload className="h-4 w-4" stroke={1.75} />
                Upload document
              </Button>
              <Button
                type="button"
                disabled={selectedReadyIds.length === 0 || chatLoading}
                loading={chatLoading}
                onClick={chatWithSelected}
              >
                <IconMessage className="h-4 w-4" stroke={1.75} />
                Chat with selected
              </Button>
            </div>
          ) : null
        }
      />

      {error ? <p className="mb-4 text-sm text-danger">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !hasDocuments ? (
        <div className="rounded-2xl border border-dashed border-sidebar-border bg-card px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-violet-50 text-primary">
            <IconFileText className="h-10 w-10" stroke={1.5} />
          </div>
          <h2 className="text-lg font-semibold">No documents yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Upload a PDF or TXT file to chat with your documents privately in
            DocNest.
          </p>
          <Button
            type="button"
            className="mt-6"
            onClick={() => setUploadOpen(true)}
          >
            <IconUpload className="h-4 w-4" stroke={1.75} />
            Upload document
          </Button>
          <p className="mx-auto mt-4 text-sm text-muted">
            Supported formats: PDF, TXT • Max size: 10 MB
          </p>
        </div>
      ) : (
        <>
          <div className="relative mb-4 max-w-md">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" stroke={1.75} />
            <input
              type="search"
              placeholder="Search documents..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-sidebar-border bg-card py-2.5 pl-10 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="overflow-visible rounded-xl border border-sidebar-border bg-card shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-sidebar-border bg-gray-50/80 text-xs font-medium uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-12 px-4 py-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-sidebar-border"
                      checked={allReadySelected}
                      disabled={readyFiltered.length === 0}
                      onChange={toggleSelectAllReady}
                      aria-label="Select all ready documents"
                    />
                  </th>
                  <th className="px-4 py-3">Document</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="w-12 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-sidebar-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-muted"
                    >
                      No documents match your search.
                    </td>
                  </tr>
                ) : (
                  filtered.map((doc) => (
                    <tr
                      key={doc.id}
                      className={
                        menuOpenId === doc.id
                          ? "relative z-20 hover:bg-gray-50/50"
                          : "hover:bg-gray-50/50"
                      }
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-sidebar-border disabled:opacity-40"
                          checked={selectedIds.has(doc.id)}
                          disabled={doc.status !== "ready"}
                          onChange={() => toggleRow(doc.id, doc)}
                          aria-label={`Select ${doc.originalName}`}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-primary">
                            <IconFileText className="h-4 w-4" stroke={1.75} />
                          </div>
                          {doc.status === "ready" ? (
                            <Link
                              href={`/documents/${doc.id}`}
                              className="truncate font-medium text-primary hover:underline"
                            >
                              {doc.originalName}
                            </Link>
                          ) : (
                            <span className="truncate font-medium text-muted">
                              {doc.originalName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-muted sm:table-cell">
                        {doc.fileType}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <StatusBadge
                            status={doc.status}
                            sublabel={processingLabel(doc)}
                          />
                          {doc.status === "failed" ? (
                            <button
                              type="button"
                              onClick={() => retry(doc)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              <IconRefresh className="h-3 w-3" stroke={1.75} />
                              Retry
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td className="relative px-4 py-3">
                        <button
                          type="button"
                          className="rounded-lg p-2 text-muted hover:bg-gray-100"
                          onClick={() =>
                            setMenuOpenId((id) =>
                              id === doc.id ? null : doc.id
                            )
                          }
                          aria-label="Document actions"
                        >
                          <IconDotsVertical className="h-4 w-4" stroke={1.75} />
                        </button>
                        {menuOpenId === doc.id ? (
                          <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-lg border border-sidebar-border bg-white py-1 shadow-lg ring-1 ring-black/5">
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 disabled:opacity-50"
                              disabled={
                                doc.status === "processing" ||
                                doc.status === "updating"
                              }
                              onClick={() => {
                                setMenuOpenId(null);
                                setReplaceTarget(doc);
                              }}
                            >
                              <IconRefresh className="h-4 w-4" stroke={1.75} />
                              Replace
                            </button>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-danger hover:bg-red-50"
                              onClick={() => {
                                setMenuOpenId(null);
                                setDeleteTarget(doc);
                              }}
                            >
                              <IconTrash className="h-4 w-4" stroke={1.75} />
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {uploadOpen ? (
        <UploadModal
          open
          title="Upload document"
          mode="upload"
          onClose={() => setUploadOpen(false)}
          onUpload={uploadFiles}
        />
      ) : null}

      {replaceTarget ? (
        <UploadModal
          open
          title="Replace document"
          mode="replace"
          description="Chat questions pause while the new version is processed. Prior messages stay visible but new answers use the latest version."
          onClose={() => setReplaceTarget(null)}
          onUpload={replaceFile}
        />
      ) : null}

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete document?"
        onClose={() => setDeleteTarget(null)}
      >
        <p className="text-sm text-muted">
          Delete{" "}
          <span className="font-medium text-foreground">
            {deleteTarget?.originalName}
          </span>
          ? This removes it from your library and chat selection.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={deleteDoc}>
            Delete
          </Button>
        </div>
      </Modal>
    </main>
  );
}