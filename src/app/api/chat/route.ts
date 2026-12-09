import { NextRequest, NextResponse } from "next/server";
import { getLLM, MODEL } from "@/lib/llm";
import { buildContext } from "@/lib/context";
import { updateSummary } from "@/lib/summary";
import { ChatRequest, ChatResponse, EMPTY_SUMMARY } from "@/lib/types";

export async function POST(request: NextRequest) {
  // The server is stateless: the client sends the history and the current summary,
  // and gets back the reply plus the updated summary.
  const { messages, mode = "layered", summary = EMPTY_SUMMARY } =
    (await request.json()) as Partial<ChatRequest>;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages must be a non-empty array" }, { status: 400 });
  }
  if (mode !== "full" && mode !== "layered") {
    return NextResponse.json({ error: 'mode must be "full" or "layered"' }, { status: 400 });
  }
  if (!process.env.OPENROUTER_API_KEY || !MODEL) {
    return NextResponse.json(
      { error: "Set OPENROUTER_API_KEY and OPENROUTER_MODEL in .env.local" },
      { status: 500 }
    );
  }

  try {
    // Layered mode: first fold older messages into the summary if needed
    let newSummary = summary;
    let summaryTokens = 0;
    if (mode === "layered") {
      ({ summary: newSummary, tokens: summaryTokens } = await updateSummary(summary, messages));
    }

    const completion = await getLLM().chat.completions.create({
      model: MODEL,
      messages: buildContext(messages, mode, newSummary),
    });

    // Use the provider's own token counts instead of estimating them ourselves
    const body: ChatResponse = {
      reply: completion.choices[0]?.message?.content ?? "",
      usage: {
        promptTokens: completion.usage?.prompt_tokens ?? 0,
        completionTokens: completion.usage?.completion_tokens ?? 0,
        summaryTokens,
      },
      summary: newSummary,
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "LLM request failed" }, { status: 502 });
  }
}
