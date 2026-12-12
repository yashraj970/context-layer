import { NextRequest, NextResponse } from "next/server";
import { isConfigured } from "@/lib/llm";
import { rememberFrom } from "@/lib/memory";
import { ChatRequest, EMPTY_SUMMARY } from "@/lib/types";

// Called when the user starts a new chat. Messages still in the recent window were never
// mined for memories, so do it now; otherwise a short session would leave nothing behind.
export async function POST(request: NextRequest) {
  const { messages = [], summary = EMPTY_SUMMARY } = (await request.json()) as Partial<ChatRequest>;
  const remaining = messages.slice(summary.summarizedUpTo);

  if (remaining.length === 0 || !isConfigured()) {
    return NextResponse.json({ memoryTokens: 0 });
  }

  try {
    return NextResponse.json({ memoryTokens: await rememberFrom(remaining) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Saving memories failed" }, { status: 502 });
  }
}
