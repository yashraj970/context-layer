import { NextRequest, NextResponse } from "next/server";
import { getLLM, MODEL } from "@/lib/llm";
import { buildContext } from "@/lib/context";
import { ChatMessage, ChatResponse } from "@/lib/types";

export async function POST(request: NextRequest) {
  // The client sends the full history; the server stays stateless (for now).
  const { messages } = (await request.json()) as { messages: ChatMessage[] };

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages must be a non-empty array" }, { status: 400 });
  }
  if (!process.env.OPENROUTER_API_KEY || !MODEL) {
    return NextResponse.json(
      { error: "Set OPENROUTER_API_KEY and OPENROUTER_MODEL in .env.local" },
      { status: 500 }
    );
  }

  try {
    const completion = await getLLM().chat.completions.create({
      model: MODEL,
      messages: buildContext(messages),
    });

    // Use the provider's own token counts instead of estimating them ourselves
    const body: ChatResponse = {
      reply: completion.choices[0]?.message?.content ?? "",
      usage: {
        promptTokens: completion.usage?.prompt_tokens ?? 0,
        completionTokens: completion.usage?.completion_tokens ?? 0,
      },
    };
    return NextResponse.json(body);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "LLM request failed" }, { status: 502 });
  }
}
