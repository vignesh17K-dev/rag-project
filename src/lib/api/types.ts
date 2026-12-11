export type UserPublic = {
  id: string;
  name: string;
  email: string;
};

export type DocumentStatus =
  | "processing"
  | "ready"
  | "failed"
  | "updating";

export type ProcessingStage = "extracting" | "indexing" | null;

export type DocumentFileType = "PDF" | "TXT";

export type DocumentSummary = {
  id: string;
  originalName: string;
  fileType: DocumentFileType;
  mimeType: string;
  size: number;
  status: DocumentStatus;
  processingStage: ProcessingStage;
  activeVersionId: string | null;
  versionNumber: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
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

export type ChatMessagesResponse = {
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

export type ApiErrorBody = {
  error: string;
  details?: unknown;
};

/** POST /api/auth/login | signup; GET /api/auth/me */
export type AuthUserResponse = {
  user: UserPublic;
};