"use client";

import { ChatDocumentSelectModal } from "@/components/docnest/ChatDocumentSelectModal";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { chatApi } from "@/lib/api/chat";
import { ApiError } from "@/lib/api/client";
import { documentsApi } from "@/lib/api/documents";
import type {
  ChatDocumentMeta,
  ChatMessage,
  Document,
} from "@/lib/api/types";
import {
  IconArrowLeft,
  IconFileText,
  IconMessageCircle,
  IconRefresh,
  IconSend,
  IconSparkles,
  IconUser,
} from "@tabler/icons-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type ChatViewProps = {
  chatId?: string;
  initialDocumentIds?: string[];
};

type ChatMessagesPayload = Awaited<ReturnType<typeof chatApi.get_messages>>;

/** Share one in-flight request per key (avoids Strict Mode double-fetch). */
const inflightLoads = new Map<
  string,
  Promise<
    | { kind: "draft"; documents: Document[] }
    | { kind: "chat"; documents: Document[]; chat: ChatMessagesPayload }
  >
>();

function loadDraftBundle() {
  const key = "draft";
  let pending = inflightLoads.get(key);
  if (!pending) {
    pending = documentsApi.list_documents().then((docsRes) => ({
      kind: "draft" as const,
      documents: docsRes.documents,
    }));
    inflightLoads.set(key, pending);
    pending.finally(() => {
      if (inflightLoads.get(key) === pending) inflightLoads.delete(key);
    });
  }
  return pending as Promise<{ kind: "draft"; documents: Document[] }>;
}

function loadChatBundle(chatId: string) {
  const key = `chat:${chatId}`;
  let pending = inflightLoads.get(key);
  if (!pending) {
    pending = Promise.all([
      documentsApi.list_documents(),
      chatApi.get_messages(chatId),
    ]).then(([docsRes, chatRes]) => ({
      kind: "chat" as const,
      documents: docsRes.documents,
      chat: chatRes,
    }));
    inflightLoads.set(key, pending);
    pending.finally(() => {
      if (inflightLoads.get(key) === pending) inflightLoads.delete(key);
    });
  }
  return pending as Promise<{
    kind: "chat";
    documents: Document[];
    chat: ChatMessagesPayload;
  }>;
}

/** Survives remount when draft → `/chat/:id` after the first message. */
type ChatHandoff = {
  messages: ChatMessage[];
  title: string;
  selectedIds: string[];
  allDocuments: Document[];
  selectedDocs: ChatDocumentMeta[];
  chatBlocked: boolean;
  blockReason: string | null;
};

const chatHandoffs = new Map<string, ChatHandoff>();

function putChatHandoff(chatId: string, payload: ChatHandoff) {
  chatHandoffs.set(chatId, payload);
  // Keep briefly so Strict Mode remount / soft refresh can still read it.
  window.setTimeout(() => {
    chatHandoffs.delete(chatId);
  }, 15_000);
}

function peekChatHandoff(chatId: string): ChatHandoff | null {
  return chatHandoffs.get(chatId) ?? null;
}

function docsToSelectedMeta(
  documents: Document[],
  selectedIds: string[]
): ChatDocumentMeta[] {
  const idSet = new Set(selectedIds);
  return documents
    .filter((d) => idSet.has(d.id))
    .map((d) => ({
      id: d.id,
      originalName: d.name,
      status: d.status,
      versionId: null,
      versionNumber: d.version,
    }));
}

export function ChatView({ chatId, initialDocumentIds = [] }: ChatViewProps) {
  const router = useRouter();
  const isDraft = !chatId;

  const handoffRef = useRef<ChatHandoff | null | undefined>(undefined);
  if (handoffRef.current === undefined) {
    // Peek (don't delete) so React Strict Mode remount still sees it.
    handoffRef.current = chatId ? peekChatHandoff(chatId) : null;
  }
  const handoff = handoffRef.current;

  const [allDocuments, setAllDocuments] = useState<Document[]>(
    () => handoff?.allDocuments ?? []
  );
  const [selectedDocs, setSelectedDocs] = useState<ChatDocumentMeta[]>(
    () => handoff?.selectedDocs ?? []
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    () => handoff?.selectedIds ?? initialDocumentIds
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    () => handoff?.messages ?? []
  );
  const [title, setTitle] = useState(
    () => handoff?.title ?? (isDraft ? "New chat" : "Chat")
  );
  const [chatBlocked, setChatBlocked] = useState(
    () => handoff?.chatBlocked ?? true
  );
  const [blockReason, setBlockReason] = useState<string | null>(
    () =>
      handoff?.blockReason ??
      (isDraft ? "Select at least one document to ask questions." : null)
  );
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(() => !handoff);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(
    null
  );
  const [selectOpen, setSelectOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const titleRef = useRef(title);
  titleRef.current = title;

  const applyChatPayload = useCallback((res: ChatMessagesPayload) => {
    setTitle(res.chat.title);
    setSelectedIds(res.chat.documentIds);
    setSelectedDocs(res.documents);
    setMessages(res.messages);
    setChatBlocked(res.chatBlocked);
    setBlockReason(res.blockReason);
  }, []);

  // Load once per chatId (or draft). Shared inflight map + ignore stale results.
  useEffect(() => {
    let active = true;
    const seededFromHandoff = Boolean(handoff);

    (async () => {
      if (!seededFromHandoff) setLoading(true);
      try {
        if (!chatId) {
          const bundle = await loadDraftBundle();
          if (!active) return;
          setAllDocuments(bundle.documents);
          const readyIds = new Set(
            bundle.documents
              .filter((d) => d.status === "ready")
              .map((d) => d.id)
          );
          setSelectedIds((prev) => prev.filter((id) => readyIds.has(id)));
          setMessages([]);
          setError(null);
          return;
        }

        const bundle = await loadChatBundle(chatId);
        if (!active) return;
        setAllDocuments(bundle.documents);
        applyChatPayload(bundle.chat);
        setError(null);
      } catch (e) {
        if (!active) return;
        // Keep handoff UI if soft refresh fails after first-message navigate.
        if (!seededFromHandoff) {
          setError(e instanceof ApiError ? e.message : "Failed to load chat.");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyChatPayload, chatId, handoff]);

  const readyDocs = useMemo(
    () => allDocuments.filter((d) => d.status === "ready"),
    [allDocuments]
  );

  const selectedReadyIds = useMemo(
    () => selectedIds.filter((id) => readyDocs.some((d) => d.id === id)),
    [readyDocs, selectedIds]
  );

  const selectedReadyDocs = useMemo(
    () => readyDocs.filter((d) => selectedIds.includes(d.id)),
    [readyDocs, selectedIds]
  );

  const draftBlocked = isDraft && selectedReadyIds.length === 0;

  useEffect(() => {
    if (!isDraft) return;
    setChatBlocked(draftBlocked);
    setBlockReason(
      draftBlocked
        ? "Select at least one document to ask questions."
        : null
    );
  }, [draftBlocked, isDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSelectConfirm(documentIds: string[]) {
    setError(null);
    if (isDraft || !chatId) {
      const docsRes = await documentsApi.list_documents();
      setAllDocuments(docsRes.documents);
      setSelectedIds(documentIds);
      return;
    }

    const res = await chatApi.update_selection(chatId, documentIds);
    applyChatPayload(res);
    const docsRes = await documentsApi.list_documents();
    setAllDocuments(docsRes.documents);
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
    const docsRes = await documentsApi.list_documents();
    setAllDocuments(docsRes.documents);
    return ids;
  }

  async function sendQuestion(raw: string) {
    const content = raw.trim();
    if (!content || sending || chatBlocked) return;

    setSending(true);
    setError(null);
    setLastFailedQuestion(null);
    setInput("");

    const optimisticUserId = `temp_user_${Date.now()}`;
    const optimisticAssistantId = `temp_assistant_${Date.now()}`;
    const optimisticUser: ChatMessage = {
      id: optimisticUserId,
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    const thinkingAssistant: ChatMessage = {
      id: optimisticAssistantId,
      role: "assistant",
      content: "Thinking…",
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => {
      const next = [...prev, optimisticUser, thinkingAssistant];
      messagesRef.current = next;
      return next;
    });

    let assistantId = optimisticAssistantId;

    try {
      let targetChatId = chatId;
      if (isDraft) {
        const created = await chatApi.create_chat({
          documentIds: selectedReadyIds,
        });
        targetChatId = created.chat.id;
      }

      await chatApi.askStream(targetChatId!, content, {
        onMeta: ({ assistantMessageId, userMessageId }) => {
          assistantId = assistantMessageId;
          setMessages((prev) => {
            const next = prev.map((m) => {
              if (m.id === optimisticUserId && userMessageId) {
                return { ...m, id: userMessageId };
              }
              if (m.id === optimisticAssistantId) {
                return { ...m, id: assistantMessageId };
              }
              return m;
            });
            messagesRef.current = next;
            return next;
          });
        },
        onToken: (text) => {
          setMessages((prev) => {
            const next = prev.map((m) => {
              if (m.id !== assistantId && m.id !== optimisticAssistantId) {
                return m;
              }
              if (m.content === "Thinking…") {
                return { ...m, content: text };
              }
              return { ...m, content: m.content + text };
            });
            messagesRef.current = next;
            return next;
          });
        },
        onDone: ({ message }) => {
          setMessages((prev) => {
            const next = prev.map((m) =>
              m.id === assistantId || m.id === optimisticAssistantId
                ? message
                : m
            );
            messagesRef.current = next;
            return next;
          });
          setTitle((prev) => {
            const next =
              prev === "New chat"
                ? content.length > 60
                  ? `${content.slice(0, 57)}...`
                  : content
                : prev;
            titleRef.current = next;
            return next;
          });
        },
      });

      setLastFailedQuestion(null);

      if (isDraft && targetChatId) {
        putChatHandoff(targetChatId, {
          messages: messagesRef.current,
          title: titleRef.current,
          selectedIds: selectedReadyIds,
          allDocuments,
          selectedDocs: docsToSelectedMeta(allDocuments, selectedReadyIds),
          chatBlocked: false,
          blockReason: null,
        });
        router.replace(`/chat/${targetChatId}`);
        return;
      }
    } catch (e) {
      setMessages((prev) =>
        prev.filter(
          (m) =>
            m.id !== optimisticUserId &&
            m.id !== optimisticAssistantId &&
            m.id !== assistantId
        )
      );
      setInput(content);
      setLastFailedQuestion(content);
      setError(e instanceof ApiError ? e.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    await sendQuestion(input);
  }

  function retryFailedQuestion() {
    const q = lastFailedQuestion ?? input;
    void sendQuestion(q);
  }

  const selectedReadyCount = isDraft
    ? selectedReadyIds.length
    : selectedDocs.filter((d) => d.status === "ready").length;

  const showEmptyState = !loading && messages.length === 0;

  return (
    <main className="flex h-[calc(100vh-0px)] flex-col lg:h-screen">
      <div className="border-b border-sidebar-border px-6 py-4 lg:px-10">
        <PageHeader
          title={title}
          description="Ask questions about the documents selected for this chat."
          actions={
            <Link
              href="/chat"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-sidebar-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-surface-hover"
            >
              <IconArrowLeft className="h-4 w-4" stroke={1.75} />
              All chats
            </Link>
          }
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-6 py-4 lg:px-10">
        <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-sidebar-border bg-card">
          <div className="border-b border-sidebar-border px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">
                  Documents in this chat
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  {selectedReadyCount} ready selected.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                className="shrink-0 px-2.5 py-1.5 text-xs"
                onClick={() => setSelectOpen(true)}
              >
                Change
              </Button>
            </div>
            {loading ? (
              <p className="mt-3 text-sm text-muted">Loading…</p>
            ) : selectedReadyDocs.length === 0 && selectedDocs.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                No documents selected yet.
              </p>
            ) : (
              <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {(isDraft ? selectedReadyDocs : selectedDocs).map((doc) => (
                  <li
                    key={doc.id}
                    className="flex max-w-[14rem] shrink-0 items-center gap-2 rounded-lg border border-sidebar-border bg-chip-bg px-3 py-1.5 text-sm text-foreground"
                  >
                    <IconFileText
                      className="h-4 w-4 shrink-0 text-primary"
                      stroke={1.75}
                    />
                    <span className="truncate">
                      {"name" in doc ? doc.name : doc.originalName}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sidebar-border px-4 py-2">
              <p className="text-sm text-danger">{error}</p>
              <Button
                type="button"
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                disabled={sending || chatBlocked}
                loading={sending}
                onClick={retryFailedQuestion}
              >
                <IconRefresh className="h-3.5 w-3.5" stroke={1.75} />
                Retry
              </Button>
            </div>
          ) : null}
          {!error && blockReason ? (
            <p className="border-b border-sidebar-border px-4 py-2 text-sm text-muted">
              {blockReason}
            </p>
          ) : null}

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {loading ? (
              <p className="text-sm text-muted">Loading messages…</p>
            ) : showEmptyState ? (
              <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-nav-active-bg text-primary">
                  <IconMessageCircle className="h-7 w-7" stroke={1.5} />
                </div>
                <p className="text-sm font-medium">
                  {selectedReadyCount === 0
                    ? "Select documents to get started"
                    : "Start the conversation"}
                </p>
                <p className="mt-1 max-w-sm text-xs text-muted">
                  {selectedReadyCount === 0
                    ? "Choose or upload documents, then ask your first question to create this chat."
                    : "Ask a question below. The chat is saved when you send."}
                </p>
                {selectedReadyCount === 0 ? (
                  <Button
                    type="button"
                    className="mt-6"
                    onClick={() => setSelectOpen(true)}
                  >
                    <IconFileText className="h-4 w-4" stroke={1.75} />
                    Select / upload documents
                  </Button>
                ) : null}
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === "system") {
                  return (
                    <div
                      key={msg.id}
                      className="flex items-center gap-3 py-2"
                      role="status"
                    >
                      <div className="h-px flex-1 bg-sidebar-border" />
                      <p className="max-w-[min(100%,28rem)] text-center text-xs text-muted">
                        {msg.content}
                      </p>
                      <div className="h-px flex-1 bg-sidebar-border" />
                    </div>
                  );
                }

                const isPrevious = msg.label === "previous_version";
                const isThinking =
                  msg.role === "assistant" && msg.content === "Thinking…";
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${isUser ? "justify-end" : "justify-start"
                      } ${isPrevious ? "opacity-55" : ""}`}
                  >
                    {!isUser ? (
                      <div
                        className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-nav-active-bg text-primary"
                        aria-hidden
                      >
                        <IconSparkles className="h-4 w-4" stroke={1.75} />
                      </div>
                    ) : null}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "bg-bubble-assistant text-foreground"
                      }`}
                    >
                      {isPrevious ? (
                        <p className="mb-1 text-[10px] uppercase tracking-wide opacity-80">
                          Previous documents
                        </p>
                      ) : null}
                      <p
                        className={`whitespace-pre-wrap ${isThinking ? "animate-pulse text-muted" : ""
                          }`}
                      >
                        {msg.content}
                      </p>
                    </div>
                    {isUser ? (
                      <div
                        className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                        aria-hidden
                      >
                        <IconUser className="h-4 w-4" stroke={1.75} />
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={sendMessage}
            className="flex gap-2 border-t border-sidebar-border p-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                chatBlocked
                  ? "Select ready documents to chat…"
                  : sending
                    ? "Generating…"
                    : "Ask about your documents…"
              }
              disabled={sending || loading || chatBlocked}
              className="min-w-0 flex-1 rounded-xl border border-sidebar-border bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
            />
            <Button
              type="submit"
              disabled={!input.trim() || sending || loading || chatBlocked}
              loading={sending}
            >
              <IconSend className="h-4 w-4" stroke={1.75} />
              Send
            </Button>
          </form>
        </section>
      </div>

      {selectOpen ? (
        <ChatDocumentSelectModal
          key={selectedIds.join(",") || "empty"}
          onClose={() => setSelectOpen(false)}
          onConfirm={handleSelectConfirm}
          initialSelectedIds={selectedIds}
          onUploadFiles={handleUploadFiles}
        />
      ) : null}
    </main>
  );
}
