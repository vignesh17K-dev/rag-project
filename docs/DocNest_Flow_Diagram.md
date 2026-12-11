# DocNest — System & flow diagrams

Current FE (`src/`) + BE (`server/`) as implemented. API details: [Auth](contracts/DocNest_Auth_API_Contract.md), [Documents](contracts/DocNest_Document_API_Contract.md), [Chat](contracts/DocNest_Chat_API_Contract.md).

---

## 1. High-level map

```mermaid
flowchart TB
  subgraph FE["Frontend — Next.js"]
    Auth["Auth screens<br/>/sign-in · /sign-up"]
    Docs["Documents tab<br/>/documents"]
    Chat["Chats tab<br/>/chat · /chat/new · /chat/:id"]
  end

  subgraph BE["Backend — Express /api"]
    AuthR["Auth routes"]
    DocR["Document routes"]
    ChatR["Chat routes"]
    RAG["RAG services<br/>ingest · retrieve · answer"]
  end

  subgraph Data["Data & AI"]
    Mongo[(MongoDB)]
    Supa[(Supabase Storage)]
    Pine[(Pinecone)]
    Ollama[Ollama<br/>embed + chat]
  end

  Auth --> AuthR
  Docs --> DocR
  Chat --> ChatR
  DocR --> RAG
  ChatR --> RAG
  AuthR --> Mongo
  DocR --> Mongo
  DocR --> Supa
  ChatR --> Mongo
  RAG --> Pine
  RAG --> Ollama
```

---

## 2. Frontend screens

```mermaid
flowchart LR
  subgraph AuthUI["Auth"]
    SI["/sign-in"]
    SU["/sign-up"]
  end

  subgraph App["App shell — sidebar"]
    DT["Documents<br/>list · upload · viewer"]
    CT["Chats<br/>list · draft · thread"]
  end

  Landing["/"] --> SI
  SI -->|session cookie| App
  SU -->|session cookie| App
  App -->|logout| SI
  DT --- CT
```

| Area | Routes / UI | Calls |
| --- | --- | --- |
| Auth | `AuthForm` on `/sign-in`, `/sign-up` | `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Documents | `/documents`, `/documents/[id]`, `UploadModal`, `DocumentsView` | list / upload / details / file / replace / delete; `watchDocumentIndexing` polls details while `processing` |
| Chats | `/chat`, `/chat/new`, `/chat/[chatId]`, `ChatView`, selection modal | list / create / messages / ask (SSE) / selection / delete |

App layout (`(app)/layout`) loads `GET /auth/me` server-side; no user → redirect `/sign-in`.

---

## 3. Backend route tree

```mermaid
flowchart TB
  API["Express /api"]
  API --> H["GET /health"]
  API --> A["Auth"]
  API --> D["Documents — requireSession"]
  API --> C["Chats — requireSession"]

  A --> A1["GET /auth/me"]
  A --> A2["POST /auth/signup  rate-limit"]
  A --> A3["POST /auth/login  rate-limit"]
  A --> A4["POST /auth/logout"]

  D --> D1["GET /documents"]
  D --> D2["POST /documents  multipart + rate-limit"]
  D --> D3["GET /documents_details/:id"]
  D --> D4["GET /documents_file/:id"]
  D --> D5["PUT /documents/:id/content  multipart"]
  D --> D6["DELETE /documents/:id"]

  C --> C1["GET|POST /chats"]
  C --> C2["DELETE /chats/:chatId"]
  C --> C3["GET|POST /chats/:chatId/messages"]
  C --> C4["PUT /chats/:chatId/selection"]
```

Shared middleware: CORS + credentials, cookie parser, Origin check on `/api` mutations, `requireSession` on document + chat routers.

---

## 4. Auth flow

```mermaid
sequenceDiagram
  participant U as User
  participant FE as Next.js
  participant BE as Express Auth
  participant DB as MongoDB

  U->>FE: Sign up / Sign in
  FE->>BE: POST /auth/signup or /auth/login
  BE->>DB: Create user or verify bcrypt
  BE->>DB: Create session
  BE-->>FE: Set-Cookie docnest_session + user JSON
  FE->>FE: Navigate to /documents

  Note over FE: App shell / refresh
  FE->>BE: GET /auth/me (cookie)
  BE->>DB: Lookup session + user
  BE-->>FE: user or 401 → redirect sign-in

  U->>FE: Logout
  FE->>BE: POST /auth/logout
  BE->>DB: Invalidate session
  BE-->>FE: Clear cookie
```

---

## 5. Documents tab + async ingest

Upload returns **before** indexing finishes. Status starts as `processing`; background `scheduleIngest` updates Mongo to `ready` or `failed`. FE toasts “uploaded”, then polls details until terminal.

```mermaid
sequenceDiagram
  participant FE as DocumentsView
  participant BE as DocumentController
  participant S as Supabase Storage
  participant DB as MongoDB
  participant BG as scheduleIngest
  participant RAG as ingestion.ts
  participant P as Pinecone
  participant O as Ollama embed

  FE->>BE: POST /documents (multipart)
  BE->>S: upload original file
  BE->>DB: create doc status=processing
  BE->>BG: scheduleIngest (not awaited)
  BE-->>FE: 201 document + "Indexing in progress"
  FE->>FE: toast uploaded · watchDocumentIndexing

  par Background ingest
    BG->>RAG: load → split → embed → upsert
    RAG->>O: embeddings
    RAG->>P: vectors + metadata
    alt ok
      BG->>DB: status=ready
    else fail
      BG->>DB: status=failed + error
    end
  and FE poll
    loop until ready|failed or timeout
      FE->>BE: GET /documents_details/:id
      BE->>DB: read status
      BE-->>FE: document
    end
    FE->>FE: toast indexed or failed
  end
```

Replace (`PUT .../content`) follows the same pattern: storage overwrite → `processing` → `scheduleIngest` → 200 → FE poll.

Delete: soft-delete Mongo + remove storage path + delete Pinecone vectors for that `document_id` / owner.

---

## 6. Chats tab + ask (SSE)

Draft UX: `/chat/new` may delay `POST /chats` until the first question, then ask + navigate to `/chat/:chatId`.

```mermaid
sequenceDiagram
  participant FE as ChatView
  participant BE as ChatController
  participant DB as MongoDB
  participant Ans as answer.ts
  participant Ret as retrieve.ts
  participant P as Pinecone
  participant O as Ollama chat

  opt Create chat
    FE->>BE: POST /chats { documentIds }
    BE->>DB: validate ready docs · create chat
    BE-->>FE: chat summary
  end

  FE->>BE: POST /chats/:id/messages { content } Accept SSE
  BE->>DB: append user message
  BE->>Ans: streamAnswer(question, history, docIds)

  alt short chitchat ack
    Ans-->>BE: fixed short reply (no retrieve)
  else RAG
    Ans->>Ret: similarity search filtered by owner + selected docs
    Ret->>P: query vectors
    Ret-->>Ans: chunks
    alt no context
      Ans-->>BE: no-context string
    else
      Ans->>O: ChatOllama stream with system + context + history
      O-->>Ans: tokens
      Ans-->>BE: token stream
    end
  end

  loop SSE
    BE-->>FE: data: token
  end
  BE->>DB: append assistant message
  BE-->>FE: final event + done
```

Selection change: `PUT /chats/:id/selection` → prior turns marked `previous_version` → composer uses fresh doc set for later asks.

---

## 7. RAG implementation (modules)

```mermaid
flowchart LR
  subgraph Ingest["ingestion.ts"]
    L["Load buffer<br/>pdf / txt / md / csv / docx"]
    S["RecursiveCharacterTextSplitter<br/>1000 / 200"]
    E["OllamaEmbeddings<br/>nomic-embed-text"]
    U["Pinecone upsert<br/>owner_id · document_id · name · page"]
    L --> S --> E --> U
  end

  subgraph Ask["answer.ts"]
    A{"Ack / chitchat?"}
    R["retrieve.ts<br/>filter by docs"]
    C{"Chunks?"}
    LLM["ChatOllama stream<br/>gemma3:1b"]
    A -->|yes| Ack["Fixed ack"]
    A -->|no| R --> C
    C -->|empty| NC["No-context answer"]
    C -->|hit| LLM
  end

  subgraph Store["createStore.ts"]
    Idx["Ensure Pinecone index"]
  end

  Store --> Ingest
  Store --> Ask
```

| Module | Role |
| --- | --- |
| `createStore.ts` | Pinecone index create-if-missing; vector store handle |
| `ingestion.ts` | Parse file → chunk → embed → upsert |
| `retrieve.ts` | Embed query → similarity search scoped to owner + selected `document_id`s |
| `answer.ts` | History + retrieve + prompt → stream tokens (or ack / no-context short-circuit) |

Triggered from: `documentcontroller.scheduleIngest` (upload/replace), `chatcontroller` ask path via `streamAnswer`.

---

## 8. End-to-end product path

```mermaid
flowchart TD
  A[Sign up / Sign in] --> B[Documents tab]
  B --> C[Upload file]
  C --> D[201 processing]
  D --> E[Background ingest]
  E --> F{ready?}
  F -->|failed| G[Retry / replace]
  G --> C
  F -->|ready| H[Chats tab]
  H --> I[New chat · select ready docs]
  I --> J[Ask question]
  J --> K[SSE RAG answer]
  K --> L[Follow-ups / change selection / new chat]
```
