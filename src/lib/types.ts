export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// Token usage of one request, as reported by the LLM provider
export interface TokenUsage {
  promptTokens: number; // everything we sent: system prompt + history + new message
  completionTokens: number; // the reply
}

export interface ChatResponse {
  reply: string;
  usage: TokenUsage;
}
