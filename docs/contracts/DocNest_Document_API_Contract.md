# DocNest — Document API Contract

## Scope and authentication

Initial scope: one document and one chat per user. Express handles authentication and ownership, MongoDB stores metadata, and a private Supabase Storage bucket stores files. Ingestion and retrieval are internal backend services.

All endpoints require a valid session cookie. Browser API requests must include credentials. Validate origins/CSRF for mutations. Derive ownership exclusively from the verified session; never trust client-supplied owner IDs. Return 404 for nonexistent documents and documents owned by another user.

## File storage and free-plan limits

Use **Supabase Storage** for actual PDF/TXT files and **MongoDB** for document metadata, users, sessions and chats. Supabase Auth and GridFS are not required for this design.

Create a private bucket named `documents`. Inside that bucket, use a generated object key:

```text
{userId}/{documentId}/{versionId}/original.pdf
```

Use `original.txt` for TXT files. Each replacement gets a new version ID and object key; do not overwrite the currently active file in place. Express validates the session, ownership and file before upload, and handles authorized file streaming and deletion.

### Supabase Free plan

Limits checked on 11 December 2026:

| Item | Free-plan allowance |
| --- | --- |
| Total file storage | 1 GB |
| Maximum individual file size | 50 MB |
| Monthly uncached egress | 5 GB |
| Inactivity | Free projects may pause after one week of inactivity |

The application's upload limit remains **10 MB per file**, below the provider's 50 MB maximum. Apply the application limit in both Express and the bucket configuration. Storage allowance includes retained versions and files awaiting cleanup; monitor usage and clean up obsolete/failed objects. Stay within the free allowances; the free plan is not unlimited. Check project availability before a reviewer demo.

Official references (provider limits may change):

- [Supabase pricing](https://supabase.com/pricing)
- [Storage pricing](https://supabase.com/docs/guides/storage/pricing)
- [Storage upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits)

### Internal MongoDB storage metadata

Store the bucket and object key with the corresponding document version. These internal fields are not part of the public Document response:

```json
{
  "owner_id": "user_123",
  "document_id": "doc_123",
  "version_id": "ver_1",
  "storage_bucket": "documents",
  "storage_path": "user_123/doc_123/ver_1/original.pdf",
  "name": "policy.pdf",
  "document_type": "pdf",
  "status": "processing"
}
```

Keep the privileged Supabase secret/service-role key only in backend environment variables. Never expose it in browser code, API responses or the repository. Since this design uses MongoDB-backed authentication, Express must enforce ownership on every privileged storage operation. Prefixing a path with a user ID does not itself enforce authorization.

## Document object

```json
{
  "id": "doc_123",
  "name": "policy.pdf",
  "document_type": "pdf",
  "mime_type": "application/pdf",
  "size": 245000,
  "status": "ready",
  "version": 1,
  "error": null,
  "created_at": "2026-12-11T08:00:00.000Z",
  "updated_at": "2026-12-11T08:01:00.000Z"
}
```

| Field | Contract |
| --- | --- |
| id | Stable logical document ID; retained on replacement |
| name | Original filename of the active version |
| document_type | `pdf` or `txt`; derived from the validated file |
| mime_type | `application/pdf` or `text/plain` |
| size | File size in bytes |
| status | `processing`, `ready`, `failed`, `updating`, or `update_failed` |
| version | Active indexed version number; null until initial indexing succeeds |
| error | Null or an object with `code` and `message` |
| created_at / updated_at | UTC ISO 8601 timestamps |

Before initial indexing completes, file metadata describes the initial upload. During replacement, metadata describes the previous active version until the replacement succeeds. Never return raw storage paths or credentials.

## Endpoint summary

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | /api/documents | Upload initial document |
| GET | /api/documents | List own document |
| GET | /api/documents/:id | Metadata and processing status |
| GET | /api/documents/:id/file | Preview or download file |
| PUT | /api/documents/:id/content | Replace or retry document |
| DELETE | /api/documents/:id | Revoke access and initiate cleanup |

## 1. Upload document

```http
POST /api/documents
Content-Type: multipart/form-data
```

| Request field | Type | Required |
| --- | --- | --- |
| file | PDF/TXT file | Yes |

Proposed configurable maximum size: 10 MB. Validate extension, MIME type and actual content as appropriate. The backend determines `document_type`; the client does not set it. Use generated storage keys.

### Response: 202 Accepted

```json
{
  "document": {
    "id": "doc_123",
    "name": "policy.pdf",
    "document_type": "pdf",
    "mime_type": "application/pdf",
    "size": 245000,
    "status": "processing",
    "version": null,
    "error": null,
    "created_at": "2026-12-11T08:00:00.000Z",
    "updated_at": "2026-12-11T08:00:00.000Z"
  }
}
```

Return 202 only after the file and recoverable processing state are persisted. Mark ready only after extraction, chunking, embedding and indexing complete. Reject a second active document with `409 DOCUMENT_LIMIT_REACHED`; use replacement instead. Enforce this restriction under concurrent requests.

## 2. List documents

```http
GET /api/documents
```

### Response: 200 OK

```json
{
  "documents": [
    {
      "id": "doc_123",
      "name": "policy.pdf",
      "document_type": "pdf",
      "mime_type": "application/pdf",
      "size": 245000,
      "status": "ready",
      "version": 1,
      "error": null,
      "created_at": "2026-12-11T08:00:00.000Z",
      "updated_at": "2026-12-11T08:01:00.000Z"
    }
  ]
}
```

Return `{"documents": []}` when empty. Initially the array contains at most one document. Deleted documents are excluded.

## 3. Get metadata and processing status

```http
GET /api/documents/:id
```

### Response: 200 OK

Return `{ "document": <Document object> }`, using the schema above. The frontend polls this endpoint while processing/updating, stopping on ready or failure and cleaning up polling when leaving the screen.

A processing failure is still a successful metadata request: return 200 with `status: "failed"` or `"update_failed"` and an error such as:

```json
{
  "code": "EXTRACTION_FAILED",
  "message": "No readable text was found in this document."
}
```

This object appears in the document's `error` field. Do not expose internal stack traces or provider secrets.

## 4. Preview or download file

```http
GET /api/documents/:id/file?download=false
```

| Query parameter | Values | Default |
| --- | --- | --- |
| download | `true`, `false` | `false` |

### Response: 200 OK — file bytes

```http
Content-Type: application/pdf
Content-Disposition: inline; filename="policy.pdf"
Cache-Control: private, no-store
```

Use `Content-Disposition: attachment` for `download=true`. Sanitize/encode filenames safely for response headers. Express streams the private file after checking ownership; this contract does not expose public storage URLs.

Serve only the ready active version. Return `409 DOCUMENT_NOT_READY` for processing, failed, updating or update_failed documents. Deleted or unauthorized documents return 404.

## 5. Replace or retry document

```http
PUT /api/documents/:id/content
Content-Type: multipart/form-data
```

| Request field | Type | Required |
| --- | --- | --- |
| file | Replacement PDF/TXT | Yes |

Apply the same validation as initial upload. This endpoint also retries a failed initial upload or failed replacement by accepting the file again. Reject concurrent processing/replacement with `409 DOCUMENT_BUSY`.

### Response: 202 Accepted

```json
{
  "document": {
    "id": "doc_123",
    "name": "policy.pdf",
    "document_type": "pdf",
    "mime_type": "application/pdf",
    "size": 245000,
    "status": "updating",
    "version": 1,
    "error": null,
    "created_at": "2026-12-11T08:00:00.000Z",
    "updated_at": "2026-12-11T09:00:00.000Z"
  }
}
```

- Retain the document ID and same chat.
- Process the candidate under a separate internal version ID.
- Pause chat questions and file access during replacement and after replacement failure.
- Activate the candidate atomically after successful indexing; update filename/type/size, increment the active version and set ready.
- A retry without a previous active version uses processing and version null; its first successful active version is 1.
- After successful replacement, reset model conversation context. Retain older visible messages with Previous version labels and a document-update divider.
- Remove obsolete files/chunks/vectors through reliable cleanup. Old source previews become unavailable.
- Guard in-flight answers against version changes; stale answers must not be saved or returned.
- On failure, set update_failed; do not silently answer from the previous version. Explicit rollback is outside this scope.

## 6. Delete document

```http
DELETE /api/documents/:id
```

### Response: 202 Accepted

```json
{
  "id": "doc_123",
  "status": "deleting",
  "message": "Document access has been revoked. Cleanup is in progress."
}
```

`deleting` is a deletion acknowledgement status, not a value returned by the normal document object.

Before responding, persist the deletion marker and revoke retrieval/file/source access. Exclude the document from list responses; metadata/file/source endpoints subsequently return 404. Repeated DELETE requests return 404 once the document is hidden.

Cleanup removes originals, all versions, extracted text, chunks, embeddings, caches and associated single-chat history, including stored answer text and citation excerpts. Deny access to affected chat content immediately while physical cleanup proceeds. Cancel or guard background ingestion writes so jobs cannot recreate deleted data. Retry failed cleanup internally; 202 acknowledges initiation rather than completed physical cleanup. Document backup/provider retention limitations honestly.

## Shared error response

```json
{
  "error": {
    "code": "UNSUPPORTED_FILE_TYPE",
    "message": "Only PDF and TXT files are supported."
  }
}
```

| HTTP status | Example codes |
| --- | --- |
| 400 | FILE_REQUIRED, INVALID_DOCUMENT_ID, INVALID_FILE |
| 401 | UNAUTHENTICATED |
| 403 | INVALID_ORIGIN, CSRF_FAILED |
| 404 | DOCUMENT_NOT_FOUND |
| 409 | DOCUMENT_LIMIT_REACHED, DOCUMENT_BUSY, DOCUMENT_NOT_READY |
| 413 | FILE_TOO_LARGE |
| 415 | UNSUPPORTED_FILE_TYPE |
| 429 | RATE_LIMITED |
| 500 | INTERNAL_ERROR |
| 503 | STORAGE_UNAVAILABLE |

An invalid ID format is 400. A well-formed ID that is missing or belongs to another user is 404. Do not reveal another user's document existence.

## Related chat integration

The citation excerpt endpoint is implemented with chat:

```http
GET /api/documents/:id/sources/:chunkId
```

It verifies ownership, ready status, active version and chunk association. It must never expose another user's chunks or removed versions. Extraction, chunking, embedding and vector search do not require public API endpoints.
