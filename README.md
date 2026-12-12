# ContextLayer

Layered context management for AI agents. Instead of resending the whole
conversation on every request, the agent builds each prompt from separate layers
and retrieves only what is relevant:

| Layer | What it holds |
|---|---|
| Instructions & Rules | How the agent behaves (system prompt) |
| Task Context | The most recent turns |
| Session Summary | A running summary of older turns and past sessions |
| Project Memory | Facts and decisions about the project, retrieved by similarity |
| User Memory | Preferences, retrieved when relevant |

## Roadmap

- [x] **Phase 1, baseline:** chat via OpenRouter that sends the full history, with per-turn token tracking
- [x] **Phase 2:** recent messages + rolling session summary, with a Full/Layered switch to compare
- [x] **Phase 3:** project and user memory (embeddings + pgvector), kept across sessions
- [ ] **Phase 4:** context inspector UI
- [ ] **Phase 5:** benchmark, full history vs. layered context

## Run it

```bash
cp .env.example .env.local   # add a free Gemini key (or any OpenAI-compatible provider)
npm install
npm run dev
```

Open http://localhost:3000. The right panel shows tokens per turn.
Have the same conversation in **Full** mode and in **Layered** mode (use *New chat*
between them): in Full mode the bars keep growing, in Layered mode they level off.

## How Phase 2 works

1. The newest messages (up to 10 not yet summarized) are sent word for word.
2. When more than 10 pile up, one extra LLM call merges all but the newest 5 into a
   running **session summary** (goals, decisions, technical details, preferences, open tasks).
3. Each prompt = system prompt + summary + recent messages, so its size stays roughly flat.

Summarizing in batches keeps the extra calls rare, and their cost is shown separately
(amber) so the comparison with Full mode stays honest.
The server is stateless: the client keeps the summary and sends it with each request.

## How Phase 3 works

When messages leave the recent window (or the chat ends with **New chat**), they are both
summarized *and* mined for long-term memories by one LLM call that returns JSON:

- **Project memory:** facts and decisions ("The database is Postgres on Neon because it has a free tier").
- **User memory:** preferences ("The user prefers short answers with code examples").

Each memory is turned into an embedding and stored in Postgres with **pgvector**
(near-duplicates, cosine similarity > 0.9, are skipped). For every new message:

- **Project memory is retrieved (RAG):** the message is embedded and the 3 most similar
  memories above 0.6 similarity are added to the prompt. Unrelated questions get none.
- **User memory is always included** (newest 5): preferences apply to every reply but are
  rarely similar in meaning to the question, so similarity search would miss them.

Memories live in the database, so a brand-new chat can answer "which database are we using
and why?" without any of the earlier conversation in its history.

The database is [PGlite](https://pglite.dev) (real Postgres compiled to WebAssembly, stored in
`./.data`, nothing to install). For deployment the same SQL runs on a hosted Postgres with
pgvector, such as Neon.

## Free-tier notes

Each layered turn makes 1 to 3 LLM calls (reply, plus summary and memory extraction about
every 3 turns). Free daily limits differ a lot per model, so check
[AI Studio rate limits](https://aistudio.google.com/rate-limit): at the time of writing
`gemini-2.5-flash-lite` allowed 20 requests/day and `gemma-4-31b-it` 14,400/day.
Change `LLM_MODEL` in `.env.local` to switch. The default is `gemma-4-31b-it`. Notes from testing it:

- It writes its reasoning in `<thought>...</thought>` before the answer, which can't be turned
  off, so `complete()` in `src/lib/llm.ts` strips it.
- Free models are sometimes overloaded (HTTP 503), so the client retries up to 5 times with backoff.

## Code map

- `src/lib/llm.ts`: LLM + embeddings client (OpenAI SDK pointed at any compatible provider via `.env.local`)
- `src/lib/db.ts`: Postgres (PGlite) + pgvector setup and the `memories` table
- `src/lib/memory.ts`: extracting, saving (with de-duplication) and recalling memories
- `src/lib/context.ts`: `buildContext()` decides what is sent to the LLM (full vs. layered)
- `src/lib/summary.ts`: when and how older messages are folded into the session summary
- `src/app/api/chat/route.ts`: API route: fold old messages, recall memories, answer; returns reply + token usage
- `src/app/api/session/end/route.ts`: saves memories from the last messages when a chat ends
- `src/app/page.tsx`: chat UI + token usage panel
