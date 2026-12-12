import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

// Any provider that speaks the OpenAI API works: Gemini (free tier), OpenRouter, OpenAI...
// Switching provider or model is a change to .env.local, not to the code.
export const MODEL = process.env.LLM_MODEL ?? "";
export const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "";
export const EMBEDDING_DIMENSIONS = 768; // must match vector(768) in db.ts

export function isConfigured() {
  return Boolean(process.env.LLM_BASE_URL && process.env.LLM_API_KEY && MODEL && EMBEDDING_MODEL);
}

// Created on first use, because the SDK throws when there is no API key (e.g. at build time).
let client: OpenAI | null = null;

function getLLM() {
  client ??= new OpenAI({
    baseURL: process.env.LLM_BASE_URL,
    apiKey: process.env.LLM_API_KEY,
    // Free tiers are often briefly overloaded (503) or rate limited (429);
    // the SDK retries those with exponential backoff.
    maxRetries: 5,
  });
  return client;
}

/** Sends messages to the chat model and returns the answer text plus token usage. */
export async function complete(messages: ChatCompletionMessageParam[]) {
  const completion = await getLLM().chat.completions.create({ model: MODEL, messages });
  const raw = completion.choices[0]?.message?.content ?? "";
  const promptTokens = completion.usage?.prompt_tokens ?? 0;
  const totalTokens = completion.usage?.total_tokens ?? 0;

  return {
    // Some models (e.g. Gemma 4) write their reasoning in <thought>...</thought> before the answer
    text: raw.replace(/<thought>[\s\S]*?<\/thought>/g, "").trim(),
    promptTokens,
    outputTokens: totalTokens - promptTokens, // includes hidden "thinking" tokens
    totalTokens,
  };
}

// Turns texts into vectors. Texts with similar meaning get vectors pointing in similar directions.
export async function embed(texts: string[]): Promise<number[][]> {
  const res = await getLLM().embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
    dimensions: EMBEDDING_DIMENSIONS,
  });
  return res.data.map((d) => d.embedding);
}
