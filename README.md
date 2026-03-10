# recall

A conversational AI agent with persistent, tiered memory across sessions. Built as P4 in a hands-on AI engineering learning roadmap.

## What it does

recall is a chat application where the AI assistant **remembers you** across conversations. It uses three tiers of memory:

- **Short-term** — Full conversation history replayed to the model each turn
- **Mid-term** — When a conversation exceeds 20 messages, older messages are summarized and compressed to stay within context limits
- **Long-term** — Facts about the user are extracted after each turn, embedded as vectors, and retrieved via semantic search in future conversations

The result: start a new conversation, and the agent already knows your preferences, projects, and context from past sessions — without you repeating yourself.

## Architecture

```
User message
    │
    ▼
┌─────────────────────────────────────┐
│  /api/conversations/[id]/messages   │
│                                     │
│  1. Save user message               │
│  2. Check message count (≥20?)      │
│     └─ yes → summarize oldest 10    │
│  3. Embed user message              │
│     └─ vector search Memory table   │
│     └─ fetch top 5 relevant facts   │
│  4. Build system prompt             │
│     └─ inject memories + summary    │
│  5. Stream Gemini response          │
│  6. Save assistant message          │
│  7. Async: extract facts from turn  │
│     └─ embed + store as Memory rows │
└─────────────────────────────────────┘
```

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript |
| ORM | Prisma 7 |
| Database | PostgreSQL via Neon + pgvector |
| AI (generation) | Gemini 2.5 Flash |
| AI (embeddings) | text-embedding-004 |
| MCP | @rutulpatel/mcp-server |
| Styling | Tailwind CSS 4 |

## Data Model

**Conversation** — A chat session with an optional summary (mid-term memory)

**Message** — Individual turns (USER or ASSISTANT) within a conversation

**Memory** — Extracted facts with vector embeddings for semantic retrieval

## API Routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/conversations` | Create new conversation |
| GET | `/api/conversations` | List all conversations |
| GET | `/api/conversations/[id]` | Get conversation with messages |
| POST | `/api/conversations/[id]/messages` | Send message, get streamed AI reply |
| GET | `/api/memories` | List all extracted memories |
| POST | `/api/memories` | Manually add a memory |
| DELETE | `/api/memories/[id]` | Delete a memory |
| POST | `/api/memories/search` | Vector search memories by query |

## MCP Tools

The project includes an MCP server (`npm run mcp`) exposing three tools:

- **get_user_memories** — Semantic search across stored memories
- **add_memory** — Manually inject a fact into long-term memory
- **list_conversations** — Browse past chat sessions

## Setup

### Prerequisites

- Node.js 18+
- A [Neon](https://neon.tech) PostgreSQL database with the `vector` extension enabled
- A [Google AI Studio](https://aistudio.google.com) API key

### Environment Variables

Create a `.env` file in the project root:

```bash
DATABASE_URL=           # Neon PostgreSQL connection string (?sslmode=require)
GEMINI_API_KEY=         # Google AI Studio API key
```

### Install & Run

```bash
# Install dependencies
npm install

# Generate Prisma client + run migrations
npx prisma migrate dev

# Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Lineage

This is the fourth project in a structured AI engineering learning roadmap:

| # | Project | What I learned |
|---|---|---|
| P1 | [ai-task-manager](https://github.com/rpatel9/ai-task-manager) | Next.js API routes, Gemini tool calling, NextAuth, MCP over HTTP |
| P2 | [@rutulpatel/mcp-server](https://www.npmjs.com/package/@rutulpatel/mcp-server) | npm packaging, MCP SDK abstraction |
| P3 | [ai-doc-qa](https://github.com/rpatel9/ai-doc-qa) | Embeddings, chunking, pgvector, RAG pipeline |
| **P4** | **recall** (this repo) | **Tiered memory, summarization chains, fact extraction, streaming** |

## License

MIT
