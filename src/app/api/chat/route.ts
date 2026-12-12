import { NextRequest, NextResponse } from "next/server";
import { complete, isConfigured } from "@/lib/llm";
import { buildContext } from "@/lib/context";
import { messagesToFold, updateSummary } from "@/lib/summary";
import { recallMemories, rememberFrom } from "@/lib/memory";
import { ChatRequest, ChatResponse, EMPTY_SUMMARY, Memory } from "@/lib/types";

export async function POST(request: NextRequest) {
  // The client sends the history and the current summary, and gets back the reply
  // plus the updated summary. Long-term memory lives in the database.
  const { messages, mode = "layered", summary = EMPTY_SUMMARY } =
    (await request.json()) as Partial<ChatRequest>;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages must be a non-empty array" }, { status: 400 });
  }
  if (mode !== "full" && mode !== "layered") {
    return NextResponse.json({ error: 'mode must be "full" or "layered"' }, { status: 400 });
  }
  if (!isConfigured()) {
    return NextResponse.json({ error: "Set the LLM_* and EMBEDDING_MODEL values in .env.local" }, { status: 500 });
  }

  try {
    let newSummary = summary;
    let summaryTokens = 0;
    let memoryTokens = 0;
    let recalled: Memory[] = [];

    if (mode === "layered") {
      // 1. Messages leaving the recent window are summarized AND mined for long-term memories
      const toFold = messagesToFold(summary, messages);
      if (toFold.length > 0) {
        const [summaryResult, extractTokens] = await Promise.all([
          updateSummary(summary, toFold),
          rememberFrom(toFold),
        ]);
        newSummary = summaryResult.summary;
        summaryTokens = summaryResult.tokens;
        memoryTokens = extractTokens;
      }

      // 2. Retrieve the memories relevant to the user's latest message (the RAG step)
      recalled = await recallMemories(messages[messages.length - 1].content);
    }

    const answer = await complete(buildContext(messages, mode, newSummary, recalled));

    // Use the provider's own token counts instead of estimating them ourselves
    const body: ChatResponse = {
      reply: answer.text,
      usage: {
        promptTokens: answer.promptTokens,
        completionTokens: answer.outputTokens,
        summaryTokens,
        memoryTokens,
      },
      summary: newSummary,
      recalled,
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "LLM request failed" }, { status: 502 });
  }
}
