"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";

type ViewType = "dashboard" | "tickets" | "chat" | "knowledge" | "settings";

interface Ticket {
  id: string;
  subject: string;
  status: "open" | "in_progress" | "resolved";
  priority: "low" | "medium" | "high" | "urgent";
  category: string;
  createdAt: number;
  agent?: string;
}

interface Message {
  id: string;
  role: "user" | "agent" | "system";
  content: string;
  agent?: string;
  latency?: number;
  tokens?: number;
  timestamp: number;
}

interface DemoStatus {
  running: boolean;
  mode: string;
  stats: {
    requests_generated: number;
    uptime_seconds: number;
    current_rps: number;
  };
}

const API_BASE = "http://localhost:8000";

export default function DemoApp() {
  const [activeView, setActiveView] = useState<ViewType>("dashboard");
  const [department, setDepartment] = useState("Platform");
  const [demoStatus, setDemoStatus] = useState<DemoStatus | null>(null);
  const [stats, setStats] = useState({ tickets: 0, resolved: 0, avgResponse: 0, satisfaction: 0 });
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [recentActivity, setRecentActivity] = useState<Array<{ action: string; agent: string; time: string; type: string }>>([]);
  const [ws, setWs] = useState<WebSocket | null>(null);

  // Fetch demo status periodically
  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/demo/status`);
        if (res.ok) setDemoStatus(await res.json());
      } catch (e) {
        console.error("Failed to fetch demo status");
      }
    };
    fetchStatus();
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  // Connect to WebSocket for live updates
  useEffect(() => {
    const websocket = new WebSocket("ws://localhost:8000/ws");

    websocket.onopen = () => {
      console.log("[SupportHub] WebSocket connected");
    };

    websocket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        if (msg.type === "trace") {
          // Add to recent activity
          setRecentActivity((prev) => [
            {
              action: msg.data.action || "Request processed",
              agent: msg.data.agent || "System",
              time: "Just now",
              type: msg.data.error ? "error" : "success",
            },
            ...prev.slice(0, 9), // Keep last 10
          ]);

          // Create a ticket for this request
          const newTicket: Ticket = {
            id: `TKT-${msg.data.request_id || Math.random().toString(36).substr(2, 9).toUpperCase()}`,
            subject: msg.data.action || "Support request",
            status: msg.data.error ? "open" : "resolved",
            priority: msg.data.latency_ms > 500 ? "high" : "medium",
            category: msg.data.agent?.includes("Billing") ? "Billing" : msg.data.agent?.includes("Search") ? "Search" : "Support",
            createdAt: Date.now(),
            agent: msg.data.agent,
          };
          setTickets((prev) => [newTicket, ...prev.slice(0, 49)]); // Keep last 50

          // Update stats
          setStats((prev) => ({
            tickets: prev.tickets + 1,
            resolved: msg.data.error ? prev.resolved : prev.resolved + 1,
            avgResponse: Math.round((prev.avgResponse * prev.tickets + msg.data.latency_ms) / (prev.tickets + 1)),
            satisfaction: msg.data.error ? Math.max(0, prev.satisfaction - 1) : Math.min(100, prev.satisfaction + 0.5),
          }));
        }
      } catch (e) {
        console.error("Failed to parse WebSocket message:", e);
      }
    };

    websocket.onerror = (error) => {
      console.error("[SupportHub] WebSocket error:", error);
    };

    websocket.onclose = () => {
      console.log("[SupportHub] WebSocket disconnected");
    };

    setWs(websocket);

    return () => {
      websocket.close();
    };
  }, []);

  const departments = ["Platform", "ML", "Product", "Backend", "Design", "Infra", "Frontend", "Ops"];

  return (
    <div className="flex h-screen bg-[#0a0a0f] text-white overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-[#0d0d14] flex flex-col">
        {/* Logo */}
        <div className="p-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <div>
              <h1 className="font-semibold text-sm">SupportHub</h1>
              <p className="text-[10px] text-zinc-500">AI-Powered Support</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          <NavItem icon={<DashboardIcon />} label="Dashboard" active={activeView === "dashboard"} onClick={() => setActiveView("dashboard")} />
          <NavItem icon={<TicketIcon />} label="Tickets" active={activeView === "tickets"} onClick={() => setActiveView("tickets")} badge="3" />
          <NavItem icon={<ChatIcon />} label="Live Chat" active={activeView === "chat"} onClick={() => setActiveView("chat")} />
          <NavItem icon={<BookIcon />} label="Knowledge Base" active={activeView === "knowledge"} onClick={() => setActiveView("knowledge")} />

          <div className="pt-4 mt-4 border-t border-white/5">
            <NavItem icon={<SettingsIcon />} label="Settings" active={activeView === "settings"} onClick={() => setActiveView("settings")} />
          </div>
        </nav>

        {/* Department Selector */}
        <div className="p-4 border-t border-white/5">
          <label className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2 block">Department</label>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/50 cursor-pointer"
          >
            {departments.map((d) => (
              <option key={d} value={d} className="bg-[#0d0d14]">{d}</option>
            ))}
          </select>
        </div>

        {/* Demo Mode Indicator */}
        <div className="p-4 border-t border-white/5">
          <div className={`p-3 rounded-xl ${demoStatus?.running ? "bg-emerald-500/10 border border-emerald-500/20" : "bg-zinc-800/50 border border-white/5"}`}>
            <div className="flex items-center gap-2 mb-2">
              <div className={`w-2 h-2 rounded-full ${demoStatus?.running ? "bg-emerald-400 animate-pulse" : "bg-zinc-600"}`} />
              <span className="text-xs font-medium">{demoStatus?.running ? "Demo Running" : "Demo Idle"}</span>
            </div>
            {demoStatus?.running && (
              <div className="text-[10px] text-zinc-400">
                Mode: {demoStatus.mode} · {demoStatus.stats?.requests_generated || 0} requests
              </div>
            )}
          </div>
        </div>

        {/* Observatory Link */}
        <div className="p-4 border-t border-white/5">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 text-sm font-medium transition-all shadow-lg shadow-purple-500/20"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 2a10 10 0 0 0 0 20" />
              <path d="M2 12h20" />
            </svg>
            Open Observatory
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-14 border-b border-white/5 bg-[#0d0d14]/50 backdrop-blur-xl flex items-center justify-between px-6">
          <div>
            <h2 className="font-semibold">{getViewTitle(activeView)}</h2>
            <p className="text-xs text-zinc-500">{getViewSubtitle(activeView, department)}</p>
          </div>
          <div className="flex items-center gap-3">
            <DemoControls demoStatus={demoStatus} />
            <button className="p-2 rounded-lg hover:bg-white/5 transition-colors relative">
              <BellIcon />
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
            </button>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-xs font-bold">
              DU
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-auto">
          {activeView === "dashboard" && <DashboardView stats={stats} department={department} recentActivity={recentActivity} />}
          {activeView === "tickets" && <TicketsView department={department} tickets={tickets} />}
          {activeView === "chat" && <ChatView department={department} />}
          {activeView === "knowledge" && <KnowledgeView />}
          {activeView === "settings" && <SettingsView />}
        </div>
      </main>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   DEMO CONTROLS
   ════════════════════════════════════════════════════════════════════════════ */

function DemoControls({ demoStatus }: { demoStatus: DemoStatus | null }) {
  const [loading, setLoading] = useState(false);

  const startDemo = async (mode: string) => {
    setLoading(true);
    try {
      await fetch(`${API_BASE}/api/demo/start?mode=${mode}`, { method: "POST" });
    } catch (e) {
      console.error("Failed to start demo");
    }
    setLoading(false);
  };

  const stopDemo = async () => {
    setLoading(true);
    try {
      await fetch(`${API_BASE}/api/demo/stop`, { method: "POST" });
    } catch (e) {
      console.error("Failed to stop demo");
    }
    setLoading(false);
  };

  if (demoStatus?.running) {
    return (
      <button
        onClick={stopDemo}
        disabled={loading}
        className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20"
      >
        Stop Demo
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <select
        onChange={(e) => e.target.value && startDemo(e.target.value)}
        disabled={loading}
        className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-medium border border-emerald-500/20 cursor-pointer focus:outline-none"
        defaultValue=""
      >
        <option value="" disabled>Start Demo</option>
        <option value="light">Light Traffic</option>
        <option value="normal">Normal Traffic</option>
        <option value="peak">Peak Traffic</option>
      </select>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   DASHBOARD VIEW
   ════════════════════════════════════════════════════════════════════════════ */

function DashboardView({ stats, department, recentActivity }: { stats: any; department: string; recentActivity: any[] }) {
  const openTickets = stats.tickets - stats.resolved;
  const resolvedRate = stats.tickets > 0 ? Math.round((stats.resolved / stats.tickets) * 100) : 0;

  return (
    <div className="p-6 space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard icon={<TicketIcon />} label="Total Tickets" value={stats.tickets} change={`${openTickets} open`} color="blue" />
        <StatCard icon={<CheckIcon />} label="Resolved" value={stats.resolved} change={`${resolvedRate}% rate`} color="emerald" />
        <StatCard icon={<ClockIcon />} label="Avg Response" value={`${stats.avgResponse}ms`} change={stats.avgResponse < 300 ? "Fast" : "Normal"} color="purple" />
        <StatCard icon={<StarIcon />} label="Satisfaction" value={`${Math.round(stats.satisfaction)}%`} change="Real-time" color="amber" />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-3 gap-4">
        <QuickAction
          icon={<PlusIcon />}
          title="New Ticket"
          description="Create a support ticket"
          color="indigo"
        />
        <QuickAction
          icon={<ChatIcon />}
          title="Start Chat"
          description="Talk to AI support"
          color="purple"
        />
        <QuickAction
          icon={<SearchIcon />}
          title="Search KB"
          description="Find answers fast"
          color="cyan"
        />
      </div>

      {/* Recent Activity & AI Agents */}
      <div className="grid grid-cols-2 gap-6">
        {/* Recent Activity */}
        <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <ActivityIcon />
            Recent Activity
          </h3>
          <div className="space-y-3">
            {recentActivity.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-8">Start demo mode to see live activity</p>
            ) : (
              recentActivity.slice(0, 4).map((item, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.04] transition-colors">
                  <div className={`w-2 h-2 rounded-full ${item.type === "success" ? "bg-emerald-400" : item.type === "error" ? "bg-red-400" : "bg-blue-400"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{item.action}</p>
                    <p className="text-xs text-zinc-500">{item.agent}</p>
                  </div>
                  <span className="text-xs text-zinc-600">{item.time}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* AI Agents Status */}
        <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <BotIcon />
            AI Agents
          </h3>
          <div className="space-y-3">
            {[
              { name: "RouterAgent", status: "active", requests: 156, latency: 45 },
              { name: "SupportAgent", status: "active", requests: 89, latency: 230 },
              { name: "BillingAgent", status: "active", requests: 34, latency: 180 },
              { name: "SearchAgent", status: "active", requests: 67, latency: 120 },
              { name: "MemoryAgent", status: "idle", requests: 201, latency: 15 },
            ].map((agent) => (
              <div key={agent.name} className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02]">
                <div className={`w-8 h-8 rounded-lg ${agent.status === "active" ? "bg-emerald-500/20" : "bg-zinc-800"} flex items-center justify-center`}>
                  <div className={`w-2 h-2 rounded-full ${agent.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-zinc-600"}`} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{agent.name}</p>
                  <p className="text-xs text-zinc-500">{agent.requests} requests · {agent.latency}ms avg</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${agent.status === "active" ? "bg-emerald-500/10 text-emerald-400" : "bg-zinc-800 text-zinc-500"}`}>
                  {agent.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   TICKETS VIEW
   ════════════════════════════════════════════════════════════════════════════ */

function TicketsView({ department, tickets }: { department: string; tickets: Ticket[] }) {
  const [filter, setFilter] = useState<"all" | "open" | "in_progress" | "resolved">("all");

  const filtered = filter === "all" ? tickets : tickets.filter((t) => t.status === filter);

  return (
    <div className="p-6">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          {(["all", "open", "in_progress", "resolved"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === f ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {f === "all" ? "All" : f === "in_progress" ? "In Progress" : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <button className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 text-sm font-medium flex items-center gap-2">
          <PlusIcon /> New Ticket
        </button>
      </div>

      {/* Tickets Table */}
      <div className="bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-4">
              <TicketIcon />
            </div>
            <h3 className="font-medium mb-2">No tickets yet</h3>
            <p className="text-sm text-zinc-500">Start demo mode or use Live Chat to generate tickets</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Ticket</th>
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Subject</th>
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Status</th>
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Priority</th>
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Agent</th>
                <th className="text-left text-xs font-medium text-zinc-500 px-5 py-4">Created</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ticket) => (
                <tr key={ticket.id} className="border-b border-white/5 hover:bg-white/[0.02] cursor-pointer transition-colors">
                  <td className="px-5 py-4 text-sm font-mono text-indigo-400">{ticket.id}</td>
                  <td className="px-5 py-4 text-sm">{ticket.subject}</td>
                  <td className="px-5 py-4">
                    <StatusBadge status={ticket.status} />
                  </td>
                  <td className="px-5 py-4">
                    <PriorityBadge priority={ticket.priority} />
                  </td>
                  <td className="px-5 py-4 text-sm text-zinc-400">{ticket.agent || "—"}</td>
                  <td className="px-5 py-4 text-sm text-zinc-500">{formatTime(ticket.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   CHAT VIEW
   ════════════════════════════════════════════════════════════════════════════ */

function ChatView({ department }: { department: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    // Add "routing" message
    const routingMsg: Message = {
      id: `routing_${Date.now()}`,
      role: "system",
      content: "Routing to appropriate agent...",
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, routingMsg]);

    try {
      const response = await fetch(`${API_BASE}/api/demo-app/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input.trim(), department, user_name: "Demo User" }),
      });

      // Remove routing message
      setMessages((prev) => prev.filter((m) => m.id !== routingMsg.id));

      if (response.ok) {
        const data = await response.json();
        const agentMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: "agent",
          content: data.success
            ? (data.output || data.action)  // Use actual agent response
            : `Error: ${data.error}`,
          agent: data.agent,
          latency: data.latency_ms,
          tokens: data.tokens,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, agentMsg]);
      } else {
        throw new Error("Request failed");
      }
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== routingMsg.id));
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "agent",
          content: "Sorry, I couldn't process your request. Please make sure the backend is running.",
          agent: "System",
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickActions = [
    "I can't log in",
    "Billing question",
    "API documentation",
    "Reset my password",
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-6">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center mb-4">
              <BotIcon className="w-10 h-10 text-indigo-400" />
            </div>
            <h3 className="text-lg font-semibold mb-2">AI Support Assistant</h3>
            <p className="text-sm text-zinc-500 max-w-md mb-6">
              Get instant help from our AI-powered support team. Your request will be automatically routed to the best agent.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {quickActions.map((action) => (
                <button
                  key={action}
                  onClick={() => setInput(action)}
                  className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10 transition-colors"
                >
                  {action}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-w-3xl mx-auto">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            {loading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center">
                  <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                </div>
                <div className="bg-white/[0.03] border border-white/5 rounded-2xl rounded-tl-md px-4 py-3">
                  <div className="flex items-center gap-2 text-sm text-zinc-400">
                    <div className="flex gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                    Processing...
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-white/5 bg-[#0d0d14]/80 backdrop-blur-xl p-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && handleSend()}
              placeholder="Describe your issue or ask a question..."
              className="flex-1 px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-sm placeholder-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50"
              disabled={loading}
            />
            <button
              onClick={handleSend}
              disabled={loading || !input.trim()}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-600 hover:to-purple-600 disabled:from-zinc-700 disabled:to-zinc-700 disabled:cursor-not-allowed text-sm font-medium transition-all flex items-center gap-2"
            >
              Send
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2 21l21-9L2 3v7l15 2-15 2v7z" />
              </svg>
            </button>
          </div>
          <p className="text-xs text-zinc-600 mt-2 text-center">
            Requests are traced in real-time · Open Observatory to view agent activity
          </p>
        </div>
      </div>
    </div>
  );
}

function ChatMessage({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-4 py-3 rounded-2xl rounded-br-md max-w-md">
          <p className="text-sm">{message.content}</p>
        </div>
      </div>
    );
  }

  if (message.role === "system") {
    return (
      <div className="flex justify-center">
        <div className="px-3 py-1.5 rounded-full bg-white/5 text-xs text-zinc-500 flex items-center gap-2">
          <div className="w-3 h-3 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin" />
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center shrink-0">
        <BotIcon className="w-4 h-4 text-indigo-400" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="bg-white/[0.03] border border-white/5 rounded-2xl rounded-tl-md px-4 py-3">
          {message.agent && (
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-medium text-indigo-400">{message.agent}</span>
              {message.latency && (
                <span className="text-[10px] text-zinc-600 px-1.5 py-0.5 rounded bg-white/5">{message.latency.toFixed(0)}ms</span>
              )}
              {message.tokens && (
                <span className="text-[10px] text-zinc-600 px-1.5 py-0.5 rounded bg-white/5">{message.tokens} tokens</span>
              )}
            </div>
          )}
          <p className="text-sm text-zinc-200">{message.content}</p>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   KNOWLEDGE BASE VIEW
   ════════════════════════════════════════════════════════════════════════════ */

function KnowledgeView() {
  const categories = [
    { name: "Getting Started", icon: "🚀", articles: 12 },
    { name: "Account & Billing", icon: "💳", articles: 8 },
    { name: "API Reference", icon: "⚙️", articles: 24 },
    { name: "Integrations", icon: "🔗", articles: 15 },
    { name: "Security", icon: "🔒", articles: 6 },
    { name: "Troubleshooting", icon: "🔧", articles: 18 },
  ];

  return (
    <div className="p-6">
      {/* Search */}
      <div className="max-w-2xl mx-auto mb-8">
        <div className="relative">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Search knowledge base..."
            className="w-full pl-12 pr-4 py-4 rounded-2xl bg-white/5 border border-white/10 text-sm placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
          />
        </div>
      </div>

      {/* Categories Grid */}
      <div className="grid grid-cols-3 gap-4 max-w-4xl mx-auto">
        {categories.map((cat) => (
          <button
            key={cat.name}
            className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] hover:border-white/10 transition-all text-left group"
          >
            <div className="text-3xl mb-3">{cat.icon}</div>
            <h3 className="font-medium mb-1 group-hover:text-indigo-400 transition-colors">{cat.name}</h3>
            <p className="text-xs text-zinc-500">{cat.articles} articles</p>
          </button>
        ))}
      </div>

      {/* Popular Articles */}
      <div className="mt-8 max-w-4xl mx-auto">
        <h3 className="font-medium mb-4">Popular Articles</h3>
        <div className="space-y-2">
          {[
            "How to reset your password",
            "Understanding API rate limits",
            "Setting up SSO with SAML",
            "Webhook configuration guide",
            "Billing FAQ",
          ].map((article, i) => (
            <button
              key={i}
              className="w-full flex items-center gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-colors text-left"
            >
              <BookIcon className="text-zinc-500" />
              <span className="text-sm">{article}</span>
              <svg className="w-4 h-4 text-zinc-600 ml-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   SETTINGS VIEW
   ════════════════════════════════════════════════════════════════════════════ */

function SettingsView() {
  return (
    <div className="p-6 max-w-2xl">
      <div className="space-y-6">
        <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
          <h3 className="font-medium mb-4">Notifications</h3>
          <div className="space-y-4">
            <ToggleSetting label="Email notifications" description="Receive updates via email" defaultChecked />
            <ToggleSetting label="Push notifications" description="Browser push notifications" defaultChecked />
            <ToggleSetting label="Ticket updates" description="Notify when ticket status changes" defaultChecked />
          </div>
        </div>

        <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
          <h3 className="font-medium mb-4">AI Preferences</h3>
          <div className="space-y-4">
            <ToggleSetting label="Auto-routing" description="Let AI route tickets automatically" defaultChecked />
            <ToggleSetting label="Smart suggestions" description="Show AI-powered response suggestions" defaultChecked />
            <ToggleSetting label="Sentiment analysis" description="Analyze customer sentiment" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleSetting({ label, description, defaultChecked }: { label: string; description: string; defaultChecked?: boolean }) {
  const [checked, setChecked] = useState(defaultChecked || false);
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-zinc-500">{description}</p>
      </div>
      <button
        onClick={() => setChecked(!checked)}
        className={`w-11 h-6 rounded-full transition-colors ${checked ? "bg-indigo-500" : "bg-zinc-700"}`}
      >
        <div className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   HELPER COMPONENTS
   ════════════════════════════════════════════════════════════════════════════ */

function NavItem({ icon, label, active, onClick, badge }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void; badge?: string }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
        active ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white hover:bg-white/5"
      }`}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {badge && (
        <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 text-xs">{badge}</span>
      )}
    </button>
  );
}

function StatCard({ icon, label, value, change, color }: { icon: React.ReactNode; label: string; value: string | number; change: string; color: string }) {
  const colors: Record<string, string> = {
    blue: "from-blue-500/20 to-blue-600/5 border-blue-500/20",
    emerald: "from-emerald-500/20 to-emerald-600/5 border-emerald-500/20",
    purple: "from-purple-500/20 to-purple-600/5 border-purple-500/20",
    amber: "from-amber-500/20 to-amber-600/5 border-amber-500/20",
  };
  return (
    <div className={`bg-gradient-to-br ${colors[color]} border rounded-2xl p-5`}>
      <div className="flex items-center gap-3 mb-3">
        <div className="text-zinc-400">{icon}</div>
        <span className="text-xs text-zinc-400">{label}</span>
      </div>
      <div className="text-2xl font-semibold mb-1">{value}</div>
      <div className="text-xs text-zinc-500">{change}</div>
    </div>
  );
}

function QuickAction({ icon, title, description, color }: { icon: React.ReactNode; title: string; description: string; color: string }) {
  const colors: Record<string, string> = {
    indigo: "from-indigo-500 to-indigo-600 shadow-indigo-500/25",
    purple: "from-purple-500 to-purple-600 shadow-purple-500/25",
    cyan: "from-cyan-500 to-cyan-600 shadow-cyan-500/25",
  };
  return (
    <button className={`bg-gradient-to-r ${colors[color]} rounded-2xl p-5 text-left shadow-lg hover:scale-[1.02] transition-transform`}>
      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="font-semibold mb-1">{title}</h3>
      <p className="text-xs text-white/70">{description}</p>
    </button>
  );
}

function StatusBadge({ status }: { status: "open" | "in_progress" | "resolved" }) {
  const styles = {
    open: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    in_progress: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    resolved: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  };
  const labels = { open: "Open", in_progress: "In Progress", resolved: "Resolved" };
  return <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${styles[status]}`}>{labels[status]}</span>;
}

function PriorityBadge({ priority }: { priority: "low" | "medium" | "high" | "urgent" }) {
  const styles = {
    low: "text-zinc-400",
    medium: "text-blue-400",
    high: "text-amber-400",
    urgent: "text-red-400",
  };
  return <span className={`text-xs font-medium ${styles[priority]}`}>{priority.charAt(0).toUpperCase() + priority.slice(1)}</span>;
}

function formatTime(timestamp: number) {
  const diff = Date.now() - timestamp;
  if (diff < 60000) return "Just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

function getViewTitle(view: ViewType) {
  return { dashboard: "Dashboard", tickets: "Support Tickets", chat: "Live Chat", knowledge: "Knowledge Base", settings: "Settings" }[view];
}

function getViewSubtitle(view: ViewType, dept: string) {
  return {
    dashboard: `Overview for ${dept} department`,
    tickets: "Manage and track support requests",
    chat: "Talk to AI-powered support",
    knowledge: "Find answers and documentation",
    settings: "Configure your preferences",
  }[view];
}

/* ════════════════════════════════════════════════════════════════════════════
   ICONS
   ════════════════════════════════════════════════════════════════════════════ */

function DashboardIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></svg>; }
function TicketIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 5v2M15 11v2M15 17v2M5 5h14a2 2 0 012 2v3a2 2 0 000 4v3a2 2 0 01-2 2H5a2 2 0 01-2-2v-3a2 2 0 000-4V7a2 2 0 012-2z" /></svg>; }
function ChatIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>; }
function BookIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" /></svg>; }
function SettingsIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" /></svg>; }
function BellIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" /></svg>; }
function PlusIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>; }
function SearchIcon({ className }: { className?: string }) { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}><circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" /></svg>; }
function CheckIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6L9 17l-5-5" /></svg>; }
function ClockIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>; }
function StarIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>; }
function ActivityIcon() { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>; }
function BotIcon({ className }: { className?: string }) { return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}><rect x="3" y="11" width="18" height="10" rx="2" /><circle cx="12" cy="5" r="2" /><path d="M12 7v4M7 15h0M17 15h0" /></svg>; }
