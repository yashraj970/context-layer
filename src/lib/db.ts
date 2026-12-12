import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

// PGlite is real Postgres compiled to WebAssembly, running inside the Node process and
// saved to ./.data. With the pgvector extension it stores embeddings and finds similar ones.
// For deployment, the same SQL runs on a hosted Postgres + pgvector (e.g. Neon).

// Kept on globalThis so Next.js hot reloads in dev don't open the same folder twice.
const globalForDb = globalThis as unknown as { db?: Promise<PGlite> };

const DATA_DIR = "./.data/pgdata";

async function init() {
  mkdirSync(DATA_DIR, { recursive: true }); // PGlite won't create parent folders
  const db = await PGlite.create({ dataDir: DATA_DIR, extensions: { vector } });
  await db.exec(`
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE TABLE IF NOT EXISTS memories (
      id         SERIAL PRIMARY KEY,
      kind       TEXT NOT NULL CHECK (kind IN ('project', 'user')),
      content    TEXT NOT NULL,
      embedding  vector(768) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  return db;
}

export function getDb() {
  globalForDb.db ??= init().catch((error) => {
    globalForDb.db = undefined; // allow a retry instead of caching the failure
    throw error;
  });
  return globalForDb.db;
}

// pgvector expects vectors as text like "[0.1,0.2,...]"
export function toVector(values: number[]) {
  return `[${values.join(",")}]`;
}
