"use client";

import { FormEvent, useState } from "react";
import {
  ChatMessage,
  ChatResponse,
  ContextMode,
  EMPTY_SUMMARY,
  Memory,
  SummaryState,
  TokenUsage,
} from "@/lib/types";

type Turn = TokenUsage & { mode: ContextMode };

export default function Home() {
  const [mode, setMode] = useState<ContextMode>("layered");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [summary, setSummary] = useState<SummaryState>(EMPTY_SUMMARY);
  const [recalled, setRecalled] = useState<Memory[]>([]); // memories used in the last turn
  // One entry per request, so we can see how prompt size changes turn by turn
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, mode, summary }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const { reply, usage, summary: newSummary, recalled } = data as ChatResponse;
      setMessages([...history, { role: "assistant", content: reply }]);
      setSummary(newSummary);
      setRecalled(recalled);
      setTurns((t) => [...t, { ...usage, mode }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setMessages(messages); // drop the failed message so it can be resent
      setInput(text);
    } finally {
      setLoading(false);
    }
  }

  // End the session: save its remaining memories, then start over.
  // Memories stay in the database, so the next chat can recall them.
  async function newChat() {
    if (mode === "layered" && messages.length > 0) {
      setLoading(true);
      await fetch("/api/session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, summary }),
      }).catch(() => {});
      setLoading(false);
    }
    setMessages([]);
    setSummary(EMPTY_SUMMARY);
    setRecalled([]);
    setTurns([]);
    setError("");
  }

  const totalPrompt = turns.reduce((sum, t) => sum + t.promptTokens, 0);
  const totalSummary = turns.reduce((sum, t) => sum + t.summaryTokens, 0);
  const totalMemory = turns.reduce((sum, t) => sum + t.memoryTokens, 0);
  const totalCompletion = turns.reduce((sum, t) => sum + t.completionTokens, 0);
  const turnTotal = (t: Turn) => t.promptTokens + t.summaryTokens + t.memoryTokens;
  const maxTurn = Math.max(1, ...turns.map(turnTotal));

  return (
    <main className="h-screen grid grid-cols-[1fr_340px] bg-zinc-950 text-zinc-100">
      {/* Chat */}
      <section className="flex flex-col min-h-0">
        <header className="flex items-center gap-4 px-6 py-4 border-b border-zinc-800">
          <div className="flex-1">
            <h1 className="text-lg font-semibold">ContextLayer</h1>
            <p className="text-xs text-zinc-400">
              {mode === "full"
                ? "Full history: the whole conversation is sent on every request"
                : "Layered: recalled memories + session summary + recent messages"}
            </p>
          </div>
          <div className="flex rounded-lg bg-zinc-900 p-1 text-sm">
            {(["full", "layered"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                disabled={loading}
                className={`rounded-md px-3 py-1 capitalize ${
                  mode === m ? "bg-zinc-700" : "text-zinc-400"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button onClick={newChat} disabled={loading} className="text-sm text-zinc-400 hover:text-zinc-100">
            New chat
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-[75%] whitespace-pre-wrap rounded-lg px-4 py-2 text-sm ${
                m.role === "user" ? "ml-auto bg-blue-600" : "bg-zinc-800"
              }`}
            >
              {m.content}
            </div>
          ))}
          {loading && <p className="text-sm text-zinc-400">Thinking...</p>}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        <form onSubmit={send} className="flex gap-2 p-4 border-t border-zinc-800">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask something about your project..."
            className="flex-1 rounded-lg bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          />
          <button
            disabled={loading || !input.trim()}
            className="rounded-lg bg-blue-600 px-4 text-sm font-medium disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </section>

      {/* Token usage panel */}
      <aside className="border-l border-zinc-800 p-5 overflow-y-auto">
        <h2 className="font-semibold mb-4">Token usage</h2>
        <dl className="grid grid-cols-2 gap-2 mb-6 text-sm">
          <Stat label="Prompt" value={totalPrompt} />
          <Stat label="Replies" value={totalCompletion} />
          <Stat label="Summarizing" value={totalSummary} />
          <Stat label="Memory extraction" value={totalMemory} />
        </dl>

        <div className="flex gap-3 text-xs text-zinc-400 mb-2">
          <span className="flex items-center gap-1">
            <i className="w-2 h-2 rounded-sm bg-blue-500" /> prompt
          </span>
          <span className="flex items-center gap-1">
            <i className="w-2 h-2 rounded-sm bg-amber-500" /> summary
          </span>
          <span className="flex items-center gap-1">
            <i className="w-2 h-2 rounded-sm bg-emerald-500" /> memory
          </span>
        </div>
        <ol className="space-y-2 mb-6">
          {turns.map((t, i) => (
            <li key={i} className="text-xs">
              <div className="flex justify-between mb-1">
                <span>
                  Turn {i + 1} <span className="text-zinc-500">· {t.mode}</span>
                </span>
                <span>{turnTotal(t).toLocaleString()}</span>
              </div>
              <div className="flex h-2 rounded bg-zinc-800 overflow-hidden">
                <div className="bg-blue-500" style={{ width: `${(t.promptTokens / maxTurn) * 100}%` }} />
                <div className="bg-amber-500" style={{ width: `${(t.summaryTokens / maxTurn) * 100}%` }} />
                <div className="bg-emerald-500" style={{ width: `${(t.memoryTokens / maxTurn) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>

        <h3 className="text-xs text-zinc-400 mb-2">Recalled memories (last turn)</h3>
        <ul className="space-y-1 mb-6 text-xs">
          {recalled.length === 0 && <li className="text-zinc-500">None</li>}
          {recalled.map((m, i) => (
            <li key={i} className="rounded bg-zinc-900 px-2 py-1">
              <span className="text-emerald-400">{m.kind}</span> · {m.content}{" "}
              <span className="text-zinc-500">
                ({m.similarity === undefined ? "always" : `${Math.round(m.similarity * 100)}% match`})
              </span>
            </li>
          ))}
        </ul>

        <h3 className="text-xs text-zinc-400 mb-2">
          Session summary · covers {summary.summarizedUpTo} of {messages.length} messages
        </h3>
        <p className="whitespace-pre-wrap rounded-lg bg-zinc-900 p-3 text-xs text-zinc-300">
          {summary.text || "Nothing summarized yet."}
        </p>
      </aside>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-zinc-900 p-2">
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className="font-semibold">{value.toLocaleString()}</dd>
    </div>
  );
}
