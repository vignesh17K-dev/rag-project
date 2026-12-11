# DocNest

Icons: [Tabler Icons](https://tabler.io/icons) via `@tabler/icons-react`.

Next.js UI + **Express/MongoDB API** ([implementation brief](docs/DocNest_Cursor_Phased_Plan.md)). Auth, documents, and **simple LangChain ingestion** (Python-script style) are implemented; chat answering is not wired yet.

## API (Express `server/`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness |
| `POST` | `/api/auth/signup` | Create account + session cookie |
| `POST` | `/api/auth/login` | Login + rotate session |
| `POST` | `/api/auth/logout` | Invalidate session |
| `GET` | `/api/auth/me` | Current user |
| `POST` | `/api/documents` | Upload initial document (201, one per user) |
| `GET` | `/api/documents` | List own documents |
| `GET` | `/api/documents/:id` | Metadata / processing status |
| `GET` | `/api/documents/:id/file` | Stream file (`?download=true` optional) |
| `PUT` | `/api/documents/:id/content` | Replace or retry with new file (200) |
| `DELETE` | `/api/documents/:id` | Remove metadata + storage object (200) |

Sessions use HttpOnly `docnest_session` cookies (signed token + MongoDB record).

Document files are stored in a **private Supabase Storage** bucket; MongoDB holds metadata. On upload/replace the API also runs the Python-style pipeline sync:

```text
load file → RecursiveCharacterTextSplitter(1000, 200) → Ollama embeddings → PineconeStore.fromDocuments
```

See `server/src/services/rag/` (`createStore.ts`, `ingestion.ts`, `retrieve.ts`). Use `retrieve({ query, config })` for similarity search. No worker/jobs.

Requires local Ollama with the embedding model pulled, e.g. `ollama pull nomic-embed-text`.

## Frontend ↔ API

```text
Sign-in / sign-up (client)     authApi.login | signup  →  POST :3000/api/auth/*
Documents UI                 apiClient                 →  /api/documents*
Next rewrite (:3000)  ──API_PROXY_URL──►  Express (:4000)
```

Use **`npm run dev`** (web + API). `.env.local` needs MongoDB, session secret, API proxy, Supabase, Ollama (optional URL/model), and Pinecone credentials (see `.env.example`).

## Run locally

```bash
npm install
cp .env.example .env.local
# MongoDB + Supabase bucket `documents` (private, ≥10 MB file limit), then:
npm run dev
```

- Web: [http://localhost:3000](http://localhost:3000)
- API: [http://localhost:4000](http://localhost:4000)

`npm run dev` starts Next and the API. Next proxies `/api/*` to the API when `API_PROXY_URL` is set.

**Web only:** `npm run dev:web` (API calls fail unless Express is running separately and proxied).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Mongo connection string |
| `SESSION_SECRET` | HMAC signing secret (min 32 chars) |
| `API_PROXY_URL` | Next rewrite target (e.g. `http://localhost:4000`) |
| `WEB_ORIGIN` | CORS / Origin check for the API |
| `SUPABASE_URL` | Supabase project URL (server only) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server only; never expose to browser) |
| `SUPABASE_DOCUMENTS_BUCKET` | Storage bucket name (default `documents`) |
| `DOCUMENT_MAX_BYTES` | Per-file upload cap (default 10 MB) |
| `OLLAMA_BASE_URL` | Ollama server (default `http://127.0.0.1:11434`) |
| `OLLAMA_EMBEDDING_MODEL` | Embedding model (default `nomic-embed-text`) |
| `EMBEDDING_DIMENSION` | Must match Pinecone index (default 768) |
| `PINECONE_API_KEY` | Pinecone API key |
| `PINECONE_INDEX_NAME` | Existing Pinecone index name |
| `NEXT_PUBLIC_API_URL` | Optional direct browser API origin |
| `PORT` | API port (default `4000`) |

## Architecture

```text
src/app/(auth)           Sign-in / sign-up
src/app/(app)            Documents / Chat UI (chat APIs pending)
src/lib/server/mongo/    User, Session, Document models (shared with Express)
server/                  Express API (auth, documents, Supabase storage)
```

## Manual test

**Auth**

1. Sign up → land on `/documents`.
2. Refresh → still signed in.
3. Log out → `/documents` redirects to sign-in.

**Documents** (requires Supabase bucket + env)

1. Upload PDF or TXT → immediate `ready`.
2. Upload a second file → both appear in the list.
3. Replace → `ready` with higher `version`.
4. Delete → removed from list; metadata/file return 404.
5. Sign in as another user → cannot access the first user’s document id (404).