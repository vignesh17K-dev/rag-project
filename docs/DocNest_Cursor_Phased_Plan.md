# DocNest — Cursor implementation brief (current)

This document tracks **what DocNest is today** and what remains. It supersedes the earlier “single chat / one document first” milestone narrative. For endpoint details see:

- [System & flow diagrams](DocNest_Flow_Diagram.md) (FE tabs, BE routes, RAG)
- [Auth API Contract](contracts/DocNest_Auth_API_Contract.md)
- [Chat API Contract](contracts/DocNest_Chat_API_Contract.md)
- [Document API Contract](contracts/DocNest_Document_API_Contract.md) (partly aspirational; note gaps below)

## Instructions for Cursor

Build incrementally against the **current** codebase (`src/` + `server/`). Prefer the contracts and this brief over obsolete single-chat assumptions. Do not invent API credentials, test results, or AI mistakes for submission. Explain changes, how to run, and how verified before expanding scope.

## Assignment context

Build a private “Chat With Your Documents” product using RAG.

Required: TypeScript throughout, Next.js and Tailwind frontend, Express backend. MongoDB for authentication and application data; **do not** use Supabase Auth. AI coding tools and ordinary libraries are allowed; a ready-made document-chat product/template is not.

Recruiter confirmed: use uploaded document contents only. Do not fetch URLs referenced inside files.

Emphasis: source-backed answers, private documents, exclusion of outdated context, long PDFs/tables, untrusted document content, proper deletion. Submission needs real commit history, deploy URL or one-command startup, README (decisions/limitations/risks), AI instructions + one caught AI error, and a short demo of the hardest-defended decision.

## Scope (as implemented)

**Multi-document and multi-chat per user** are live:

- Upload many documents (PDF, TXT, MD, CSV, DOCX; 10 MB each).
- Chat list; create chats with one or more ready documents.
- Per-chat document selection; changing selection labels prior turns `previous_version` and resets model history for those turns.
- Draft UX: `/chat/new` defers `POST /api/chats` until the first question, then SSE ask + navigate to `/chat/:chatId`.
- Streaming answers via SSE; citations schema exists but answers currently persist `sources: []` (no citation UI yet).

## Architecture (resolved)

| Layer | Choice |
| --- | --- |
| Frontend | Next.js App Router (`src/`), Tailwind, TypeScript |
| Backend | Express TypeScript (`server/`), npm workspace |
| App DB | MongoDB + Mongoose (users, sessions, documents, chats) |
| Auth | bcrypt passwords; HttpOnly `docnest_session` (14 days); Origin check on mutations |
| File storage | Private Supabase Storage bucket `documents` |
| Vectors | Pinecone (create-if-missing index) |
| Embeddings / chat LLM | Local Ollama (`nomic-embed-text`, `gemma3:1b`) |
| RAG libs | LangChain.js: splitters, Ollama, Pinecone store |
| Layout | Root Next app + `server/` workspace (not `apps/web` + `apps/api`) |

Services: `server/src/services/rag/{ingestion,retrieve,answer,createStore}.ts`.

## Product flow (as implemented)

Sign up → sign in → upload document(s) → sync index (`ready` or `failed`) → select docs → ask (SSE) → follow-ups with bounded history → optional replace/delete docs → optional new chats.

- No ready docs: upload / select CTA; composer blocked.
- Failed ingest: document listed as `failed`; not selectable for chat.
- **No `processing` status and no status polling** — ingest runs inside the upload/replace request.

## Phase status

### Phase 1 — Foundation and authentication — **done**

- Express + config validation (Zod), Mongo connection, `/api/health`, error middleware.
- User model; signup / login / logout / me; bcrypt; rate-limit login/signup only.
- Session cookie HttpOnly, Secure in prod, SameSite=lax, 14-day expiry; rotate on login; invalidate on logout.
- Protected shell: Documents + Chats; restore via `GET /api/auth/me`.

### Phase 2 — Private document upload — **done (extended)**

- Multipart upload; generated storage paths `{userId}/{documentId}/original.{ext}`.
- Types: `pdf` \| `txt` \| `md` \| `csv` \| `docx` (not PDF/TXT-only).
- Many documents per user (not one-document limit).
- Status: **`ready` \| `failed` only** (no `processing` / `updating`).
- List / details / file stream / replace / delete.
- Actual routes use `documents_details` and `documents_file` path segments (see API table).

### Phase 3 — Ingestion and indexing — **done (simplified)**

- Sync pipeline: load → `RecursiveCharacterTextSplitter` (1000 / 200 chars) → Ollama embed → Pinecone.
- PDF: page-level text via pdfjs; DOCX via mammoth; CSV row formatting; MD/TXT as UTF-8.
- Metadata on vectors: `owner_id`, `document_id`, `document_name`, optional `page`.
- No Mongo chunk collection; no async worker; no OCR.
- Ready is set when the document row is created; flipped to `failed` if ingest throws (file may remain in storage).

### Phase 4 — RAG chat — **done (multi-chat; citations deferred)**

- `POST /api/chats/:chatId/messages` streams SSE (`meta` / `token` / `done` / `error`).
- Retrieve only owner + selected ready `document_id`s; top-K configurable.
- History: last 10 user/assistant turns excluding `previous_version` / system.
- Ack short-circuit for “thanks” / “okay” style messages.
- Persist messages in embedded `Chat.messages`.
- **Not done:** validated citation IDs, source chips, `GET .../sources/:chunkId`, JSON-first ask (SSE is primary).

### Phase 5 — Replace and delete — **partial**

**Done**

- Replace: re-upload, bump `version`, delete Pinecone vectors for doc, re-ingest.
- Delete: soft/hard remove metadata, storage object, best-effort Pinecone delete; chats prune missing ids on read.

**Not done vs original brief**

- `updating` status / pause asks during replace.
- Document replace does **not** auto-label chat history (selection change does).
- Delete does **not** purge stored chat message text across chats.
- No versioned storage path `{versionId}/`; no in-flight answer epoch guard.

### Phase 6 — Submission readiness — **in progress**

- One-command local: `npm run dev` (Next + API). Requires configured `.env.local` and **local Ollama** with models pulled.
- Update README to match multi-chat + SSE (still may lag).
- Remaining: deploy URL or clearer reviewer startup, automated tests, accessibility polish, demo recording, documented AI mistake, honest limitations (Ollama dependency, no citations UI, sync ingest, delete/replace gaps).

### Phase 7 — Multi-doc / multi-chat — **done**

Originally “optional after single-chat”; implemented early:

- Chat list, create with `documentIds`, selection modal, per-chat selection, multi-doc retrieve, streaming, delete chat, selection-change history labeling.

Optional extras still open: chat search, OCR, richer tables, replace-driven context reset per affected chat, deletion-driven purge of derived answers.

## Known gaps (priority)

1. Citations: populate `sources`, validate chunk ownership, UI chips + excerpt endpoint.
2. Align Document contract with sync `ready`/`failed` (or add async `processing` + polling).
3. Replace/delete lifecycle: chat context reset on replace; purge derived chat content on delete.
4. README / env table: `OLLAMA_CHAT_MODEL`, multi-chat, SSE.
5. Submission artifacts: deploy, tests, demo, AI-error write-up.

## API outline (implemented)

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/health | Health check |
| POST | /api/auth/signup | Create account + session |
| POST | /api/auth/login | Login + rotate session |
| POST | /api/auth/logout | End session |
| GET | /api/auth/me | Current user |
| POST | /api/documents | Upload + sync ingest |
| GET | /api/documents | List own documents |
| GET | /api/documents_details/:id | Metadata |
| GET | /api/documents_file/:id | Authorized file bytes |
| PUT | /api/documents/:id/content | Replace + re-ingest |
| DELETE | /api/documents/:id | Delete document |
| GET | /api/chats | List chats |
| POST | /api/chats | Create chat |
| DELETE | /api/chats/:chatId | Delete chat |
| GET | /api/chats/:chatId/messages | History + selection + block state |
| PUT | /api/chats/:chatId/selection | Update document selection |
| POST | /api/chats/:chatId/messages | Ask (SSE) |

Not implemented: `GET /api/documents/:id/sources/:chunkId`.

## MongoDB entities (as implemented)

- **users** — name, email (unique normalized), passwordHash, timestamps.
- **sessions** — token, userId, expiresAt (TTL).
- **documents** — documentId, ownerId, name, document_type, mime_type, size, status (`ready`\|`failed`), version, error, storageBucket, storagePath, deletedAt, timestamps.
- **chats** — chatId, ownerId, title, documentIds[], embedded messages[], timestamps.

No separate `documentVersions` or `chunks` collections (vectors in Pinecone).

## Run locally

```bash
npm install
cp .env.example .env.local
# Fill MongoDB, SESSION_SECRET, Supabase, Pinecone, Ollama
ollama pull nomic-embed-text
ollama pull gemma3:1b
npm run dev
```

- Web: http://localhost:3000  
- API: http://localhost:4000  

## Visual design references

Mockups under `docs/designs/`. Prefer this brief and the contracts when mockups imply unimplemented features (e.g. rich citation panels). Multi-document selectors and chat lists **are** in scope now.

### 01 access and documents

![DocNest design reference](designs/01_access_and_documents.png)

### 02 chats and sources

![DocNest design reference](designs/02_chats_and_sources.png)

### 03 replacement and deletion

![DocNest design reference](designs/03_replacement_and_deletion.png)

### 04 document selection

![DocNest design reference](designs/04_document_selection.png)
