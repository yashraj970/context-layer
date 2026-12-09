import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { ChatMessage } from "./types";

// Layer 1 – Instructions & Rules: always sent, kept small.
export const SYSTEM_PROMPT = `You are a helpful assistant for a software project.
Answer clearly and concisely. If you don't know something about the project, say so instead of guessing.`;

/**
 * Builds the messages sent to the LLM.
 *
 * Phase 1 (baseline): send the ENTIRE conversation every time.
 * This is the naive approach most chat apps start with. Prompt tokens grow
 * with every turn, which is the problem the next phases solve.
 * Later phases replace this function with a layered version.
 */
export function buildContext(history: ChatMessage[]): ChatCompletionMessageParam[] {
  return [{ role: "system", content: SYSTEM_PROMPT }, ...history];
}
