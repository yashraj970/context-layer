import { complete } from "./llm";
import { ChatMessage, SummaryState } from "./types";

// Layer 2 – Task Context: messages sent word for word.
// Unsummarized messages are allowed to grow up to MAX_UNSUMMARIZED; then all but
// the newest KEEP_RECENT are folded into the summary. Summarizing in batches
// (instead of every turn) keeps the extra LLM calls rare.
// KEEP_RECENT is odd: the newest message is always the user's, so keeping an odd
// number means the recent window also starts with a user message, which some
// providers (e.g. Gemini) require.
export const KEEP_RECENT = 5;
export const MAX_UNSUMMARIZED = 10;

const SUMMARY_PROMPT = `You maintain a running summary of a conversation about a software project.
Merge the new messages into the existing summary.
Keep: goals, decisions and the reasons for them, technical details (names, versions, numbers), the user's preferences, and open tasks.
Drop small talk and anything already resolved.
Write short bullet points and stay under 250 words.`;

/**
 * Which messages should leave the recent window now: none until more than
 * MAX_UNSUMMARIZED have piled up, then all but the newest KEEP_RECENT.
 */
export function messagesToFold(summary: SummaryState, messages: ChatMessage[]): ChatMessage[] {
  const unsummarized = messages.slice(summary.summarizedUpTo);
  if (unsummarized.length <= MAX_UNSUMMARIZED) return [];
  return unsummarized.slice(0, -KEEP_RECENT);
}

/** Merges the folded messages into the summary. Returns the new summary and the tokens it cost. */
export async function updateSummary(
  summary: SummaryState,
  toFold: ChatMessage[]
): Promise<{ summary: SummaryState; tokens: number }> {
  const transcript = toFold.map((m) => `${m.role}: ${m.content}`).join("\n\n");

  const result = await complete([
    { role: "system", content: SUMMARY_PROMPT },
    {
      role: "user",
      content: `Existing summary:\n${summary.text || "(none yet)"}\n\nNew messages:\n${transcript}`,
    },
  ]);

  return {
    summary: {
      text: result.text || summary.text,
      summarizedUpTo: summary.summarizedUpTo + toFold.length,
    },
    tokens: result.totalTokens,
  };
}
