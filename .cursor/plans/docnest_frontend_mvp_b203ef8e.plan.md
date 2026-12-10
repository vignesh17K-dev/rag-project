---
name: DocNest frontend MVP
overview: "Implement DocNest as a Next.js-only MVP: auth, one document, and one chat UI styled like the package mockups, backed by in-app mock `/api/*` Route Handlers and an in-memory store so a real Express API can replace it later without UI rewrites."
todos:
  - id: foundation
    content: Design tokens, shared UI components, apiClient, docs assets, .env.example
    status: pending
  - id: auth-mock
    content: Mock auth Route Handlers + sign-in/sign-up + protected (app) shell
    status: pending
  - id: documents-mock
    content: Document upload/list handlers with processing simulation + Documents page/modal
    status: pending
  - id: chat-mock
    content: Chat messages handlers with fixture-based answers + Chat page + source panel
    status: pending
  - id: lifecycle-mock
    content: Replace/delete handlers + modals, chat banners, version reset UI
    status: pending
  - id: readme-verify
    content: README, lint/build, manual MVP verification checklist
    status: pending
isProject: false
---

# DocNest frontend-only MVP plan

## Goals and constraints

- **In scope:** TypeScript, Next.js App Router, Tailwind ([`src/app/`](src/app/)), UI aligned with the zip mockups (sidebar, purple primary, document + chat flows).
- **Out of scope:** Express, MongoDB, real RAG/embeddings, file storage, and Phase 7 UI (chat list, multi-document selection modal, “Chat with selected”).
- **MVP product rules** (from [brief](file:///Users/vignesh/Downloads/DocNest_Cursor_Package.zip)): each user has **one document** and **one chat**; multiple turns allowed; no chat list.
- **Mock API:** Same routes and JSON shapes as the brief’s API outline, implemented as **Next.js Route Handlers** under `src/app/api/**` plus a small **in-memory store** (dev-only). Frontend uses a single `apiClient` with `credentials: 'include'`. Later, point `NEXT_PUBLIC_API_URL` at Express and delete/replace handlers.

```mermaid
flowchart LR
  subgraph web [Next.js app]
    pages[App Router pages]
    client[apiClient]
    handlers[Route Handlers /api]
    store[(inMemoryStore)]
  end
  pages --> client
  client --> handlers
  handlers --> store
```

## Design reference assets

- Copy mock images into [`docs/designs/`](docs/designs/) and the brief into [`docs/DocNest_Cursor_Phased_Plan.md`](docs/DocNest_Cursor_Phased_Plan.md) for traceability (no runtime dependency).
- **Visual language:** left sidebar (logo, Documents / Chat, user + Logout), light gray canvas, indigo/violet primary buttons, status pills (Ready / Processing / Failed), modals for upload / replace / delete.
- **MVP layout deltas vs mockups:** Documents shows **one card** (not a multi-row table with checkboxes); Chat is a **single route** (no `/chats` list or “Start new chat” modal). Replace/delete and source panel still follow screenshots `01`, `02` (single thread), and `03`.

## Dependencies (minimal)

- `lucide-react` — icons matching mockups.
- `zod` — shared request/response validation in handlers and forms.
- Optional: `@radix-ui/react-dialog` (or hand-rolled modal) for upload/replace/delete accessibility.

No MSW needed if Route Handlers own `/api/*`.

## Folder layout (target)

| Area | Path |
|------|------|
| Auth pages | `src/app/(auth)/sign-in`, `sign-up` |
| Protected app | `src/app/(app)/layout.tsx` → `documents`, `chat` |
| UI primitives | `src/components/ui/*`, `src/components/docnest/*` |
| API types + client | `src/lib/api/types.ts`, `src/lib/api/client.ts` |
| Mock persistence | `src/lib/server/store.ts` (in-memory Maps; documented as non-durable) |
| Mock auth | `src/lib/server/session.ts` (opaque cookie → userId; rotate on login) |
| Handlers | `src/app/api/health`, `auth/*`, `documents/*`, `chat/messages` |

## Implementation phases

### Phase A — Foundation and design system

- Update [`src/app/globals.css`](src/app/globals.css) with DocNest tokens (background, sidebar, primary, status colors) and metadata in [`src/app/layout.tsx`](src/app/layout.tsx) (`DocNest` title).
- Build reusable pieces: `AppSidebar`, `Button`, `Input`, `FieldError`, `StatusBadge`, `Modal`, `PageHeader`.
- Add `src/lib/api/client.ts` with typed `get/post/put/delete` helpers and centralized error parsing.
- Add `GET /api/health` and `.env.example` with `SESSION_SECRET` (for signing mock session cookie) — no real secrets committed.

### Phase B — Phase 1 (auth) — UI + mock API

**Handlers** (mirror brief):

- `POST /api/auth/signup` — name, email, password; duplicate email → 409; hash password with `bcryptjs` (keeps shapes realistic even in mock).
- `POST /api/auth/login` — generic 401 on failure; set HttpOnly session cookie.
- `POST /api/auth/logout` — clear session.
- `GET /api/auth/me` — return `{ id, name, email }` or 401.

**UI:**

- Sign-in / sign-up pages per mockup `01`: inline validation, loading/errors, password visibility toggle, cross-links between pages.
- `(app)` layout: guard via server component calling `me` or client bootstrap; redirect unauthenticated users to `/sign-in`.
- Sidebar footer: user name + Logout.

**Verify:** signup → login → refresh stays signed in → logout blocks `/documents`.

### Phase C — Phase 2 (one document) — UI + mock API

**Handlers:**

- `POST /api/documents` — multipart PDF/TXT; enforce ~10 MB and types; reject second active doc with clear 409 message.
- `GET /api/documents` — array of 0 or 1 item for current user.
- `GET /api/documents/:id` — status metadata; 403/404 for other users’ IDs.
- Simulate **processing → ready** (or **failed**) with `setTimeout` / persisted job flags in store; `GET` drives polling.

**UI** (`/documents`):

- Empty state + “Upload document” (mockup `01` screen 03).
- Upload modal: drag/drop + file picker, validation messages, cancel/upload.
- Single **document card**: name, status badge, processing sub-states (“Extracting text”, “Indexing”), Retry on failed.
- Actions menu: **Replace** / **Delete** wired in Phase E; disabled where inappropriate.

**Chat entry:** `/chat` without a ready doc shows CTA linking to Documents upload (mockup `02` screen 07 style, single-chat copy).

**Verify:** upload valid/invalid files; user B cannot access user A’s doc ID (manual two-browser or incognito).

### Phase D — Phase 4 (single-chat RAG UI) — mock answers

**Handlers:**

- `GET /api/chat/messages` — ordered history for user’s single chat.
- `POST /api/chat/messages` — body `{ question }`; enforce ready document; return brief-shaped response:

```json
{
  "answer": "... [1]",
  "sources": [{ "citationId": "1", "documentName": "...", "page": 3, "excerpt": "..." }]
}
```

- Mock “RAG”: keyword/heuristic matching against a **fixture excerpt map** keyed by document version (good enough for demo; comment in README that production replaces this).
- Insufficient-info answers when no match; disable composer while document not `ready` or while `updating`.

**UI** (`/chat`):

- Header: document name + version chip.
- Message list (user right, assistant left), loading and error states, disabled composer when blocked.
- **Source chips** open right-hand **excerpt panel** (filename, page, quoted text) — text panel only; PDF highlight is optional polish.
- Poll or revalidate messages after send; history survives refresh via `GET`.

**Verify:** supported question shows citation; nonsense question shows insufficient information; follow-up sends without client-supplied `userId`/`documentId`.

### Phase E — Phase 5 (replace + delete) — lifecycle UI

**Handlers:**

- `PUT /api/documents/:id/content` — new version; status `updating` → pause chat; on success bump `versionId`, increment chat **contextEpoch**, append system message (“Document updated…”); old messages labeled **Previous version** in API metadata for UI.
- `DELETE /api/documents/:id` — purge doc, versions, chunks, and **document-derived assistant content** from stored messages; chat shows system state “Document deleted…”

**UI** (mockup `03`):

- Replace modal with warning that questions pause during update; chat banner “Updating…” and disabled input.
- Failed replacement: red status on card + Retry.
- After success: divider in thread with version reset copy; new answers cite new version.
- Delete confirmation modal; post-delete empty chat with upload CTA.

**Verify:** replace changes mocked answer excerpt; in-flight request guard simulated by rejecting POST while `updating`; delete removes sources from API responses.

### Phase F — README and polish

- [`README.md`](README.md): frontend-only scope, `npm run dev`, env vars, mock limitations, how to swap to real API, and manual test checklist (two accounts, upload, chat, replace, delete).
- Responsive pass: sidebar collapses or stacks on narrow widths; focus traps in modals; keyboard submit on forms.
- Run `npm run lint` and `npm run build` before calling MVP done.

## Swapping to a real backend later

- Introduce `NEXT_PUBLIC_API_URL`; when set, `apiClient` targets external origin (with CORS/credentials documented).
- Remove or gate `src/app/api/**` mock handlers and `inMemoryStore`.
- Keep `src/lib/api/types.ts` as the contract shared with Express.

## What we are explicitly not building now

- Chat list, search conversations, “Start new chat” / document multi-select ([`04_document_selection.png`](docs/designs/04_document_selection.png)).
- Decorative “All systems operational” unless backed by real `GET /api/health` (health endpoint only; no fake green banner required).
- Real file binaries served from `GET /api/documents/:id/file` (optional stub 501 or omit until backend exists).