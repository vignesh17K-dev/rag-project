import mongoose, { type InferSchemaType, Schema } from "mongoose";

const sourceCitationSchema = new Schema(
  {
    citationId: { type: String, required: true },
    documentId: { type: String, required: true },
    versionId: { type: String, required: true, default: "" },
    chunkId: { type: String, required: true, default: "" },
    documentName: { type: String, required: true },
    page: { type: Number, default: null },
    excerpt: { type: String, required: true },
  },
  { _id: false }
);

const chatMessageSchema = new Schema(
  {
    id: { type: String, required: true },
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true,
    },
    content: { type: String, required: true },
    sources: { type: [sourceCitationSchema], default: undefined },
    label: {
      type: String,
      enum: ["previous_version"],
      default: undefined,
    },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const chatSchema = new Schema(
  {
    chatId: { type: String, required: true, unique: true, index: true },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, default: "New chat" },
    documentIds: { type: [String], default: [] },
    messages: { type: [chatMessageSchema], default: [] },
  },
  { timestamps: true }
);

chatSchema.index({ ownerId: 1, updatedAt: -1 });

export type ChatMongo = InferSchemaType<typeof chatSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const ChatModel =
  mongoose.models.Chat ?? mongoose.model("Chat", chatSchema);

export function toPublicChatSummary(chat: ChatMongo) {
  return {
    id: chat.chatId,
    title: chat.title,
    documentIds: [...chat.documentIds],
    messageCount: chat.messages.length,
    updated_at: chat.updatedAt.toISOString(),
    created_at: chat.createdAt.toISOString(),
  };
}

export function toPublicChatMessage(
  message: ChatMongo["messages"][number]
) {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    ...(message.sources?.length
      ? {
          sources: message.sources.map((s) => ({
            citationId: s.citationId,
            documentId: s.documentId,
            versionId: s.versionId,
            chunkId: s.chunkId,
            documentName: s.documentName,
            page: s.page ?? null,
            excerpt: s.excerpt,
          })),
        }
      : {}),
    ...(message.label ? { label: message.label } : {}),
    createdAt:
      message.createdAt instanceof Date
        ? message.createdAt.toISOString()
        : new Date(message.createdAt).toISOString(),
  };
}