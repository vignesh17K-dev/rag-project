# DocNest (frontend MVP)

Icons: [Tabler Icons](https://tabler.io/icons) via `@tabler/icons-react`.

Private “chat with your document” UI built with **Next.js App Router**, **Tailwind CSS**, and **TypeScript**. This milestone is **frontend-only**: mock `/api/*` Route Handlers and an **in-memory store** implement the same JSON shapes as the [implementation brief](docs/DocNest_Cursor_Phased_Plan.md), so you can later point the client at a real Express API without rewriting the UI.

## Product rules (MVP)

- One user → **one chat** (many turns); **multiple documents** in the library.
- Select **ready** documents on the Documents table, then **Chat with selected**.
- No chat list or multi-thread UI (see `docs/designs/` mockups).
- Mock answers use keyword/heuristic matching against fixture excerpts and uploaded TXT content—not real RAG.

## Auth (mock)

Signup/sign-in **do not call a real auth backend**. Submitting the form sets a `docnest_mock_auth` cookie and signs you in as the user in `src/lib/mock/user.ts`. Document/chat mock APIs run as that same user. Routes under `src/app/api/auth/login|signup|logout` return `501` (disabled).

## Run locally

```bash
npm install
cp .env.example .env.local   # optional; SESSION_SECRET placeholder
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `SESSION_SECRET` | Documented for future signed sessions (mock uses opaque in-memory session IDs today). |
| `NEXT_PUBLIC_API_URL` | When set, `apiClient` calls an external API origin instead of same-origin handlers. |

## Architecture

```text
src/app/(auth)     Sign-in / sign-up
src/app/(app)      Protected shell (Documents, Chat)
src/app/api        Mock Route Handlers
src/lib/api        Shared types + apiClient (credentials: include)
src/lib/server     In-memory store, session cookies, mock RAG
```

**Swap to Express later:** set `NEXT_PUBLIC_API_URL`, implement the same routes/types on the backend, then remove or gate `src/app/api/**` and `src/lib/server/store.ts`.

## Mock limitations

- Data resets when the dev server restarts.
- PDF text is **simulated** (not parsed); TXT files use real file text.
- `POST /api/documents/:id/retry` is a mock-only helper to re-run failed processing.
- No file download endpoint (`GET .../file`) in this MVP.

## Manual test checklist

1. **Auth:** Sign up, refresh (stay signed in), log out (blocked from `/documents`).
2. **Upload:** Valid PDF/TXT; reject >10 MB or wrong type; filename containing `fail` forces failed status.
3. **Isolation:** Second browser account cannot read another user’s document ID.
4. **Chat:** Ask about “refund” → cited answer; nonsense → insufficient information.
5. **Replace:** Upload replacement → banner “Updating…”, version divider, refund window changes (30 → 15 days in fixtures).
6. **Delete:** Confirm → system message, composer disabled, prior assistant sources removed from API.

## Design references

Mock screenshots live under `docs/designs/`. The MVP uses a single document card and single `/chat` route (not the multi-chat screens in `04_document_selection.png`).