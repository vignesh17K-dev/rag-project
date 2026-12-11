# DocNest — Chat API Contract

## Scope and authentication

DocNest supports **multiple chats per user**, each with one or more selected documents. All chat endpoints require a valid session cookie. Derive ownership from the verified session; never trust client-supplied owner IDs. Return `404 CHAT_NOT_FOUND` for missing chats and chats owned by another user (do not reveal cross-user existence).

RAG (retrieve → answer) runs only on the Express backend. The browser never calls the model or vector store directly.

Related: [Document API Contract](./DocNest_Document_API_Contract.md), [Auth API Contract](./DocNest_Auth_API_Contract.md).

## Objects

### Chat summary

```json
{
  "id": "chat_ryixwicxDW36Dd1r",
  "title": "What is the refund policy?",
  "documentIds": ["doc_oraHXDblMloMGdlc"],
  "messageCount": 4,
  "updated_at": "2026-12-11T12:00:00.000Z",
  "created_at": "2026-12-11T11:55:00.000Z"
}
```

| Field | Contract |
| --- | --- |
| id | Stable chat id (`chat_…`) |
| title | Display title; defaults to `"New chat"` until first question |
| documentIds | Ordered list of selected document ids owned by the user |
| messageCount | Number of stored messages (all roles) |
| created_at / updated_at | UTC ISO 8601 |

### Chat document meta

```json
{
  "id": "doc_oraHXDblMloMGdlc",
  "originalName": "policy.pdf",
  "status": "ready",
  "versionId": null,
  "versionNumber": 1
}
```

Only documents still owned and not soft-deleted appear. Missing ids are pruned from the chat on read.

### Message

```json
{
  "id": "msg_abc123",
  "role": "assistant",
  "content": "According to the selected documents…",
  "sources": [],
  "label": "previous_version",
  "createdAt": "2026-12-11T12:01:00.000Z"
}
```

| Field | Contract |
| --- | --- |
| id | Message id |
| role | `user`, `assistant`, or `system` |
| content | Message text |
| sources | Optional citation array (may be empty; streaming answers currently persist `[]`) |
| label | Optional; `previous_version` marks turns before a document-selection change |
| createdAt | UTC ISO 8601 |

### Messages payload

Returned by get-messages and update-selection:

```json
{
  "chat": { "...": "Chat summary" },
  "messages": [],
  "documents": [],
  "chatBlocked": true,
  "blockReason": "Select at least one document to ask questions."
}
```

| Field | Contract |
| --- | --- |
| chatBlocked | `true` when no selected docs or none are `ready` |
| blockReason | Human-readable reason when blocked; otherwise `null` |

## Conversation / RAG rules

- Only `ready` selected documents are used for retrieval.
- LLM history uses the last **10** user/assistant turns, skipping `system` and `previous_version` messages.
- Short acknowledgments (e.g. “thanks”, “okay”) may short-circuit RAG with a fixed reply.
- Changing document selection after messages exist labels prior user/assistant turns `previous_version` and appends a system notice; those prior turns are excluded from future LLM history.
- Draft UX may create the chat on the first question (`POST /api/chats` then stream); the contract still treats create and ask as separate endpoints.

## Endpoint summary

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /api/chats | List own chats |
| POST | /api/chats | Create chat with document selection |
| DELETE | /api/chats/:chatId | Delete chat |
| GET | /api/chats/:chatId/messages | Messages + selection + block state |
| PUT | /api/chats/:chatId/selection | Update selected documents |
| POST | /api/chats/:chatId/messages | Ask a question (SSE stream) |

All routes require session middleware.

## 1. List chats

```http
GET /api/chats
```

### Response: 200 OK

```json
{
  "chats": [
    {
      "id": "chat_ryixwicxDW36Dd1r",
      "title": "What is the refund policy?",
      "documentIds": ["doc_oraHXDblMloMGdlc"],
      "messageCount": 4,
      "updated_at": "2026-12-11T12:00:00.000Z",
      "created_at": "2026-12-11T11:55:00.000Z"
    }
  ],
  "status": "success",
  "message": "Chats fetched successfully."
}
```

Sorted by `updated_at` descending. Empty list → `{ "chats": [] }`.

## 2. Create chat

```http
POST /api/chats
Content-Type: application/json
```

### Request body

```json
{
  "title": "New chat",
  "documentIds": ["doc_oraHXDblMloMGdlc"]
}
```

| Field | Required | Rules |
| --- | --- | --- |
| title | No | Trimmed; default `"New chat"` |
| documentIds | Yes | Non-empty array of owned document ids |

### Response: 201 Created

```json
{
  "chat": {
    "id": "chat_ryixwicxDW36Dd1r",
    "title": "New chat",
    "documentIds": ["doc_oraHXDblMloMGdlc"],
    "messageCount": 0,
    "updated_at": "2026-12-11T11:55:00.000Z",
    "created_at": "2026-12-11T11:55:00.000Z"
  },
  "status": "success",
  "message": "Chat created successfully."
}
```

Empty selection → `400 INVALID_REQUEST`. Unknown/foreign document ids → `404 DOCUMENT_NOT_FOUND`. Invalid id format → `400 INVALID_DOCUMENT_ID`.

## 3. Delete chat

```http
DELETE /api/chats/:chatId
```

### Response: 200 OK

```json
{
  "id": "chat_ryixwicxDW36Dd1r",
  "status": "success",
  "message": "Chat deleted successfully."
}
```

Hard-deletes the chat document and its messages. Does not delete underlying user documents or Pinecone vectors. Missing/unauthorized → `404 CHAT_NOT_FOUND`. Invalid id → `400 INVALID_CHAT_ID`.

## 4. Get messages

```http
GET /api/chats/:chatId/messages
```

### Response: 200 OK

Returns the **Messages payload** (chat, messages, documents, chatBlocked, blockReason).

Prunes `documentIds` that no longer exist before responding.

## 5. Update document selection

```http
PUT /api/chats/:chatId/selection
Content-Type: application/json
```

### Request body

```json
{
  "documentIds": ["doc_oraHXDblMloMGdlc", "doc_other123"]
}
```

`documentIds` must be an array of strings (may be empty). Empty selection blocks asking until docs are selected again.

When the selection **changes** and the chat already has non-system messages:

1. Existing user/assistant messages receive `label: "previous_version"`.
2. A `system` message is appended:  
   `Documents updated. Messages above were based on the previous document selection.`

### Response: 200 OK

Messages payload after save.

## 6. Ask question (SSE)

```http
POST /api/chats/:chatId/messages
Content-Type: application/json
Accept: text/event-stream
```

### Request body

```json
{
  "question": "What is the refund window?"
}
```

| Field | Required | Rules |
| --- | --- | --- |
| question | Yes | Non-empty trimmed string |

### Preconditions

- At least one selected document must exist and be `ready`.
- Otherwise → `409 CHAT_BLOCKED` (JSON error, stream not started).

### Response: 200 OK — Server-Sent Events

```http
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
Connection: keep-alive
```

Each event is `data: <json>\n\n`.

#### Event: `meta` (first)

```json
{
  "type": "meta",
  "assistantMessageId": "msg_asst_1",
  "userMessageId": "msg_user_1"
}
```

The user message is persisted **before** streaming. If the title was `"New chat"`, it becomes a truncated form of the question (max 60 characters).

#### Event: `token` (zero or more)

```json
{
  "type": "token",
  "text": "According "
}
```

#### Event: `done` (success)

```json
{
  "type": "done",
  "message": {
    "id": "msg_asst_1",
    "role": "assistant",
    "content": "According to the selected documents…",
    "createdAt": "2026-12-11T12:01:05.000Z"
  },
  "answer": "According to the selected documents…",
  "sources": []
}
```

Assistant message is persisted with the full answer. Stream then ends.

#### Event: `error` (stream failure after headers)

```json
{
  "type": "error",
  "message": "Could not generate an answer: …"
}
```

User message may already be saved; assistant message is not saved on stream error. Client should surface the error and allow retry.

### Client behavior

- Prefer SSE (`askStream`) for the composer.
- Show an optimistic user bubble and a thinking/streaming assistant bubble using ids from `meta`.
- On first draft question, create the chat then call this endpoint; navigate to `/chat/:chatId` without wiping in-memory messages when possible.

## Shared error response

Structured errors (most chat routes):

```json
{
  "error": {
    "code": "CHAT_BLOCKED",
    "message": "Select at least one document to ask questions."
  }
}
```

| HTTP status | Example codes |
| --- | --- |
| 400 | INVALID_REQUEST, INVALID_CHAT_ID, INVALID_DOCUMENT_ID |
| 401 | UNAUTHENTICATED |
| 403 | INVALID_ORIGIN |
| 404 | CHAT_NOT_FOUND, DOCUMENT_NOT_FOUND |
| 409 | CHAT_BLOCKED |
| 500 | INTERNAL_ERROR |
| 503 | Provider / storage unavailable during RAG |

SSE mid-stream failures use the `error` event rather than an HTTP error status once headers are sent.
