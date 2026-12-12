import { complete, embed } from "./llm";
import { getDb, toVector } from "./db";
import { ChatMessage, Memory } from "./types";

// Layers 4 & 5 – Project Memory and User Memory.
// Long-term facts stored as embeddings in Postgres (pgvector). They survive across sessions.
// Project memory: only the facts relevant to the current message are retrieved (RAG).
// User memory: preferences apply to every reply ("short answers"), but they would rarely be
// similar in meaning to the question, so the few newest ones are always included.

const TOP_K = 3; // at most this many project memories per prompt
const MAX_USER_MEMORIES = 5;
const MIN_SIMILARITY = 0.6; // below this a memory is not considered relevant
const DUPLICATE_SIMILARITY = 0.9; // above this a new memory is treated as already known

const EXTRACT_PROMPT = `Extract long-term memories from this conversation excerpt.
- "project": facts and decisions about the project (stack, architecture, names, constraints, chosen approaches and why).
- "user": the user's preferences and working style.
Only include things the user stated or explicitly agreed to. The assistant's suggestions are not decisions unless the user accepted them.
Only include things worth remembering in a future session. Skip anything temporary, uncertain or later changed.
Each memory is one short, self-contained sentence. If a reason was given, keep it in the same sentence.
Respond with only a JSON array, for example:
[{"kind":"project","content":"The backend uses Postgres because it has a free tier."},{"kind":"user","content":"The user prefers TypeScript."}]
Respond with [] if there is nothing worth remembering.`;

/** Pulls memories out of messages and saves the new ones. Returns the tokens it cost. */
export async function rememberFrom(messages: ChatMessage[]): Promise<number> {
  const transcript = messages.map((m) => `${m.role}: ${m.content}`).join("\n\n");
  const result = await complete([
    { role: "system", content: EXTRACT_PROMPT },
    { role: "user", content: transcript },
  ]);

  await saveMemories(parseMemories(result.text));
  return result.totalTokens;
}

/** Project memories most similar in meaning to the user's message, plus the user's preferences. */
export async function recallMemories(query: string): Promise<Memory[]> {
  const db = await getDb();
  const [queryVector] = await embed([query]);

  const [project, user] = await Promise.all([
    db.query<Memory>(
      // <=> is pgvector's cosine distance; similarity = 1 - distance
      `SELECT kind, content, 1 - (embedding <=> $1) AS similarity
         FROM memories
        WHERE kind = 'project' AND 1 - (embedding <=> $1) >= $2
        ORDER BY embedding <=> $1
        LIMIT $3`,
      [toVector(queryVector), MIN_SIMILARITY, TOP_K]
    ),
    db.query<Memory>(
      `SELECT kind, content FROM memories WHERE kind = 'user' ORDER BY created_at DESC LIMIT $1`,
      [MAX_USER_MEMORIES]
    ),
  ]);
  return [...project.rows, ...user.rows];
}

async function saveMemories(memories: Memory[]) {
  if (memories.length === 0) return;
  const db = await getDb();
  const vectors = await embed(memories.map((m) => m.content));

  for (let i = 0; i < memories.length; i++) {
    const { kind, content } = memories[i];
    const vector = toVector(vectors[i]);

    // Skip if we already know (almost) the same thing
    const duplicate = await db.query(
      `SELECT 1 FROM memories WHERE kind = $1 AND 1 - (embedding <=> $2) > $3 LIMIT 1`,
      [kind, vector, DUPLICATE_SIMILARITY]
    );
    if (duplicate.rows.length > 0) continue;

    await db.query(`INSERT INTO memories (kind, content, embedding) VALUES ($1, $2, $3)`, [
      kind,
      content,
      vector,
    ]);
  }
}

// The model may wrap the JSON in text or code fences, so take what's between [ and ].
function parseMemories(text: string): Memory[] {
  try {
    const items = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
    if (!Array.isArray(items)) return [];
    return items.filter(
      (m): m is Memory =>
        (m?.kind === "project" || m?.kind === "user") &&
        typeof m.content === "string" &&
        m.content.trim() !== ""
    );
  } catch {
    return [];
  }
}
