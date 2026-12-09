import OpenAI from "openai";

export const MODEL = process.env.OPENROUTER_MODEL ?? "";

// OpenRouter speaks the OpenAI API, so the official SDK works by changing baseURL.
// Switching models (Gemini, Llama, Claude, a new free model...) is just a change
// to OPENROUTER_MODEL in .env.local, no code changes.
// Created on first use, because the SDK throws when there is no API key (e.g. at build time).
let client: OpenAI | null = null;

export function getLLM() {
  client ??= new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
  });
  return client;
}
