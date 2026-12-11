import { apiClient } from "@/lib/api/client";
import type {
  AskResponse,
  ChatCreateResponse,
  ChatMessagesResponse,
  ChatsListResponse,
} from "@/lib/api/types";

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

  ask: (chatId: string, question: string) =>
    apiClient.post<AskResponse>(`/api/chats/${chatId}/messages`, { question }),
};