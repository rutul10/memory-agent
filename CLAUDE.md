# recall — P4: AI Agents with Memory

## Project Identity
- **Repo name:** recall
- **GitHub:** github.com/rpatel9/recall
- **Local path:** ~/workspace/rpatel9/recall
- **Purpose:** A conversational AI agent with persistent, tiered memory across sessions

---

## Developer Profile
- Sr. Director of Platform Engineering
- Learning AI application development through a structured, hands-on roadmap
- Preference: one phase at a time, explain the "why" not just the "what"
- Flag non-obvious JS/TS concepts (async/await, spread operators, Prisma methods, etc.)
- Never generate the entire codebase at once — guide step by step
- Prefer commands consolidated into single runnable blocks where possible
- **This is a learning project — do NOT run commands automatically.** Show me what to run and explain why, then I will execute it myself. Only create/edit files when I confirm.
- **Always research and use patterns for the exact versions in this project's package.json.** Do NOT fall back on older version patterns (e.g., Prisma 5/6 patterns when using Prisma 7). Version mismatches waste time. When unsure, check the installed version first and look up the correct API for that version before recommending code.

---

## Full Project Lineage
This is P4 in a structured learning roadmap. Every project is a standalone repo.

### P1 — ai-task-manager ✅
**Repo:** ~/workspace/rpatel9/ai-task-manager
**Stack:** Next.js 14 App Router, Prisma, PostgreSQL (Neon), Gemini 2.5 Flash, NextAuth v4 (Google OAuth), MCP server, Vercel
**Key things built:**
- Task CRUD API routes
- Gemini tool calling / function calling loop
- MCP server calling Next.js API routes over HTTP (not direct DB)
- NextAuth with Google OAuth
- Weekly AI summary feature
- Deployed to Vercel

**Key lesson:** MCP server should call API routes over HTTP, never import Prisma directly.
This separation proved more maintainable and became a pattern carried forward.

---

### P2 — @rutulpatel/mcp-server ✅
**Repo:** ~/workspace/rpatel9/mcp-server-lib
**Published:** https://www.npmjs.com/package/@rutulpatel/mcp-server
**Stack:** Node.js, MCP SDK, TypeScript
**What it does:** Abstracts all MCP boilerplate into a single `createMcpServer()` function
that handles OAuth, Express setup, and transport configuration.

**Usage in projects:**
```ts
import { createMcpServer } from '@rutulpatel/mcp-server';

createMcpServer({
  tools: [...],
  port: 3001,
});
```

**Key lesson:** Generalizing a pattern into a reusable package forces deep understanding
of what the abstraction actually needs to handle.

---

### P3 — ai-doc-qa ✅ (partially complete)
**Repo:** ~/workspace/rpatel9/ai-doc-qa
**Stack:** Next.js 14, Prisma, Neon PostgreSQL, pgvector, Gemini API, Tailwind CSS

**Completed:**
- ✅ File upload + chunking pipeline (PDF parsing, overlapping chunks ~500 tokens)
- ✅ Gemini embeddings pipeline (text-embedding-004 → Float[] vectors stored in DB)
- ✅ pgvector similarity search (cosine distance via <-> operator)

**Not completed:**
- ❌ Retrieval-augmented chat (stuffing chunks into Gemini prompt)
- ❌ MCP tool for knowledge base queries

**Key lessons learned in P3:**
- Chunking strategy matters: overlap (~50 tokens) prevents answers being cut at boundaries
- Embeddings encode semantic meaning as vectors — similarity search finds meaning, not keywords
- pgvector cosine search: `ORDER BY embedding <-> '[query_vector]'::vector LIMIT 5`
- The RAG pattern (embed → search → inject into prompt) is the core loop
- This exact pattern is reused in P4 for long-term memory retrieval

**Embedding utility to reuse in recall:**
```ts
// lib/embeddings.ts
import { GoogleGenerativeAI } from '@google/generative-ai';

const ai = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function embedText(text: string): Promise<number[]> {
  const response = await ai.getGenerativeModel({
    model: 'text-embedding-004'
  }).embedContent(text);
  return response.embedding.values;
}
```

---

## What I'm Building in recall

A conversational AI agent with three tiers of memory:

### Tier 1 — Short-term (Conversation History)
- Every message saved to DB per conversation/session
- Full history replayed to Gemini each turn as the messages array
- Works until the context window gets too large — solved by Tier 2

### Tier 2 — Mid-term (Summarization Chain)
- Triggered when a conversation exceeds 20 messages
- Oldest N messages compressed into a paragraph summary by Gemini
- Summary stored on the Conversation row, old messages deleted
- Summary prepended to prompt going forward — context lives on without bloating

### Tier 3 — Long-term (Fact Extraction + Vector Retrieval)
- After each turn, Gemini extracts user facts from the exchange
- Facts stored as Memory rows with embeddings (same pipeline as P3)
- At the start of each turn: embed user message → vector search Memory table → fetch top 5
- Injected into system prompt: "Here's what you know about this user: ..."
- This IS the RAG pattern from P3 — same loop, different data type

---

## Stack
- **Framework:** Next.js 14 (App Router) + TypeScript
- **ORM:** Prisma
- **Database:** PostgreSQL via Neon (free tier) + pgvector extension
- **AI — Generation:** Gemini 2.5 Flash (`gemini-2.5-flash`)
- **AI — Embeddings:** `text-embedding-004`
- **MCP:** `@rutulpatel/mcp-server` (own published npm package)
- **Auth:** NextAuth v4 with Google OAuth (reuse credentials from P1)
- **Styling:** Tailwind CSS
- **Deployment:** Vercel

---

## Prisma Schema — 3 Models

### Conversation
Represents a single chat session/thread.
```prisma
model Conversation {
  id        String    @id @default(cuid())
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  title     String?
  summary   String?   // Mid-term memory: compressed old context
  messages  Message[]
}
```

### Message
Individual turns within a conversation.
```prisma
model Message {
  id             String       @id @default(cuid())
  createdAt      DateTime     @default(now())
  role           Role
  content        String
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id])
}

enum Role {
  USER
  ASSISTANT
}
```

### Memory
Long-term facts extracted from conversations, stored with embeddings.
```prisma
model Memory {
  id             String   @id @default(cuid())
  createdAt      DateTime @default(now())
  text           String
  embedding      Float[]  // pgvector stores this as vector type
  sourceConvId   String?  // which conversation this came from
  tag            String?  // e.g. "preference", "fact", "context"
}
```

---

## API Routes Plan

| Method | Route | Purpose |
|---|---|---|
| POST | /api/conversations | Create new conversation |
| GET | /api/conversations | List all conversations |
| GET | /api/conversations/[id] | Get conversation + messages |
| POST | /api/conversations/[id]/messages | Send message, get AI reply |
| GET | /api/memories | List all extracted memories |
| DELETE | /api/memories/[id] | Delete a memory |
| POST | /api/memories/search | Vector search memories by query |

---

## AI Logic Plan

### Chat route — /api/conversations/[id]/messages
1. Save user message to DB
2. Load full conversation history
3. Check message count — if 20+ trigger summarization chain
4. Embed user message → vector search Memory table → fetch top 5 relevant memories
5. Build Gemini prompt: system prompt with injected memories + conversation history
6. Call Gemini, stream response back
7. Save assistant message to DB
8. Trigger async fact extraction from this turn

### Summarization chain
1. Take oldest 15 messages from conversation
2. Prompt Gemini: "Summarize this conversation segment concisely into a short paragraph"
3. Store result in Conversation.summary
4. Delete those 15 Message rows from DB

### Fact extraction (async, runs after each turn)
1. Prompt Gemini:
   "Extract facts about the user from this exchange.
    Return ONLY a JSON array of strings. No preamble, no markdown.
    Example: [\"User prefers TypeScript\", \"User is building a SaaS app\"]"
2. For each fact: call embedText() → get vector
3. Upsert as Memory row with embedding + sourceConvId

### Memory injection (system prompt pattern)
```ts
const systemPrompt = `
You are a helpful AI assistant with memory of past conversations.

${memories.length > 0 ? `
What you know about this user:
${memories.map(m => `- ${m.text}`).join('\n')}
` : ''}

${conversation.summary ? `
Summary of earlier conversation:
${conversation.summary}
` : ''}

Use this context naturally. Do not explicitly reference "my memories" or "according to my records".
`.trim();
```

---

## Phases

### Phase 1 — Foundation & Schema ← START HERE
- Scaffold Next.js 14 project with TypeScript + Tailwind
- Install all dependencies
- Configure Prisma with Neon connection string
- Enable pgvector extension on Neon
- Write Prisma schema (Conversation, Message, Memory)
- Run migration, verify in Prisma Studio

### Phase 2 — Short-term Memory
- Build all conversation + message CRUD API routes
- Wire basic Gemini chat (no memory yet — just conversation history replay)
- Build basic chat UI: conversation list sidebar + message thread
- Verify: messages persist across page refresh, history replays correctly to Gemini

### Phase 3 — Mid-term Memory (Summarization Chain)
- Add message count check in chat route
- Implement summarization chain (compress + delete old messages)
- Store summary in Conversation.summary
- Include summary at top of Gemini prompt when present
- Verify: conversation stays coherent past 20 messages

### Phase 4 — Long-term Memory (Fact Extraction)
- Add embeddings utility (reuse from P3)
- Implement async fact extraction after each turn
- Store extracted facts as Memory rows with embeddings
- Build GET /api/memories to verify facts are being stored
- Verify: after a few turns, relevant memories appear in DB

### Phase 5 — Memory Retrieval & Injection
- Implement pgvector similarity search on Memory table
- On each turn: embed user message → fetch top 5 memories
- Inject into system prompt
- Verify: agent references past facts across completely separate conversations

### Phase 6 — Memory Management UI
- Memory list page: view all extracted facts with timestamps
- Delete / edit individual memories
- Conversation browser: list all sessions, click to view history
- Debug panel: show which memories were injected for the current turn

### Phase 7 — MCP Tools
- Add @rutulpatel/mcp-server to project
- Expose tools:
  - get_user_memories — vector search memories by query string
  - add_memory — manually inject a fact
  - list_conversations — browse past sessions
- Test via VS Code GitHub Copilot agent mode

---

## Core Patterns

### Data-first (non-negotiable)
Schema → migration → CRUD routes verified → then AI logic.
Never wire AI before the data layer is confirmed working.

### MCP calls API routes over HTTP
```ts
// In MCP tool handler — CORRECT
const res = await fetch('http://localhost:3000/api/memories/search', {
  method: 'POST',
  body: JSON.stringify({ query }),
});

// NEVER do this in MCP server
import { prisma } from '../lib/prisma'; // ❌ wrong
```

### pgvector similarity search
```sql
SELECT * FROM "Memory"
ORDER BY embedding <-> '[0.1, 0.2, ...]'::vector
LIMIT 5;
```

In Prisma raw query:
```ts
const memories = await prisma.$queryRaw`
  SELECT id, text, tag
  FROM "Memory"
  ORDER BY embedding <-> ${JSON.stringify(queryEmbedding)}::vector
  LIMIT 5
`;
```

---

## Environment Variables
```bash
DATABASE_URL=           # Neon PostgreSQL connection string (include ?sslmode=require)
GEMINI_API_KEY=         # Google AI Studio
NEXTAUTH_SECRET=        # Reuse from P1
NEXTAUTH_URL=           # http://localhost:3000
GOOGLE_CLIENT_ID=       # Reuse from P1
GOOGLE_CLIENT_SECRET=   # Reuse from P1
```

---

## Current Phase
**Phase 1 — Foundation & Schema**
Next step: scaffold Next.js project and write Prisma schema.