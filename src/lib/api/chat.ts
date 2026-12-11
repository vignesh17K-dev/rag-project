import { ApiError, apiClient } from "@/lib/api/client";
import type {
  AskResponse,
  ChatCreateResponse,
  ChatMessage,
  ChatMessagesResponse,
  ChatsListResponse,
} from "@/lib/api/types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

export type AskStreamHandlers = {
  onMeta?: (meta: {
    assistantMessageId: string;
    userMessageId: string;
  }) => void;
  onToken?: (text: string) => void;
  onDone?: (payload: {
    message: ChatMessage;
    answer: string;
  }) => void;
  onError?: (message: string) => void;
};

type StreamEvent = {
  type: string;
  assistantMessageId?: string;
  userMessageId?: string;
  text?: string;
  message?: ChatMessage | string;
  answer?: string;
};

async function parseSseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as {
      error?: { code?: string; message?: string } | string;
    };
    if (body?.error && typeof body.error === "object" && body.error.message) {
      return new ApiError(
        res.status,
        body.error.message,
        undefined,
        body.error.code
      );
    }
    if (typeof body?.error === "string") {
      return new ApiError(res.status, body.error);
    }
  } catch {
    // fall through
  }
  return new ApiError(res.status, res.statusText || "Request failed");
}

export const chatApi = {
  list_chats: () => apiClient.get<ChatsListResponse>("/api/chats"),

  create_chat: (body?: { title?: string; documentIds?: string[] }) =>
    apiClient.post<ChatCreateResponse>("/api/chats", body ?? {}),

  delete_chat: (chatId: string) =>
    apiClient.delete<{ id: string }>(`/api/chats/${chatId}`),

  get_messages: (chatId: string) =>
    apiClient.get<ChatMessagesResponse>(`/api/chats/${chatId}/messages`),

  update_selection: (chatId: string, documentIds: string[]) =>
    apiClient.put<ChatMessagesResponse>(`/api/chats/${chatId}/selection`, {
      documentIds,
    }),

  /** Prefer askStream; kept for non-SSE callers. */
  ask: (chatId: string, question: string) =>
    apiClient.post<AskResponse>(`/api/chats/${chatId}/messages`, { question }),

  askStream: async (
    chatId: string,
    question: string,
    handlers: AskStreamHandlers
  ): Promise<void> => {
    const res = await fetch(`${API_BASE}/api/chats/${chatId}/messages`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ question }),
    });

    if (!res.ok) {
      throw await parseSseError(res);
    }
    if (!res.body) {
      throw new ApiError(502, "No response body from chat stream.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let sawDone = false;
    let streamError: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        for (const line of part.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const raw = trimmed.slice(5).trim();
          if (!raw) continue;

          let event: StreamEvent;
          try {
            event = JSON.parse(raw) as StreamEvent;
          } catch {
            continue;
          }

          if (event.type === "meta" && event.assistantMessageId) {
            handlers.onMeta?.({
              assistantMessageId: event.assistantMessageId,
              userMessageId: event.userMessageId ?? "",
            });
          } else if (event.type === "token" && typeof event.text === "string") {
            handlers.onToken?.(event.text);
          } else if (
            event.type === "done" &&
            event.message &&
            typeof event.message === "object"
          ) {
            sawDone = true;
            handlers.onDone?.({
              message: event.message,
              answer: event.answer ?? event.message.content,
            });
          } else if (event.type === "error") {
            streamError =
              typeof event.message === "string"
                ? event.message
                : "Stream failed.";
            handlers.onError?.(streamError);
          }
        }
      }
    }

    if (streamError) {
      throw new ApiError(502, streamError);
    }
    if (!sawDone) {
      throw new ApiError(502, "Chat stream ended before the answer finished.");
    }
  },
};
