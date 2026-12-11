export type UserPublic = {
  id: string;
  name: string;
  email: string;
};

export type DocumentStatus = "processing" | "ready" | "failed";

export type DocumentError = {
  code: string;
  message: string;
};

export type Document = {
  id: string;
  name: string;
  document_type: "pdf" | "txt" | "md" | "csv" | "docx";
  mime_type: string;
  size: number;
  status: DocumentStatus;
  version: number;
  error: DocumentError | null;
  created_at: string;
  updated_at: string;
};

export type DocumentsListResponse = {
  documents: Document[];
};

export type DocumentResponse = {
  document: Document;
};

export type DocumentDeleteResponse = {
  id: string;
  status: "deleting";
  message: string;
};

export type SourceCitation = {
  citationId: string;
  documentId: string;
  versionId: string;
  chunkId: string;
  documentName: string;
  page: number | null;
  excerpt: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources?: SourceCitation[];
  label?: "previous_version";
  createdAt: string;
};

export type ChatDocumentMeta = {
  id: string;
  originalName: string;
  status: DocumentStatus;
  versionId: string | null;
  versionNumber: number;
};

export type ChatSummary = {
  id: string;
  title: string;
  documentIds: string[];
  messageCount: number;
  updated_at: string;
  created_at: string;
};

export type ChatsListResponse = {
  chats: ChatSummary[];
};

export type ChatCreateResponse = {
  chat: ChatSummary;
};

export type ChatMessagesResponse = {
  chat: ChatSummary;
  messages: ChatMessage[];
  documents: ChatDocumentMeta[];
  chatBlocked: boolean;
  blockReason: string | null;
};

export type AskResponse = {
  answer: string;
  sources: SourceCitation[];
  message: ChatMessage;
};

export type ApiStructuredErrorBody = {
  error: { code: string; message: string };
  details?: unknown;
};

export type ApiLegacyErrorBody = {
  error: string;
  details?: unknown;
};

export type ApiErrorBody = ApiStructuredErrorBody | ApiLegacyErrorBody;

/** POST /api/auth/login | signup; GET /api/auth/me */
export type AuthUserResponse = {
  user: UserPublic;
};