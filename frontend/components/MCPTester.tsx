"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useStore } from "@/hooks/useStore";
import { sendMCPChat, type MCPChatMessage, type MCPToolCall } from "@/lib/api";

type TabType = "chat" | "connect";

interface DisplayMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolCalls?: MCPToolCall[];
  timestamp: number;
}

const CONNECTION_TYPES = [
  {
    type: "claude" as const,
    name: "Claude Desktop",
    icon: "◇",
    description: "Connect Claude Desktop via MCP",
    configSnippet: `{
  "mcpServers": {
    "weave-observatory": {
      "command": "python",
      "args": ["-m", "backend.mcp_server"],
      "cwd": "/path/to/weave"
    }
  }
}`,
  },
  {
    type: "cursor" as const,
    name: "Cursor IDE",
    icon: "▢",
    description: "Connect Cursor AI via MCP",
    configSnippet: `# In Cursor settings, add MCP server:
Server URL: http://localhost:8000/mcp
Transport: SSE`,
  },
  {
    type: "openai" as const,
    name: "OpenAI Assistants",
    icon: "○",
    description: "Connect via function calling",
    configSnippet: `# Use the REST API endpoints:
GET  /api/mcp/tools      - List available tools
POST /api/mcp/execute    - Execute a tool`,
  },
  {
    type: "custom" as const,
    name: "Custom Integration",
    icon: "◈",
    description: "Build your own integration",
    configSnippet: `# WebSocket endpoint for real-time traces:
ws://localhost:8000/ws

# Events: trace, anomaly, simulation_complete`,
  },
];

export default function MCPTester() {
  const [activeTab, setActiveTab] = useState<TabType>("chat");

  return (
    <div className="flex flex-col h-full overflow-hidden bg-bg">
      {/* Tab Header */}
      <div className="flex items-center gap-1 px-4 py-2 border-b border-line-subtle bg-bg-raised">
        <button
          onClick={() => setActiveTab("chat")}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
            activeTab === "chat"
              ? "bg-accent/10 text-accent"
              : "text-text-ghost hover:text-text-secondary"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            </svg>
            Chat
          </span>
        </button>
        <button
          onClick={() => setActiveTab("connect")}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
            activeTab === "connect"
              ? "bg-accent/10 text-accent"
              : "text-text-ghost hover:text-text-secondary"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4" strokeLinecap="round" />
            </svg>
            Connect
          </span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "chat" ? <ChatTab /> : <ConnectTab />}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   CHAT TAB - Observatory AI Assistant with Tool Calls
   ════════════════════════════════════════════════════════════════════════════ */

function ChatTab() {
  const { state } = useStore();
  const [messages, setMessages] = useState<DisplayMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `**Welcome to Observatory AI**

I can help you understand your agent system with real-time insights. I'll automatically use the right tools to answer your questions.

Try asking:
- "How much is Platform spending?"
- "Are there any anomalies?"
- "How is the SupportAgent performing?"
- "Give me optimization tips for Backend"
- "Forecast costs for ML"`,
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = useCallback(async () => {
    if (!input.trim() || loading) return;

    const userMsg: DisplayMessage = {
      id: `user_${Date.now()}`,
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const history: MCPChatMessage[] = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .slice(-10)
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

      const response = await sendMCPChat(userMsg.content, history);

      // Add tool calls if any
      if (response.tool_calls && response.tool_calls.length > 0) {
        const toolMsg: DisplayMessage = {
          id: `tool_${Date.now()}`,
          role: "tool",
          content: "",
          toolCalls: response.tool_calls,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, toolMsg]);
      }

      // Add assistant response
      const assistantMsg: DisplayMessage = {
        id: `assistant_${Date.now()}`,
        role: "assistant",
        content: response.reply,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (e) {
      const errorMsg: DisplayMessage = {
        id: `error_${Date.now()}`,
        role: "assistant",
        content: `Sorry, I encountered an error: ${e instanceof Error ? e.message : "Unknown error"}. Make sure the backend is running.`,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }, [input, loading, messages]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const suggestions = [
    "What's the usage for Platform?",
    "Show me any anomalies",
    "How is SupportAgent performing?",
    "Forecast costs for Backend",
  ];

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* System context indicator */}
      {state.graphData && (
        <div className="px-4 py-2 border-b border-line-subtle bg-emerald-500/5">
          <div className="flex items-center gap-2 text-2xs">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-emerald-400 font-medium">System data loaded</span>
            <span className="text-text-ghost">
              {state.graphData.nodes.length} agents · {state.liveTraces.length} traces
            </span>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {loading && (
          <div className="flex items-start gap-3">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500/20 to-blue-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-violet-400 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
              </svg>
            </div>
            <div className="flex items-center gap-2 py-2">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-accent rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
              <span className="text-xs text-text-ghost">Analyzing...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Suggestions */}
      {messages.length <= 2 && (
        <div className="px-4 pb-2">
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => setInput(s)}
                className="px-3 py-1.5 text-xs bg-bg-surface border border-line-subtle rounded-full text-text-secondary hover:text-text-primary hover:border-line transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="border-t border-line-subtle bg-bg-raised p-4">
        <div className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your agents, costs, anomalies..."
            disabled={loading}
            className="flex-1 bg-bg border border-line-subtle rounded-lg px-4 py-2.5 text-sm text-text-primary placeholder:text-text-ghost focus:outline-none focus:border-accent disabled:opacity-50"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>
        <p className="text-2xs text-text-ghost mt-2 text-center">
          AI-powered observatory • Automatically uses MCP tools
        </p>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MESSAGE BUBBLE - Renders chat messages with tool call visualization
   ════════════════════════════════════════════════════════════════════════════ */

function MessageBubble({ message }: { message: DisplayMessage }) {
  const { role, content, toolCalls } = message;

  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-accent text-white px-4 py-2.5 rounded-2xl rounded-br-md max-w-lg">
          <p className="text-sm">{content}</p>
        </div>
      </div>
    );
  }

  if (role === "tool" && toolCalls && toolCalls.length > 0) {
    return (
      <div className="flex justify-start">
        <div className="space-y-2 max-w-lg">
          {toolCalls.map((tc, i) => (
            <ToolCallCard key={i} toolCall={tc} index={i} />
          ))}
        </div>
      </div>
    );
  }

  if (role === "assistant") {
    return (
      <div className="flex items-start gap-3">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500/20 to-blue-500/20 flex items-center justify-center shrink-0">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2">
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" strokeLinecap="round" />
          </svg>
        </div>
        <div className="bg-bg-surface border border-line-subtle px-4 py-3 rounded-2xl rounded-tl-md max-w-lg">
          <div className="text-sm text-text-primary prose-sm">
            <FormattedText text={content} />
          </div>
        </div>
      </div>
    );
  }

  return null;
}

/* ════════════════════════════════════════════════════════════════════════════
   TOOL CALL CARD - Visual representation of MCP tool execution
   ════════════════════════════════════════════════════════════════════════════ */

function ToolCallCard({ toolCall, index }: { toolCall: MCPToolCall; index: number }) {
  const [expanded, setExpanded] = useState(false);

  const toolIcons: Record<string, string> = {
    get_department_usage: "$",
    get_department_agents: "⬡",
    get_optimization_tips: "✦",
    query_agent_performance: "◉",
    get_anomalies: "⚠",
    get_cost_forecast: "📈",
    set_budget_limit: "🎯",
    export_report: "📄",
  };

  const toolColors: Record<string, string> = {
    get_department_usage: "from-emerald-500/20 to-emerald-600/10 border-emerald-500/30",
    get_department_agents: "from-blue-500/20 to-blue-600/10 border-blue-500/30",
    get_optimization_tips: "from-amber-500/20 to-amber-600/10 border-amber-500/30",
    query_agent_performance: "from-violet-500/20 to-violet-600/10 border-violet-500/30",
    get_anomalies: "from-red-500/20 to-red-600/10 border-red-500/30",
    get_cost_forecast: "from-cyan-500/20 to-cyan-600/10 border-cyan-500/30",
    set_budget_limit: "from-pink-500/20 to-pink-600/10 border-pink-500/30",
    export_report: "from-zinc-500/20 to-zinc-600/10 border-zinc-500/30",
  };

  const colorClass = toolColors[toolCall.tool] || "from-violet-500/20 to-blue-500/10 border-violet-500/30";
  const icon = toolIcons[toolCall.tool] || "⚡";

  return (
    <div
      className={`bg-gradient-to-r ${colorClass} border rounded-xl overflow-hidden animate-fade-up`}
      style={{ animationDelay: `${index * 100}ms` }}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center gap-3 hover:bg-white/5 transition-colors"
      >
        <div className="w-8 h-8 rounded-lg bg-black/20 flex items-center justify-center text-base">
          {icon}
        </div>
        <div className="flex-1 text-left">
          <div className="flex items-center gap-2">
            <span className="text-2xs font-medium text-violet-400 uppercase tracking-wide">Tool Call</span>
            <div className="w-1 h-1 rounded-full bg-emerald-400" />
            <span className="text-2xs text-emerald-400">Complete</span>
          </div>
          <span className="text-xs font-mono text-text-primary">{toolCall.tool}</span>
        </div>
        <svg
          className={`w-4 h-4 text-text-ghost transition-transform ${expanded ? "rotate-180" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {expanded && Object.keys(toolCall.params).length > 0 && (
        <div className="px-4 pb-3 border-t border-white/10">
          <div className="mt-3 bg-black/30 rounded-lg px-3 py-2 font-mono text-2xs">
            <div className="text-text-ghost mb-1">Parameters:</div>
            {Object.entries(toolCall.params).map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-text-secondary">{k}:</span>
                <span className="text-emerald-400">{JSON.stringify(v)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   FORMATTED TEXT - Simple markdown-like text formatting
   ════════════════════════════════════════════════════════════════════════════ */

function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");

  return (
    <div className="space-y-1.5">
      {lines.map((line, i) => {
        if (line.startsWith("**") && line.endsWith("**")) {
          return (
            <p key={i} className="font-semibold text-text-primary">
              {line.slice(2, -2)}
            </p>
          );
        }
        const parts = line.split(/\*\*(.*?)\*\*/g);
        if (parts.length > 1) {
          return (
            <p key={i}>
              {parts.map((part, j) =>
                j % 2 === 1 ? (
                  <strong key={j} className="font-semibold text-text-primary">{part}</strong>
                ) : (
                  <span key={j} className="text-text-secondary">{part}</span>
                )
              )}
            </p>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <p key={i} className="text-text-secondary pl-3 flex">
              <span className="text-accent mr-2">•</span>
              {line.slice(2)}
            </p>
          );
        }
        if (!line.trim()) {
          return <div key={i} className="h-2" />;
        }
        return (
          <p key={i} className="text-text-secondary">
            {line}
          </p>
        );
      })}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   CONNECT TAB - MCP Connection Hub
   ════════════════════════════════════════════════════════════════════════════ */

function ConnectTab() {
  const { state } = useStore();
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copyConfig = (config: string) => {
    navigator.clipboard.writeText(config);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedConnection = CONNECTION_TYPES.find((c) => c.type === selectedType);

  const activeConnections = state.wsConnected
    ? [{ id: "ws", name: "WebSocket Client", status: "connected", requests: state.liveTraces.length }]
    : [];

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left: Connection types */}
      <div className="w-72 border-r border-line-subtle overflow-y-auto">
        <div className="p-4 space-y-2">
          <div className="text-2xs font-medium text-text-ghost uppercase tracking-wide mb-3">
            Available Integrations
          </div>
          {CONNECTION_TYPES.map((conn) => (
            <button
              key={conn.type}
              onClick={() => setSelectedType(selectedType === conn.type ? null : conn.type)}
              className={`w-full text-left p-3 rounded-lg border transition-all ${
                selectedType === conn.type
                  ? "bg-accent/10 border-accent/30 text-text-primary"
                  : "bg-bg-surface border-line-subtle text-text-secondary hover:border-line hover:bg-bg-hover"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-bg flex items-center justify-center text-lg">
                  {conn.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{conn.name}</div>
                  <div className="text-2xs text-text-ghost truncate">{conn.description}</div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {activeConnections.length > 0 && (
          <div className="p-4 border-t border-line-subtle">
            <div className="text-2xs font-medium text-text-ghost uppercase tracking-wide mb-3">
              Active Connections
            </div>
            {activeConnections.map((conn) => (
              <div
                key={conn.id}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-bg-surface border border-line-subtle"
              >
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-text-primary truncate">{conn.name}</div>
                  <div className="text-2xs text-text-ghost">{conn.requests} traces received</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Configuration panel */}
      <div className="flex-1 overflow-y-auto">
        {selectedConnection ? (
          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-sm font-medium text-text-primary flex items-center gap-2">
                <span className="text-lg">{selectedConnection.icon}</span>
                {selectedConnection.name} Setup
              </h3>
              <p className="text-xs text-text-secondary mt-1">
                {selectedConnection.description}
              </p>
            </div>

            {/* MCP Tools */}
            <div className="space-y-3">
              <div className="text-2xs font-medium text-text-ghost uppercase tracking-wide">
                Available MCP Tools
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { name: "get_department_usage", desc: "Token & cost summary" },
                  { name: "get_department_agents", desc: "Per-agent breakdown" },
                  { name: "query_agent_performance", desc: "Agent metrics" },
                  { name: "get_anomalies", desc: "Detect anomalies" },
                  { name: "get_optimization_tips", desc: "Cost reduction advice" },
                  { name: "get_cost_forecast", desc: "30-day projections" },
                  { name: "set_budget_limit", desc: "Set department budget" },
                  { name: "export_report", desc: "Generate reports" },
                ].map((tool) => (
                  <div key={tool.name} className="p-2.5 rounded-lg bg-bg-surface border border-line-subtle">
                    <div className="text-xs font-mono text-accent">{tool.name}</div>
                    <div className="text-2xs text-text-ghost mt-0.5">{tool.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Config snippet */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-2xs font-medium text-text-ghost uppercase tracking-wide">
                  Configuration
                </div>
                <button
                  onClick={() => copyConfig(selectedConnection.configSnippet)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-2xs font-medium bg-bg-surface border border-line-subtle text-text-secondary hover:text-text-primary transition-colors"
                >
                  {copied ? (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                      Copied!
                    </>
                  ) : (
                    <>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="9" y="9" width="13" height="13" rx="2" />
                        <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
                      </svg>
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-zinc-900 border border-line-subtle overflow-x-auto">
                <code className="text-xs font-mono text-emerald-400 whitespace-pre">
                  {selectedConnection.configSnippet}
                </code>
              </pre>
            </div>

            {/* API Endpoints */}
            <div className="space-y-3">
              <div className="text-2xs font-medium text-text-ghost uppercase tracking-wide">
                API Endpoints
              </div>
              <div className="space-y-2">
                {[
                  { method: "GET", path: "/api/mcp/tools", desc: "List all tools" },
                  { method: "POST", path: "/api/mcp/execute", desc: "Execute a tool" },
                  { method: "POST", path: "/api/mcp/chat", desc: "Chat with AI" },
                  { method: "WS", path: "/ws", desc: "Real-time traces" },
                ].map((ep) => (
                  <div key={ep.path} className="flex items-center gap-3 p-2.5 rounded-lg bg-bg-surface border border-line-subtle">
                    <span
                      className={`text-2xs font-mono font-medium px-1.5 py-0.5 rounded ${
                        ep.method === "GET"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : ep.method === "POST"
                          ? "bg-blue-500/20 text-blue-400"
                          : "bg-violet-500/20 text-violet-400"
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="text-xs font-mono text-text-primary">{ep.path}</span>
                    <span className="text-2xs text-text-ghost ml-auto">{ep.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <div className="text-center space-y-3 px-8">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-bg-surface border border-line-subtle flex items-center justify-center">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-text-ghost">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" strokeLinecap="round" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-text-secondary">Select an Integration</p>
                <p className="text-xs text-text-ghost mt-1">
                  Choose an AI platform to connect for observability
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
