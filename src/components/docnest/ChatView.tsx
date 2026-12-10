"use client";

import type {
  ChatDocumentMeta,
  ChatMessage,
  ChatMessagesResponse,
  SourceCitation,
} from "@/lib/api/types";
import { ApiError, apiClient } from "@/lib/api/client";
import {
  IconFileText,
  IconMessages,
  IconPaperclip,
  IconSend,
  IconSparkles,
  IconUpload,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ChatView() {
  const [data, setData] = useState<ChatMessagesResponse | null>(null);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<SourceCitation | null>(
    null
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<ChatMessagesResponse>(
        "/api/chat/messages"
      );
      setData(res);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load chat.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<ChatMessagesResponse>(
          "/api/chat/messages"
        );
        if (!active) return;
        setData(res);
        setError(null);
      } catch (e) {
        if (!active) return;
        setError(e instanceof ApiError ? e.message : "Failed to load chat.");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data?.documents?.length) return;
    const busy = data.documents.some(
      (d) => d.status === "processing" || d.status === "updating"
    );
    if (!busy) return;
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, [data?.documents, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages, sending]);

  async function send() {
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      await apiClient.post("/api/chat/messages", { question: trimmed });
      setQuestion("");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send question.");
    } finally {
      setSending(false);
    }
  }

  const selectedDocs = data?.documents ?? [];
  const hasSelection = selectedDocs.length > 0;
  const showEmptyNoDoc = !hasSelection;
  const blocked = data?.chatBlocked ?? true;
  const hasThreadMessages = (data?.messages.length ?? 0) > 0;
  const anyUpdating = selectedDocs.some((d) => d.status === "updating");

  return (
    <main className="flex min-h-full flex-1 bg-background">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="px-6 pb-2 pt-8 md:px-10">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Your chats
          </h1>
        </header>

        {showEmptyNoDoc ? (
          <EmptyChatsState />
        ) : (
          <>
            {selectedDocs.length > 0 ? (
              <DocumentChipBar documents={selectedDocs} />
            ) : null}

            {anyUpdating ? (
              <div className="mx-6 mt-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 md:mx-10">
                Updating document… Questions are paused until processing
                finishes.
              </div>
            ) : null}

            {error ? (
              <div className="mx-6 mt-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 md:mx-10">
                {error}
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto px-6 py-6 md:px-10">
              {!data ? (
                <p className="text-sm text-muted">Loading conversation…</p>
              ) : !hasThreadMessages ? (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                  <p className="max-w-sm text-sm text-muted">
                    Ask a question about your document to start the conversation.
                  </p>
                </div>
              ) : (
                <div className="mx-auto flex max-w-3xl flex-col gap-8">
                  {data.messages.map((message) => (
                    <MessageRow
                      key={message.id}
                      message={message}
                      onSourceClick={setSelectedSource}
                    />
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <ChatComposer
              value={question}
              onChange={setQuestion}
              onSubmit={send}
              disabled={blocked || sending}
              blockReason={blocked ? data?.blockReason : null}
            />
          </>
        )}
      </section>

      {selectedSource ? (
        <aside className="hidden w-80 shrink-0 border-l border-sidebar-border bg-card lg:flex lg:flex-col">
          <div className="flex items-center justify-between border-b border-sidebar-border px-4 py-3">
            <h2 className="text-sm font-semibold">Source excerpt</h2>
            <button
              type="button"
              className="rounded p-1 text-muted hover:bg-gray-50"
              onClick={() => setSelectedSource(null)}
              aria-label="Close source panel"
            >
              <IconX className="h-4 w-4" stroke={1.75} />
            </button>
          </div>
          <SourcePanel source={selectedSource} />
        </aside>
      ) : null}
    </main>
  );
}

function EmptyChatsState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pb-20 pt-8">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-violet-50 text-primary">
        <IconMessages className="h-10 w-10" stroke={1.5} />
      </div>
      <h2 className="mt-6 text-lg font-semibold text-foreground">
        No conversations yet
      </h2>
      <p className="mt-2 text-sm text-muted">
        Upload a document to start chatting.
      </p>
      <Link
        href="/documents"
        className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary-hover"
      >
        <IconUpload className="h-4 w-4" stroke={1.75} />
        Upload document
      </Link>
    </div>
  );
}

function DocumentChipBar({ documents }: { documents: ChatDocumentMeta[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-sidebar-border px-6 py-3 md:px-10">
      {documents.map((doc) => (
        <div
          key={doc.id}
          className="inline-flex items-center gap-2 rounded-full border border-sidebar-border bg-card py-1.5 pl-3 pr-2 text-sm shadow-sm"
        >
          <IconFileText className="h-4 w-4 shrink-0 text-primary" stroke={1.75} />
          <span className="max-w-[200px] truncate font-medium sm:max-w-xs">
            {doc.originalName}
          </span>
          {doc.versionNumber > 1 ? (
            <span className="text-xs text-muted">v{doc.versionNumber}</span>
          ) : null}
          {doc.status !== "ready" ? (
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-xs text-primary">
              {doc.status}
            </span>
          ) : null}
          <Link
            href="/documents"
            className="ml-1 rounded-full p-1 text-muted hover:bg-gray-100 hover:text-foreground"
            aria-label={`Manage ${doc.originalName}`}
          >
            <IconX className="h-3.5 w-3.5" stroke={1.75} />
          </Link>
        </div>
      ))}
    </div>
  );
}

function ChatComposer({
  value,
  onChange,
  onSubmit,
  disabled,
  blockReason,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  blockReason: string | null | undefined;
}) {
  return (
    <div className="border-t border-sidebar-border bg-card px-6 py-4 md:px-10">
      {blockReason ? (
        <p className="mb-2 text-xs text-muted">{blockReason}</p>
      ) : null}
      <form
        className="mx-auto flex max-w-3xl items-center gap-2 rounded-xl border border-sidebar-border bg-white p-1.5 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <Link
          href="/documents"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-gray-50 hover:text-foreground"
          aria-label="Attach document"
          title="Manage documents"
        >
          <IconPaperclip className="h-5 w-5" stroke={1.75} />
        </Link>
        <input
          className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm placeholder:text-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          placeholder="Ask a question about your documents..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        />
        <button
          type="submit"
          disabled={disabled || !value.trim()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send message"
        >
          <IconSend className="h-4 w-4" stroke={1.75} />
        </button>
      </form>
    </div>
  );
}

function MessageRow({
  message,
  onSourceClick,
}: {
  message: ChatMessage;
  onSourceClick: (s: SourceCitation) => void;
}) {
  if (message.role === "system") {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-sidebar-border bg-gray-50 px-4 py-2.5 text-center text-sm text-muted">
        {message.content}
      </div>
    );
  }

  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex flex-col items-end gap-1.5">
        <div className="flex max-w-[85%] items-end gap-3 sm:max-w-[75%]">
          <div className="rounded-2xl rounded-br-md bg-indigo-100 px-4 py-3 text-sm text-indigo-950">
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-200 text-muted">
            <IconUser className="h-4 w-4" stroke={1.75} />
          </div>
        </div>
        <span className="pr-12 text-xs text-muted">
          {formatMessageTime(message.createdAt)}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex max-w-[90%] items-start gap-3 sm:max-w-[80%]">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <IconSparkles className="h-4 w-4" stroke={1.75} />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          {message.label === "previous_version" ? (
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">
              Previous version
            </p>
          ) : null}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {message.content}
          </p>
          {message.sources?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {message.sources.map((source) => (
                <button
                  key={source.citationId + source.chunkId}
                  type="button"
                  onClick={() => onSourceClick(source)}
                  className="inline-flex items-center gap-2 rounded-lg border border-sidebar-border bg-card px-3 py-2 text-left text-xs shadow-sm transition-colors hover:bg-gray-50"
                >
                  <IconFileText className="h-3.5 w-3.5 shrink-0 text-primary" stroke={1.75} />
                  <span className="font-medium text-foreground">
                    {source.documentName}
                  </span>
                  {source.page ? (
                    <span className="text-muted">Page {source.page}</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <span className="pl-12 text-xs text-muted">
        {formatMessageTime(message.createdAt)}
      </span>
    </div>
  );
}

function SourcePanel({ source }: { source: SourceCitation }) {
  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 text-sm">
      <p className="font-medium">{source.documentName}</p>
      {source.page ? (
        <p className="mt-1 text-xs text-muted">Page {source.page}</p>
      ) : null}
      <blockquote className="mt-4 rounded-lg border border-sidebar-border bg-gray-50 p-3 text-muted">
        “{source.excerpt}”
      </blockquote>
    </div>
  );
}