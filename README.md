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
- [ ] **Phase 2:** sliding window + rolling session summary
- [ ] **Phase 3:** project and user memory (embeddings + pgvector)
- [ ] **Phase 4:** context inspector UI
- [ ] **Phase 5:** benchmark, full history vs. layered context

## Run it

```bash
cp .env.example .env.local   # add your OpenRouter key and pick a model
npm install
npm run dev
```

Open http://localhost:3000. The right panel shows prompt tokens per turn.
In the Phase 1 baseline they grow with every message, which is the problem the
next phases solve.

## Code map

- `src/lib/llm.ts`: OpenRouter client (OpenAI SDK with a different `baseURL`); the model comes from `.env.local`
- `src/lib/context.ts`: `buildContext()` decides what is sent to the LLM; each phase changes this
- `src/app/api/chat/route.ts`: API route, returns the reply plus token usage
- `src/app/page.tsx`: chat UI + token usage panel
