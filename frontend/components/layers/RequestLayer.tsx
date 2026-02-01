"use client";

import { useState, useMemo } from "react";
import { useStore } from "@/hooks/useStore";
import type { RequestNode, TimelineEntry } from "@/types";

type SortKey = "label" | "latencyMs" | "tokens" | "category";

export default function RequestLayer() {
  const { state } = useStore();
  const { graphData } = state;
  const [selectedRequest, setSelectedRequest] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("label");
  const [sortAsc, setSortAsc] = useState(true);

  const requests = useMemo(() => {
    const rn = graphData?.requestNodes || [];
    const sorted = [...rn].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === "number" && typeof vb === "number") {
        return sortAsc ? va - vb : vb - va;
      }
      return sortAsc
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return sorted;
  }, [graphData, sortKey, sortAsc]);

  const activeReq = requests.find((r) => r.id === selectedRequest) || requests[0];
  const timeline = graphData?.metrics?.timeline || [];

  if (!graphData || requests.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xs text-text-ghost">Run a simulation to trace requests</p>
      </div>
    );
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(true); }
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* ── Left: Request list ── */}
      <div className="w-72 border-r border-line-subtle flex flex-col overflow-hidden">
        <div className="px-3 py-2 border-b border-line-subtle bg-bg-raised">
          <div className="flex items-center gap-2 text-2xs text-text-ghost">
            <button onClick={() => handleSort("label")} className={`hover:text-text-secondary ${sortKey === "label" ? "text-text-primary" : ""}`}>
              # {sortKey === "label" ? (sortAsc ? "↑" : "↓") : ""}
            </button>
            <button onClick={() => handleSort("category")} className={`hover:text-text-secondary ${sortKey === "category" ? "text-text-primary" : ""}`}>
              Category {sortKey === "category" ? (sortAsc ? "↑" : "↓") : ""}
            </button>
            <button onClick={() => handleSort("latencyMs")} className={`ml-auto hover:text-text-secondary ${sortKey === "latencyMs" ? "text-text-primary" : ""}`}>
              Latency {sortKey === "latencyMs" ? (sortAsc ? "↑" : "↓") : ""}
            </button>
            <button onClick={() => handleSort("tokens")} className={`hover:text-text-secondary ${sortKey === "tokens" ? "text-text-primary" : ""}`}>
              Tokens {sortKey === "tokens" ? (sortAsc ? "↑" : "↓") : ""}
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {requests.map((r) => (
            <RequestRow
              key={r.id}
              request={r}
              active={activeReq?.id === r.id}
              onClick={() => setSelectedRequest(r.id)}
            />
          ))}
        </div>
      </div>

      {/* ── Right: Detail panel ── */}
      <div className="flex-1 overflow-auto p-6 space-y-5">
        {activeReq && (
          <>
            {/* Header */}
            <div className="flex items-center gap-3">
              <div className={`w-3 h-3 rounded-full ${
                activeReq.error ? "bg-red-400" :
                activeReq.category === "support" ? "bg-sky-400" :
                activeReq.category === "billing" ? "bg-pink-400" :
                activeReq.category === "search" ? "bg-amber-400" : "bg-zinc-500"
              }`} />
              <span className="text-sm font-medium text-text-primary">
                Request {activeReq.label}
              </span>
              <span className="text-xs text-text-ghost font-mono">{activeReq.category}</span>
              {activeReq.error && (
                <span className="text-xs text-status-error font-mono px-2 py-0.5 bg-red-500/10 rounded">
                  ERROR
                </span>
              )}
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-4 gap-3">
              <MiniStat label="Agent" value={activeReq.primaryAgent.replace("Agent", "")} />
              <MiniStat label="Latency" value={`${activeReq.latencyMs.toFixed(0)}ms`} />
              <MiniStat label="Tokens" value={activeReq.tokens.toString()} />
              <MiniStat label="Chain" value={activeReq.agentsInvolved.length.toString()} />
            </div>

            {/* ── Waterfall chart ── */}
            <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
              <h3 className="text-xs font-medium text-text-secondary mb-4">Call Waterfall</h3>
              <WaterfallChart agents={activeReq.agentsInvolved} timeline={timeline} />
            </div>

            {/* ── Call chain tree ── */}
            <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
              <h3 className="text-xs font-medium text-text-secondary mb-3">Call Chain</h3>
              <div className="space-y-1">
                {activeReq.agentsInvolved.map((agent, i) => (
                  <div key={agent} className="flex items-center gap-2 text-xs font-mono">
                    <span className="text-text-ghost" style={{ paddingLeft: i * 16 }}>
                      {i === 0 ? "►" : "└─"}
                    </span>
                    <span className="text-text-primary">{agent}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Raw data ── */}
            <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
              <h3 className="text-xs font-medium text-text-secondary mb-3">Raw Data</h3>
              <pre className="text-2xs font-mono text-text-tertiary bg-bg rounded p-3 overflow-x-auto max-h-48 overflow-y-auto">
                {JSON.stringify(activeReq, null, 2)}
              </pre>
            </div>

            {/* Error detail */}
            {activeReq.error && (
              <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4">
                <h3 className="text-xs font-medium text-red-400 mb-2">Error</h3>
                <p className="text-xs font-mono text-red-300">{activeReq.error}</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function RequestRow({ request, active, onClick }: { request: RequestNode; active: boolean; onClick: () => void }) {
  const catColor =
    request.category === "support" ? "#38bdf8" :
    request.category === "billing" ? "#f472b6" :
    request.category === "search" ? "#fbbf24" : "#71717a";

  return (
    <button
      onClick={onClick}
      className={`
        w-full flex items-center gap-2 px-3 py-2 text-xs font-mono border-b border-line-subtle transition-colors text-left
        ${active ? "bg-bg-surface" : "hover:bg-bg-hover"}
      `}
    >
      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: request.error ? "#f87171" : catColor }} />
      <span className="text-text-tertiary w-6">{request.label}</span>
      <span className="text-text-ghost text-2xs truncate flex-1">{request.category}</span>
      <span className="text-text-secondary">{request.latencyMs.toFixed(0)}ms</span>
      <span className="text-text-ghost w-10 text-right">{request.tokens}</span>
    </button>
  );
}

function WaterfallChart({ agents, timeline }: { agents: string[]; timeline: TimelineEntry[] }) {
  if (agents.length === 0) return null;

  const maxLatency = Math.max(...timeline.map((t) => t.latency_ms), 1);

  return (
    <div className="space-y-1.5">
      {agents.map((agent) => {
        const entries = timeline.filter((t) => t.target === agent);
        const totalLat = entries.reduce((a, e) => a + e.latency_ms, 0);
        const pct = (totalLat / maxLatency) * 100;
        const hasError = entries.some((e) => e.error);

        return (
          <div key={agent} className="flex items-center gap-3">
            <span className="text-2xs font-mono text-text-ghost w-20 truncate text-right">
              {agent.replace("Agent", "")}
            </span>
            <div className="flex-1 h-5 bg-bg-surface rounded overflow-hidden relative">
              <div
                className="h-full rounded transition-all"
                style={{
                  width: `${Math.max(pct, 2)}%`,
                  backgroundColor: hasError ? "#f87171" : "#0ea5e9",
                  opacity: 0.7,
                }}
              />
              <span className="absolute right-2 top-0.5 text-2xs font-mono text-text-ghost">
                {totalLat.toFixed(0)}ms
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-md px-3 py-2">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-0.5">{label}</div>
      <div className="text-sm font-mono font-medium text-text-primary">{value}</div>
    </div>
  );
}
