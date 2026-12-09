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
- [ ] **Phase 3:** project and user memory (embeddings + pgvector)
- [ ] **Phase 4:** context inspector UI
- [ ] **Phase 5:** benchmark, full history vs. layered context

## Run it

```bash
cp .env.example .env.local   # add your OpenRouter key and pick a model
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

## Code map

- `src/lib/llm.ts`: OpenRouter client (OpenAI SDK with a different `baseURL`); the model comes from `.env.local`
- `src/lib/context.ts`: `buildContext()` decides what is sent to the LLM (full vs. layered)
- `src/lib/summary.ts`: when and how older messages are folded into the session summary
- `src/app/api/chat/route.ts`: API route, returns the reply plus token usage
- `src/app/page.tsx`: chat UI + token usage panel
