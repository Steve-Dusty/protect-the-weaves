"use client";

import { useState, useRef, useEffect } from "react";
import type { ChatMessage } from "@/types";
import { sendChatMessage } from "@/lib/api";

const SUGGESTIONS = [
  "What's the slowest agent?",
  "Where are tokens being wasted?",
  "Which agents have errors?",
  "How can I reduce latency?",
];

export default function ChatPanel() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = { role: "user", content: trimmed };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setLoading(true);

    try {
      const res = await sendChatMessage(trimmed, updated);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.reply },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Failed to get a response. Make sure the backend is running." },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="space-y-4 pt-8">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-bg-surface border border-line mb-3">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-text-ghost">
                  <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <p className="text-xs text-text-tertiary">
                Ask anything about your agent system
              </p>
              <p className="text-2xs text-text-ghost mt-1">
                Uses your simulation data as context
              </p>
            </div>

            {/* Suggestions */}
            <div className="flex flex-wrap gap-1.5 justify-center px-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="px-2.5 py-1.5 text-2xs text-text-tertiary bg-bg-surface border border-line rounded-md hover:border-line hover:text-text-secondary transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`animate-fade-up ${
              msg.role === "user" ? "flex justify-end" : ""
            }`}
            style={{ animationDelay: "0ms" }}
          >
            {msg.role === "user" ? (
              <div className="max-w-[85%] px-3 py-2 rounded-lg bg-bg-surface text-xs text-text-primary">
                {msg.content}
              </div>
            ) : (
              <div className="max-w-[95%] space-y-1">
                <div className="flex items-center gap-1.5 mb-1">
                  <div className="w-4 h-4 rounded-md bg-accent-muted flex items-center justify-center">
                    <svg width="8" height="8" viewBox="0 0 24 24" fill="none" className="text-accent">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" fill="currentColor"/>
                    </svg>
                  </div>
                  <span className="text-2xs text-text-ghost">DevTools</span>
                </div>
                <div className="px-3 py-2 rounded-lg border border-line-subtle text-xs text-text-secondary leading-relaxed whitespace-pre-wrap">
                  {formatMarkdownLight(msg.content)}
                </div>
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 animate-fade-in">
            <div className="w-4 h-4 rounded-md bg-accent-muted flex items-center justify-center">
              <svg width="8" height="8" viewBox="0 0 24 24" fill="none" className="text-accent">
                <path d="M12 2L2 7l10 5 10-5-10-5z" fill="currentColor"/>
              </svg>
            </div>
            <div className="flex gap-1">
              <span className="w-1 h-1 rounded-full bg-text-ghost animate-pulse" style={{ animationDelay: "0ms" }} />
              <span className="w-1 h-1 rounded-full bg-text-ghost animate-pulse" style={{ animationDelay: "150ms" }} />
              <span className="w-1 h-1 rounded-full bg-text-ghost animate-pulse" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-line-subtle">
        <div className="flex gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your agents..."
            disabled={loading}
            className="
              flex-1 bg-bg border border-line rounded-md px-3 py-2
              text-xs text-text-primary placeholder:text-text-ghost
              focus:outline-none focus:border-accent/40
              transition-colors disabled:opacity-50
            "
          />
          <button
            onClick={() => send(input)}
            disabled={loading || !input.trim()}
            className="
              px-3 py-2 rounded-md text-xs font-medium
              bg-text-primary text-bg
              hover:bg-text-secondary
              transition-colors
              disabled:opacity-30 disabled:cursor-not-allowed
            "
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M22 2L15 22l-4-9-9-4 20-7z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Minimal markdown: bold **text** rendering */
function formatMarkdownLight(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <span key={i} className="text-text-primary font-medium">
          {part.slice(2, -2)}
        </span>
      );
    }
    return part;
  });
}
