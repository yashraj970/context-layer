import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { ChatMessage, ContextMode, Memory, SummaryState } from "./types";

// Layer 1 – Instructions & Rules: always sent, kept small.
export const SYSTEM_PROMPT = `You are a helpful assistant for a software project.
Answer clearly and concisely. If you don't know something about the project, say so instead of guessing.`;

/**
 * Builds the messages sent to the LLM.
 *
 * "full" (Phase 1 baseline): system prompt + the ENTIRE conversation.
 *   Prompt tokens grow with every turn.
 *
 * "layered": system prompt + recalled memories + session summary + only the
 *   messages that are not in the summary yet. Prompt size stays roughly flat.
 */
export function buildContext(
  messages: ChatMessage[],
  mode: ContextMode,
  summary: SummaryState,
  recalled: Memory[]
): ChatCompletionMessageParam[] {
  const system: ChatCompletionMessageParam = { role: "system", content: SYSTEM_PROMPT };

  if (mode === "full") {
    return [system, ...messages];
  }

  const context: ChatCompletionMessageParam[] = [system];

  const memoryText = formatMemories(recalled);
  if (memoryText) {
    context.push({ role: "system", content: memoryText });
  }
  if (summary.text) {
    context.push({
      role: "system",
      content: `Summary of the earlier conversation:\n${summary.text}`,
    });
  }
  return [...context, ...messages.slice(summary.summarizedUpTo)];
}

function formatMemories(memories: Memory[]) {
  const list = (kind: Memory["kind"]) =>
    memories
      .filter((m) => m.kind === kind)
      .map((m) => `- ${m.content}`)
      .join("\n");

  const sections = [];
  const project = list("project");
  const user = list("user");
  if (project) sections.push(`Relevant project memory (from earlier sessions):\n${project}`);
  if (user) sections.push(`User preferences:\n${user}`);
  return sections.join("\n\n");
}
