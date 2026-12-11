# DocNest

Icons: [Tabler Icons](https://tabler.io/icons) via `@tabler/icons-react`.

Next.js UI + **Express/MongoDB auth API** ([implementation brief](docs/DocNest_Cursor_Phased_Plan.md)). **Only authentication endpoints are implemented**; documents and chat APIs are not wired yet (UI screens remain for later phases).

## API (Express `server/`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness |
| `POST` | `/api/auth/signup` | Create account + session cookie |
| `POST` | `/api/auth/login` | Login + rotate session |
| `POST` | `/api/auth/logout` | Invalidate session |
| `GET` | `/api/auth/me` | Current user |

Sessions use HttpOnly `docnest_session` cookies (signed token + MongoDB record).

## Frontend ↔ auth API

```text
Sign-in / sign-up (client)     authApi.login | signup  →  POST :3000/api/auth/*
Logout (sidebar)               authApi.logout          →  POST :3000/api/auth/logout
Protected layout (server)      getCurrentUser()        →  Mongo + same session cookie

Next rewrite (:3000)  ──API_PROXY_URL──►  Express (:4000)  →  usercontroller
```

| Layer | File | Role |
| --- | --- | --- |
| UI | `src/components/docnest/AuthForm.tsx` | Calls `authApi` on submit |
| UI | `src/components/docnest/AppSidebar.tsx` | `authApi.logout()` |
| Client API | `src/lib/api/auth.ts` | Typed paths + `apiClient` (`credentials: "include"`) |
| Proxy | `next.config.ts` | `/api/*` → `API_PROXY_URL` |
| Server pages | `src/lib/server/auth.ts` | `getCurrentUser()` for `/documents` guard |

Use **`npm run dev`** (web + API). `.env.local` must include `MONGODB_URI`, `SESSION_SECRET`, and `API_PROXY_URL=http://localhost:4000`.

## Run locally

```bash
npm install
cp .env.example .env.local
# MongoDB running locally, then:
npm run dev
```

- Web: [http://localhost:3000](http://localhost:3000)
- API: [http://localhost:4000](http://localhost:4000)

`npm run dev` starts Next and the API. Next proxies `/api/*` to the API when `API_PROXY_URL` is set.

**Web only:** `npm run dev:web` (auth calls will fail unless the API is running separately and proxied).

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | Mongo connection string |
| `SESSION_SECRET` | HMAC signing secret (min 32 chars) |
| `API_PROXY_URL` | Next rewrite target (e.g. `http://localhost:4000`) |
| `WEB_ORIGIN` | CORS / Origin check for the API |
| `NEXT_PUBLIC_API_URL` | Optional direct browser API origin |
| `PORT` | API port (default `4000`) |

## Architecture

```text
src/app/(auth)           Sign-in / sign-up (calls /api/auth/*)
src/app/(app)            Protected shell — Documents/Chat UI (no backing APIs yet)
src/lib/server/mongo/    User + Session models, session helpers (shared with Express)
server/                  Express auth API
```

## Manual test (auth)

1. Sign up → land on `/documents` (data loads will fail until document APIs exist).
2. Refresh → still signed in (session cookie + Mongo).
3. Log out → redirected to sign-in; `/documents` redirects to sign-in.