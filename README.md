# DocNest

Private **chat with your documents** — upload PDFs and text files, index them with RAG, and ask questions in multi-document chats with streaming answers.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), Tailwind, Tabler Icons |
| API | Express (`server/`), proxied from Next via `API_PROXY_URL` |
| App DB | MongoDB (users, sessions, documents, chats) |
| Auth | bcrypt + HttpOnly `docnest_session` cookie (14 days) |
| Files | Private Supabase Storage bucket |
| Vectors | Pinecone (metadata: `owner_id`, `document_id`, …) |
| Embeddings + chat | **Local Ollama** (`nomic-embed-text`, `gemma3:1b`) |
| RAG | LangChain.js splitters + Ollama + Pinecone |

## Prerequisites

- **Node.js 20+** and npm
- **MongoDB** (local or [Atlas](https://www.mongodb.com/atlas))
- **Supabase** project with a private Storage bucket named `documents` (file size limit ≥ 10 MB)
- **Pinecone** index with dimension **768** (matches `nomic-embed-text`)
- **Ollama** (required for upload indexing and chat) — see below

### Install Ollama

DocNest does **not** call hosted LLM APIs for RAG. Embeddings and answers run through a local Ollama server.

1. Install from [https://ollama.com](https://ollama.com) (macOS, Windows, or Linux).
2. Start Ollama (desktop app, or `ollama serve` in a terminal).
3. Pull the models used by this project:

```bash
ollama pull nomic-embed-text
ollama pull gemma3:1b
```

4. Confirm:

```bash
ollama list
# should show nomic-embed-text and gemma3:1b

curl http://127.0.0.1:11434
# Ollama is running
```

Defaults (overridable in `.env.local`):

| Variable | Default |
| --- | --- |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` |
| `OLLAMA_EMBEDDING_MODEL` | `nomic-embed-text` |
| `OLLAMA_CHAT_MODEL` | `gemma3:1b` |

Keep Ollama running whenever you upload documents or ask questions.

## Setup and run

```bash
npm install
cp .env.example .env.local
# Fill required variables (see table below), then:
npm run dev
```

- Web: [http://localhost:3000](http://localhost:3000)
- API: [http://localhost:4000](http://localhost:4000)

`npm run dev` starts Next and Express together. With `API_PROXY_URL=http://localhost:4000`, Next rewrites `/api/*` to Express so the browser stays same-origin.

**Notes**

- Auth also exists as Next Route Handlers under `src/app/api/auth/*` (e.g. Vercel UI + Mongo). Full documents/chat still need Express + Ollama.
- Web only: `npm run dev:web` (API calls fail unless Express is up and proxied).

## Environment variables

Copy from [`.env.example`](.env.example).

### Required

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Mongo connection string |
| `SESSION_SECRET` | HMAC signing secret (min 32 characters) |
| `API_PROXY_URL` | Next → Express rewrite (local: `http://localhost:4000`) |
| `WEB_ORIGIN` | CORS / Origin check for Express (local: `http://localhost:3000`) |
| `SUPABASE_URL` | Supabase project URL (server only) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server only; never expose to the browser) |
| `PINECONE_API_KEY` | Pinecone API key |
| `PINECONE_INDEX_NAME` | Pinecone index name |

### Optional (sensible defaults)

| Variable | Purpose |
| --- | --- |
| `SUPABASE_DOCUMENTS_BUCKET` | Bucket name (default `documents`) |
| `DOCUMENT_MAX_BYTES` | Upload cap (default 10 MB) |
| `OLLAMA_BASE_URL` | Ollama server URL |
| `OLLAMA_EMBEDDING_MODEL` | Embedding model |
| `OLLAMA_CHAT_MODEL` | Chat model |
| `EMBEDDING_DIMENSION` | Must match Pinecone index (default 768) |
| `RAG_TOP_K` | Chunks retrieved per ask (default 4) |
| `PORT` | Express port (default 4000) |
| `NEXT_PUBLIC_API_URL` | Optional direct browser API origin |
| `INGESTION_CHUNK_SIZE` / `INGESTION_CHUNK_OVERLAP` | Splitter knobs (default 1000 / 200) |

## How it works

```text
Sign up / sign in
  → upload document(s)  →  status processing  →  background ingest (Ollama embed → Pinecone)
  → FE polls until ready | failed
  → create / open chat, select ready docs
  → ask  →  retrieve + ChatOllama  →  SSE tokens
```

Main API surface (Express): auth, `GET|POST /api/documents`, `GET /api/documents_details/:id`, `GET /api/documents_file/:id`, replace/delete, chats list/create/messages (SSE ask), selection update.

Diagrams: [docs/DocNest_Flow_Diagram.md](docs/DocNest_Flow_Diagram.md).

## Decisions and trade-offs

| Choice | Gain | Cost |
| --- | --- | --- |
| **Local Ollama** vs hosted LLM | Privacy, no per-token API bill | Must run models locally; harder cloud deploy |
| **Express + Next rewrite** vs all-in Next on Vercel | Uploads, SSE, and background ingest on a long-lived process | Not a single serverless full-stack deploy |
| **Pinecone + metadata filters** vs self-hosted vectors | Managed search and less vector ops | Vendor dependency and cost |
| **Async ingest + FE poll** vs sync upload | Fast 201 and separate “uploaded” / “indexed” UX | More client logic; ingest can fail after the HTTP response if the process dies |
| **HttpOnly cookie sessions** vs JWT in `localStorage` | Session token not readable by JS | Same-site cookie / CORS setup; less ideal for arbitrary cross-origin clients |

## What we chose not to build

- **Citations UI** — answers stream without source chips or chunk validation; kept the ask path simple.
- **Worker queue** — in-process `scheduleIngest` is enough for local/demo; avoids Redis/Inngest ops.
- **URL fetching from docs** — product constraint: use uploaded file contents only.
- **Auto chat reset on replace** — changing chat selection already labels prior turns; replace-driven reset deferred.
- **Full Vercel RAG deploy** — Ollama plus long ingest/SSE need a long-lived API host, not serverless-only.

## Biggest risks

- **Ollama availability / hardware** — if Ollama is down or underpowered, ingest and ask fail or stall.
- **Prompt injection from untrusted documents** — retrieved chunks are injected into the model context; malicious file text can steer answers.
- **Small chat model quality** — `gemma3:1b` is lightweight; answers can be shallow or inconsistent on hard questions.
- **No citation verification** — users cannot click through to grounded excerpts; harder to catch hallucinations.

## AI setup

- [x] **AI setup actually used:** Cursor (agents / Composer) with main prompts in [`docs/AI_SETUP.md`](docs/AI_SETUP.md). Planning briefs live under [`docs/`](docs/) (phased plan, API contracts, flow diagram). No `CLAUDE.md` or custom Cursor rules. Root [`AGENTS.md`](AGENTS.md) is Next.js-generated agent rules only — not the product brief.
- [x] **One genuine AI mistake:** documented in [`docs/AI_SETUP.md`](docs/AI_SETUP.md) (hosted Gemini/Groq detour failed → reverted to local Ollama; catch, fix, verify).

## Manual smoke test

1. Sign up → land on Documents; refresh stays signed in; log out redirects to sign-in.
2. With Ollama + Supabase + Pinecone configured: upload PDF/TXT/MD/CSV/DOCX → toast uploaded → status `processing` → `ready` (or `failed`).
3. Create a chat, select ready docs, ask a question → SSE streamed answer.
4. Change document selection → prior turns labeled as previous version; new asks use the new set.
5. Another user cannot open your document id (404).
