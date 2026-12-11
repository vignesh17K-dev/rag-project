import mongoose, { type InferSchemaType, Schema } from "mongoose";

const documentErrorSchema = new Schema(
  {
    code: { type: String, required: true },
    message: { type: String, required: true },
  },
  { _id: false }
);

const documentSchema = new Schema(
  {
    documentId: { type: String, required: true, unique: true, index: true },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true },
    document_type: {
      type: String,
      enum: ["pdf", "txt", "md", "csv", "docx"],
      required: true,
    },
    mime_type: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["processing", "ready", "failed"],
      required: true,
    },
    version: { type: Number, required: true, default: 1 },
    error: { type: documentErrorSchema, default: null },
    storageBucket: { type: String, required: true },
    storagePath: { type: String, required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

documentSchema.index({ ownerId: 1, deletedAt: 1 });

documentSchema.index({ documentId: 1, ownerId: 1 });

export type DocumentMongo = InferSchemaType<typeof documentSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const DocumentModel =
  mongoose.models.Document ?? mongoose.model("Document", documentSchema);

export function toPublicDocument(doc: DocumentMongo) {
  return {
    id: doc.documentId,
    name: doc.name,
    document_type: doc.document_type,
    mime_type: doc.mime_type,
    size: doc.size,
    status: doc.status,
    version: doc.version,
    error: doc.error
      ? { code: doc.error.code, message: doc.error.message }
      : null,
    created_at: doc.createdAt.toISOString(),
    updated_at: doc.updatedAt.toISOString(),
  };
}