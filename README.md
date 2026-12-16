# ContextLayer

Layered context management for AI agents.

The longer a conversation runs, the more an app that resends the whole history pays in
tokens, and the harder it gets for the model to focus on what matters. ContextLayer builds
each prompt from separate layers instead, and retrieves long-term memory only when needed.

## The five layers

| Layer | What it holds | When it is sent |
|---|---|---|
| Instructions & Rules | How the assistant behaves (system prompt) | Always |
| Task Context | The most recent messages, word for word | Always |
| Session Summary | A running summary of older messages in this chat | Once there is one |
| Project Memory | Facts and decisions about the project | Only the ones relevant to the message |
| User Memory | Preferences and working style | Always (newest 5) |

## How it works

```mermaid
flowchart TD
    A[New message] --> B{More than 10 unsummarized messages?}
    B -- yes --> C[Summarize older messages]
    B -- yes --> D[Extract memories, embed, store in pgvector]
    B -- no --> E[Recall memories]
    C --> E
    D --> E
    E --> F[System prompt + memories + summary + recent messages]
    F --> G[LLM reply + token usage]
```

**Short-term context.** When more than 10 messages are unsummarized, all but the newest 5
are merged into the session summary. Doing this in batches keeps the extra calls rare.

**Long-term memory (RAG).** The same older messages are mined for two kinds of memory:
project facts ("The database is Postgres on Neon because it has a free tier") and user
preferences ("The user prefers short answers"). Assistant suggestions the user never
accepted are meant to be left out. Each memory is embedded and stored; near-duplicates
(cosine similarity above 0.9) are skipped. **New chat** does the same for the remaining
messages, so a later chat can recall them.

**Retrieval.** Each new message is embedded, and the 3 most similar project memories above
0.6 similarity go into the prompt. Preferences are always included, because they apply to
every reply but are rarely similar in meaning to the question.

## Tech stack

- Next.js 15, React 19, TypeScript, Tailwind CSS
- Any OpenAI-compatible LLM API (default: Gemini API free tier with `gemma-4-31b-it`)
- `gemini-embedding-001` embeddings (768 dimensions)
- Postgres + pgvector through [PGlite](https://pglite.dev), which runs inside the app

## Run it

You need Node.js 20 or later and a free key from
[Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local   # then set LLM_API_KEY
npm run dev
```

Open http://localhost:3000. There is no database to install: it is created in `./.data`.

## Try it

1. In **Layered** mode, tell it a few things: your stack, a database choice and why, how you like answers.
2. Click **New chat**. This saves the memories.
3. Ask "Which database are we using and why?" and check **Recalled memories** in the side panel.

To compare token usage, have the same long conversation in **Full** mode and in **Layered**
mode. The side panel shows tokens per turn, including the cost of summarizing and memory
extraction.

## Free-tier notes

- A layered turn makes 1 chat call, or 3 when older messages are being summarized and mined.
- Daily limits differ a lot per model ([check yours](https://aistudio.google.com/rate-limit)).
  When this was written, `gemma-4-31b-it` allowed 14,400 requests a day and
  `gemini-2.5-flash-lite` 20.
- Gemma writes its reasoning in `<thought>` tags, which the app strips from replies.
- Free models are sometimes overloaded, so failed calls are retried up to 5 times. Replies can be slow.

## Code map

| File | What it does |
|---|---|
| `src/lib/context.ts` | Decides what is sent to the LLM (full or layered) |
| `src/lib/summary.ts` | When and how older messages are summarized |
| `src/lib/memory.ts` | Extracts, saves and recalls memories |
| `src/lib/db.ts` | Postgres + pgvector setup |
| `src/lib/llm.ts` | Chat and embedding calls |
| `src/app/api/chat/route.ts` | Runs one chat turn |
| `src/app/api/session/end/route.ts` | Saves memories when a chat ends |
| `src/app/page.tsx` | Chat UI and token panel |

## Limitations

- Single user and single project: all memories share one table.
- A changed decision is added as a new memory; the old one is not removed.
- PGlite stores data on local disk, so deploying to a serverless host needs a hosted
  Postgres with pgvector.

## Roadmap

- [x] Phase 1: full-history baseline with token tracking
- [x] Phase 2: recent messages + session summary
- [x] Phase 3: project and user memory
- [ ] Phase 4: context inspector showing exactly what went into each prompt
- [ ] Phase 5: benchmark of full history vs. layered context (tokens and recall)
