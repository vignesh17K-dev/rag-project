# DocNest — AI setup (Cursor)

This is the AI setup actually used for DocNest. There is no `CLAUDE.md` and no custom `.cursor/rules` file. Work was done in **Cursor** (agents / Composer) against the planning docs below.

Root [`AGENTS.md`](../AGENTS.md) (and `docs/AGENTS.md`) is **Next.js-generated** agent guidance (API drift / read `node_modules/next/dist/docs/`). It is not the product brief.

## Primary brief and contracts

| Doc | Role |
| --- | --- |
| [DocNest_Cursor_Phased_Plan.md](DocNest_Cursor_Phased_Plan.md) | Main Cursor implementation brief — scope, phases, gaps |
| [contracts/DocNest_Auth_API_Contract.md](contracts/DocNest_Auth_API_Contract.md) | Auth API shape |
| [contracts/DocNest_Document_API_Contract.md](contracts/DocNest_Document_API_Contract.md) | Document API shape |
| [contracts/DocNest_Chat_API_Contract.md](contracts/DocNest_Chat_API_Contract.md) | Chat / SSE API shape |
| [DocNest_Flow_Diagram.md](DocNest_Flow_Diagram.md) | FE / BE / RAG flow diagrams |

## Standing prompts / rules given to the agent

- Prefer the phased plan and API contracts over inventing endpoints or schemas.
- TypeScript throughout; UI in `src/`, Express API in `server/`.
- Do not invent credentials, fake test results, or pretend APIs are deployed when they are not.
- Use uploaded document contents only — do not fetch URLs found inside files.
- Local **Ollama** for embeddings + chat; Pinecone for vectors; Supabase for private file storage; MongoDB for app data.
- Match existing code patterns; keep changes scoped; ask before broad refactors.
- For this Next.js version, read the installed guides under `node_modules/next/dist/docs/` before assuming older App Router APIs.

## One genuine AI mistake

**What went wrong**  
An agent path tried moving chat and/or embeddings off local Ollama onto hosted providers (e.g. Gemini / Groq). Embeddings failed in practice (unsupported vector dimensions or models not available on the API key), and chat/package churn produced connection errors (`ECONNREFUSED` and similar).

**How it was caught**  
Upload indexing and ask requests failed at runtime — Pinecone/embed calls and LLM calls returned API errors; documents stayed failed or answers did not stream.

**Correction**  
Reverted to full local Ollama for both sides: `nomic-embed-text` for embeddings and `gemma3:1b` for chat (LangChain Ollama clients), matching the project’s original stack.

**Verification**  
With Ollama running and both models pulled, document ingest reaches `ready` and chat ask streams SSE tokens again.
