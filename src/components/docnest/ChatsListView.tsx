"use client";

import { ChatDocumentSelectModal } from "@/components/docnest/ChatDocumentSelectModal";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { chatApi } from "@/lib/api/chat";
import { ApiError } from "@/lib/api/client";
import { documentsApi } from "@/lib/api/documents";
import type { ChatSummary } from "@/lib/api/types";
import {
  IconFileText,
  IconLoader2,
  IconMessageCircle,
  IconTrash,
} from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

function formatUpdated(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ChatsListView() {
  const router = useRouter();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectOpen, setSelectOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await chatApi.list_chats();
    setChats(res.chats);
    setError(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await load();
      } catch (e) {
        if (!active) return;
        setError(e instanceof ApiError ? e.message : "Failed to load chats.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [load]);

  async function deleteChat(chatId: string) {
    setDeletingId(chatId);
    setError(null);
    try {
      await chatApi.delete_chat(chatId);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not delete chat.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSelectConfirm(documentIds: string[]) {
    const qs = new URLSearchParams({
      documentIds: documentIds.join(","),
    });
    router.push(`/chat/new?${qs.toString()}`);
  }

  async function handleUploadFiles(files: File[]): Promise<string[]> {
    const ids: string[] = [];
    for (const file of files) {
      const res = await documentsApi.upload_document(file);
      ids.push(res.document.id);
      if (res.document.status === "ready") {
        toast.success(`${res.document.name} uploaded and indexed.`);
      } else {
        toast.error(
          res.document.error?.message ??
            `${res.document.name} uploaded but indexing failed.`
        );
      }
    }
    return ids;
  }

  return (
    <main className="px-6 py-8 lg:px-10">
      <PageHeader
        title="Your chats"
        description="Open a past conversation or start a new one by selecting documents."
        actions={
          <Button type="button" onClick={() => setSelectOpen(true)}>
            <IconFileText className="h-4 w-4" stroke={1.75} />
            New chat
          </Button>
        }
      />

      {error ? <p className="mb-4 text-sm text-danger">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : chats.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sidebar-border bg-card px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-nav-active-bg text-primary">
            <IconMessageCircle className="h-8 w-8" stroke={1.5} />
          </div>
          <h2 className="text-lg font-semibold">No chats yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Select or upload documents, then ask your first question to create a
            chat.
          </p>
          <Button
            type="button"
            className="mt-6"
            onClick={() => setSelectOpen(true)}
          >
            <IconFileText className="h-4 w-4" stroke={1.75} />
            Select / upload documents
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-sidebar-border rounded-2xl border border-sidebar-border bg-card">
          {chats.map((chat) => (
            <li
              key={chat.id}
              className="flex items-center gap-3 px-4 py-3 hover:bg-surface-hover"
            >
              <Link href={`/chat/${chat.id}`} className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">
                  {chat.title}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {chat.messageCount} message
                  {chat.messageCount === 1 ? "" : "s"} ·{" "}
                  {formatUpdated(chat.updated_at)}
                </p>
              </Link>
              <button
                type="button"
                className="rounded-lg p-2 text-muted hover:bg-card hover:text-danger disabled:opacity-60"
                aria-label={
                  deletingId === chat.id
                    ? `Deleting ${chat.title}`
                    : `Delete ${chat.title}`
                }
                disabled={deletingId === chat.id}
                onClick={() => deleteChat(chat.id)}
              >
                {deletingId === chat.id ? (
                  <IconLoader2
                    className="h-4 w-4 animate-spin"
                    stroke={1.75}
                  />
                ) : (
                  <IconTrash className="h-4 w-4" stroke={1.75} />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectOpen ? (
        <ChatDocumentSelectModal
          onClose={() => setSelectOpen(false)}
          onConfirm={handleSelectConfirm}
          onUploadFiles={handleUploadFiles}
        />
      ) : null}
    </main>
  );
}
