export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// "full" = Phase 1 baseline (send everything), "layered" = summary + recent messages + memory
export type ContextMode = "full" | "layered";

// Layer 3 – Session Summary. Kept by the client and sent back with each request.
export interface SummaryState {
  text: string; // running summary of older messages
  summarizedUpTo: number; // messages[0 .. summarizedUpTo) are already inside `text`
}

export const EMPTY_SUMMARY: SummaryState = { text: "", summarizedUpTo: 0 };

// Layers 4 & 5 – long-term memory, stored in the database
export type MemoryKind = "project" | "user";

export interface Memory {
  kind: MemoryKind;
  content: string;
  similarity?: number; // how close it was to the user's message (when recalled)
}

// Token usage of one turn, as reported by the LLM provider
export interface TokenUsage {
  promptTokens: number; // what we sent to answer: context layers + new message
  completionTokens: number; // the reply
  summaryTokens: number; // extra call to update the summary (0 if it didn't run)
  memoryTokens: number; // extra call to extract memories (0 if it didn't run)
}

export interface ChatRequest {
  messages: ChatMessage[];
  mode: ContextMode;
  summary: SummaryState;
}

export interface ChatResponse {
  reply: string;
  usage: TokenUsage;
  summary: SummaryState;
  recalled: Memory[]; // memories put into this turn's prompt
}
