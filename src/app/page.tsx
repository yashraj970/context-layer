"use client";

import { FormEvent, useState } from "react";
import { ChatMessage, ChatResponse, TokenUsage } from "@/lib/types";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // One entry per request, so we can see how prompt size changes turn by turn
  const [turns, setTurns] = useState<TokenUsage[]>([]);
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
        body: JSON.stringify({ messages: history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const { reply, usage } = data as ChatResponse;
      setMessages([...history, { role: "assistant", content: reply }]);
      setTurns((t) => [...t, usage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setMessages(messages); // drop the failed message so it can be resent
      setInput(text);
    } finally {
      setLoading(false);
    }
  }

  const totalPrompt = turns.reduce((sum, t) => sum + t.promptTokens, 0);
  const totalCompletion = turns.reduce((sum, t) => sum + t.completionTokens, 0);
  const maxPrompt = Math.max(1, ...turns.map((t) => t.promptTokens));

  return (
    <main className="h-screen grid grid-cols-[1fr_320px] bg-zinc-950 text-zinc-100">
      {/* Chat */}
      <section className="flex flex-col min-h-0">
        <header className="px-6 py-4 border-b border-zinc-800">
          <h1 className="text-lg font-semibold">ContextLayer</h1>
          <p className="text-xs text-zinc-400">Phase 1 · baseline: full history sent on every request</p>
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
        <dl className="grid grid-cols-2 gap-3 mb-6 text-sm">
          <div className="rounded-lg bg-zinc-900 p-3">
            <dt className="text-xs text-zinc-400">Prompt (total)</dt>
            <dd className="text-xl font-semibold">{totalPrompt.toLocaleString()}</dd>
          </div>
          <div className="rounded-lg bg-zinc-900 p-3">
            <dt className="text-xs text-zinc-400">Reply (total)</dt>
            <dd className="text-xl font-semibold">{totalCompletion.toLocaleString()}</dd>
          </div>
        </dl>

        <h3 className="text-xs text-zinc-400 mb-2">Prompt tokens per turn</h3>
        <ol className="space-y-2">
          {turns.map((t, i) => (
            <li key={i} className="text-xs">
              <div className="flex justify-between mb-1">
                <span>Turn {i + 1}</span>
                <span>{t.promptTokens.toLocaleString()}</span>
              </div>
              <div className="h-2 rounded bg-zinc-800">
                <div
                  className="h-2 rounded bg-blue-500"
                  style={{ width: `${(t.promptTokens / maxPrompt) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </main>
  );
}
