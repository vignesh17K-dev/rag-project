"use client";

import { ChatDocumentSelectModal } from "@/components/docnest/ChatDocumentSelectModal";
import { UploadModal } from "@/components/docnest/UploadModal";
import { Button } from "@/components/ui/Button";
import type {
  ChatDocumentMeta,
  ChatMessage,
  ChatMessagesResponse,
  DocumentSummary,
  SourceCitation,
} from "@/lib/api/types";
import { ApiError, apiClient } from "@/lib/api/client";
import {
  IconFileText,
  IconHelpCircle,
  IconMessages,
  IconPaperclip,
  IconSend,
  IconSparkles,
  IconUpload,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import { useCallback, useEffect, useRef, useState } from "react";

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function hasConversation(messages: ChatMessage[]): boolean {
  return messages.some((m) => m.role === "user" || m.role === "assistant");
}

export function ChatView() {
  const [data, setData] = useState<ChatMessagesResponse | null>(null);
  const [libraryDocs, setLibraryDocs] = useState<DocumentSummary[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<SourceCitation | null>(
    null
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectOpen, setSelectOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async () => {
    const [chatRes, docsRes] = await Promise.all([
      apiClient.get<ChatMessagesResponse>("/api/chat/messages"),
      apiClient.get<{ documents: DocumentSummary[] }>("/api/documents"),
    ]);
    setData(chatRes);
    setLibraryDocs(docsRes.documents);
    setError(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadAll();
      } catch (e) {
        if (!active) return;
        setError(e instanceof ApiError ? e.message : "Failed to load chat.");
      }
    })();
    return () => {
      active = false;
    };
  }, [loadAll]);

  useEffect(() => {
    const busySelected =
      data?.documents?.some(
        (d) => d.status === "processing" || d.status === "updating"
      ) ?? false;
    const busyLibrary = libraryDocs.some(
      (d) => d.status === "processing" || d.status === "updating"
    );
    if (!busySelected && !busyLibrary) return;
    const timer = setInterval(() => {
      loadAll().catch(() => { });
    }, 2000);
    return () => clearInterval(timer);
  }, [data?.documents, libraryDocs, loadAll]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [data?.messages, sending]);

  async function uploadFilesReturnIds(files: File[]): Promise<string[]> {
    const ids: string[] = [];
    for (const file of files) {
      const form = new FormData();
      form.set("file", file);
      const res = await apiClient.postForm<{ document: { id: string } }>(
        "/api/documents",
        form
      );
      ids.push(res.document.id);
    }
    return ids;
  }

  async function applySelection(documentIds: string[]) {
    await apiClient.put("/api/chat/selection", { documentIds });
    await loadAll();
  }

  async function handleUploadFromEmpty(files: File[]) {
    const newIds = await uploadFilesReturnIds(files);
    const existing = data?.documents.map((d) => d.id) ?? [];
    await applySelection([...existing, ...newIds]);
    setUploadOpen(false);
  }

  async function handleSelectConfirm(documentIds: string[]) {
    await applySelection(documentIds);
    setSelectOpen(false);
  }

  async function handleUploadInSelectModal(files: File[]): Promise<string[]> {
    return uploadFilesReturnIds(files);
  }

  async function removeDocumentFromChat(documentId: string) {
    const next =
      data?.documents.filter((d) => d.id !== documentId).map((d) => d.id) ?? [];
    await applySelection(next);
  }

  async function send() {
    const trimmed = question.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      await apiClient.post("/api/chat/messages", { question: trimmed });
      setQuestion("");
      await loadAll();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not send question.");
    } finally {
      setSending(false);
    }
  }

  const selectedDocs = data?.documents ?? [];
  const hasSelection = selectedDocs.length > 0;
  const libraryEmpty = libraryDocs.length === 0;
  const blocked = data?.chatBlocked ?? true;
  const conversationStarted = data ? hasConversation(data.messages) : false;
  const anyUpdating = selectedDocs.some((d) => d.status === "updating");

  const showUploadSelectButton = !libraryEmpty;

  return (
    <main className="flex min-h-full flex-1 bg-background">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-col gap-3 px-6 pb-2 pt-8 sm:flex-row sm:items-center sm:justify-between md:px-10">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Your chats
          </h1>
          {showUploadSelectButton ? (
            <Button
              type="button"
              variant="secondary"
              className="shrink-0"
              onClick={() => setSelectOpen(true)}
            >
              <IconUpload className="h-4 w-4" stroke={1.75} />
              Upload / select document
            </Button>
          ) : null}
        </header>

        {libraryEmpty && !hasSelection ? (
          <EmptyChatsState onUploadClick={() => setUploadOpen(true)} />
        ) : !hasSelection ? (
          <NoSelectionState onSelectClick={() => setSelectOpen(true)} />
        ) : (
          <>
            <DocumentChipBar
              documents={selectedDocs}
              onRemove={removeDocumentFromChat}
            />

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
              ) : !conversationStarted ? (
                <AskDocumentsEmptyState
                  onSuggestion={(text) => setQuestion(text)}
                />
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
              onAttachClick={() => setSelectOpen(true)}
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

      {uploadOpen ? (
        <UploadModal
          open
          title="Upload document"
          mode="upload"
          onClose={() => setUploadOpen(false)}
          onUpload={handleUploadFromEmpty}
        />
      ) : null}

      {selectOpen ? (
        <ChatDocumentSelectModal
          key={selectedDocs.map((d) => d.id).join(",") || "new"}
          onClose={() => setSelectOpen(false)}
          onConfirm={handleSelectConfirm}
          initialSelectedIds={selectedDocs.map((d) => d.id)}
          onUploadFiles={handleUploadInSelectModal}
        />
      ) : null}
    </main>
  );
}

function EmptyChatsState({ onUploadClick }: { onUploadClick: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pb-20 pt-8">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground rounded-full ">
        <IconMessages className="h-10 w-10" stroke={1.5} />
      </div>
      <h2 className="mt-6 text-lg font-semibold text-foreground">
        No conversations yet
      </h2>
      <p className="mt-2 text-sm text-muted">
        Upload a document to start chatting.
      </p>
      <Button type="button" className="mt-6" onClick={onUploadClick}>
        <IconUpload className="h-4 w-4" stroke={1.75} />
        Upload document
      </Button>
    </div>
  );
}

function NoSelectionState({ onSelectClick }: { onSelectClick: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pb-20 pt-8">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-primary-foreground rounded-full ">
        <IconMessages className="h-10 w-10" stroke={1.5} />
      </div>
      <h2 className="mt-6 text-lg font-semibold text-foreground">
        No documents selected
      </h2>
      <p className="mt-2 max-w-sm text-center text-sm text-muted">
        Choose documents from your library or upload new ones for this chat.
      </p>
      <Button type="button" className="mt-6" onClick={onSelectClick}>
        <IconUpload className="h-4 w-4" stroke={1.75} />
        Upload / select document
      </Button>
    </div>
  );
}

function AskDocumentsEmptyState({
  onSuggestion,
}: {
  onSuggestion: (text: string) => void;
}) {
  const suggestions = [
    {
      icon: IconFileText,
      text: "Summarize the key points",
    },
    {
      icon: IconHelpCircle,
      text: "What are the main conditions?",
    },
  ];

  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center py-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <IconSparkles className="h-7 w-7" stroke={1.5} />
      </div>
      <h2 className="mt-6 text-xl font-semibold text-foreground">
        Ask about your documents
      </h2>
      <p className="mt-2 max-w-md text-sm text-muted">
        Get answers, summaries, and insights from the selected documents.
      </p>
      <div className="mt-8 flex w-full max-w-lg flex-col gap-3 sm:flex-row">
        {suggestions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.text}
              type="button"
              onClick={() => onSuggestion(item.text)}
              className="flex flex-1 items-center gap-3 rounded-xl border border-sidebar-border bg-card px-4 py-3 text-left text-sm shadow-sm transition-colors hover:bg-gray-50"
            >
              <Icon className="h-5 w-5 shrink-0 text-primary" stroke={1.75} />
              <span className="font-medium text-foreground">{item.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DocumentChipBar({
  documents,
  onRemove,
}: {
  documents: ChatDocumentMeta[];
  onRemove: (id: string) => void;
}) {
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
          <button
            type="button"
            className="ml-1 rounded-full p-1 text-muted hover:bg-gray-100 hover:text-foreground"
            aria-label={`Remove ${doc.originalName} from chat`}
            onClick={() => onRemove(doc.id)}
          >
            <IconX className="h-3.5 w-3.5" stroke={1.75} />
          </button>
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
  onAttachClick,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  blockReason: string | null | undefined;
  onAttachClick: () => void;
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
        <button
          type="button"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-gray-50 hover:text-foreground"
          aria-label="Select documents"
          title="Select documents"
          onClick={onAttachClick}
        >
          <IconPaperclip className="h-5 w-5" stroke={1.75} />
        </button>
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
                  <IconFileText
                    className="h-3.5 w-3.5 shrink-0 text-primary"
                    stroke={1.75}
                  />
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