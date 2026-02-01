"use client";

import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from "recharts";
import { useStore } from "@/hooks/useStore";

const AXIS_STYLE = { fontSize: 10, fill: "#3f3f46", fontFamily: "Geist Mono, monospace" };
const tooltipStyle = {
  contentStyle: {
    backgroundColor: "#16161a",
    border: "1px solid #27272a",
    borderRadius: 6,
    fontSize: 11,
    fontFamily: "Geist Mono, monospace",
    color: "#a1a1aa",
    padding: "8px 12px",
    boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
  },
};

export default function AgentLayer() {
  const { state } = useStore();
  const { graphData, benchmarks } = state;
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  const agents = useMemo(() => {
    if (!graphData) return [];
    return graphData.nodes.filter((n) => n.type !== "user");
  }, [graphData]);

  const activeAgent = selectedAgent || agents[0]?.id || null;
  const agentNode = agents.find((a) => a.id === activeAgent);
  const benchmark = benchmarks.find((b) => b.agent === activeAgent);

  if (!graphData || agents.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xs text-text-ghost">Run a simulation to view agent data</p>
      </div>
    );
  }

  const { latencyByAgent, tokensByAgent, errorsByAgent } = graphData.metrics;
  const maxLatency = Math.max(...latencyByAgent.map((d) => d.avgLatencyMs ?? 0), 1);

  // Token heatmap data for selected agent
  const requestNodes = graphData.requestNodes || [];
  const agentRequests = requestNodes.filter(
    (r) => r.agentsInvolved.includes(activeAgent || "")
  );

  return (
    <div className="p-6 space-y-5 overflow-auto">
      {/* ── Agent selector pills ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {agents.map((agent) => {
          const bm = benchmarks.find((b) => b.agent === agent.id);
          return (
            <button
              key={agent.id}
              onClick={() => setSelectedAgent(agent.id)}
              className={`
                shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono transition-all
                ${activeAgent === agent.id
                  ? "bg-accent/20 text-accent border border-accent/30"
                  : "bg-bg-raised text-text-tertiary border border-line-subtle hover:text-text-secondary"
                }
              `}
            >
              <span className="font-medium">{agent.label.replace("Agent", "")}</span>
              {bm && (
                <span className={`text-2xs ${
                  bm.trend === "improving" ? "text-emerald-400" :
                  bm.trend === "degrading" ? "text-red-400" : "text-text-ghost"
                }`}>
                  {bm.trend === "improving" ? "↑" : bm.trend === "degrading" ? "↓" : "−"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Agent detail header ── */}
      {agentNode && (
        <div className="grid grid-cols-5 gap-3">
          <StatCard label="Calls" value={agentNode.callCount.toString()} />
          <StatCard label="Avg Latency" value={`${agentNode.avgLatencyMs}ms`} warn={agentNode.avgLatencyMs > 500} />
          <StatCard label="Tokens" value={agentNode.totalTokens.toLocaleString()} />
          <StatCard label="Errors" value={agentNode.errorCount.toString()} error={agentNode.errorCount > 0} />
          <StatCard
            label="Efficiency"
            value={benchmark ? benchmark.efficiency_score.toFixed(2) : "N/A"}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {/* ── Latency distribution ── */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-xs font-medium text-text-secondary">Latency by Agent</h3>
            <span className="text-2xs text-text-ghost font-mono">ms</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={latencyByAgent} barCategoryGap="25%">
              <XAxis dataKey="agent" tick={AXIS_STYLE} axisLine={false} tickLine={false}
                tickFormatter={(v: string) => v.replace("Agent", "")} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={40} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="avgLatencyMs" radius={[3, 3, 0, 0]}>
                {latencyByAgent.map((entry) => {
                  const ratio = (entry.avgLatencyMs ?? 0) / maxLatency;
                  const isActive = entry.agent === activeAgent;
                  const fill = ratio > 0.7 ? "#f87171" : ratio > 0.4 ? "#fbbf24" : "#0ea5e9";
                  return <Cell key={entry.agent} fill={fill} fillOpacity={isActive ? 1 : 0.4} />;
                })}
                <LabelList dataKey="avgLatencyMs" position="top" fill="#a1a1aa" fontSize={9} formatter={(v: number) => `${v.toFixed(0)}ms`} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* ── Token heatmap ── */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-xs font-medium text-text-secondary">Token Heatmap</h3>
            <span className="text-2xs text-text-ghost font-mono">{activeAgent?.replace("Agent", "") || ""}</span>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {agentRequests.slice(0, 40).map((r, i) => {
              const maxTok = Math.max(...agentRequests.map((x) => x.tokens), 1);
              const intensity = r.tokens / maxTok;
              const bg = r.error
                ? `rgba(248, 113, 113, ${0.3 + intensity * 0.7})`
                : `rgba(14, 165, 233, ${0.1 + intensity * 0.6})`;
              return (
                <div
                  key={i}
                  className="aspect-square rounded-sm relative group cursor-default"
                  style={{ backgroundColor: bg }}
                  title={`#${r.label} — ${r.tokens} tokens, ${r.latencyMs.toFixed(0)}ms`}
                >
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 hidden group-hover:block bg-bg-raised border border-line rounded px-2 py-1 text-2xs text-text-secondary whitespace-nowrap z-10 font-mono">
                    {r.tokens}tok · {r.latencyMs.toFixed(0)}ms
                  </div>
                </div>
              );
            })}
            {agentRequests.length === 0 && (
              <div className="col-span-8 text-center text-2xs text-text-ghost py-8">
                No requests for this agent
              </div>
            )}
          </div>
        </div>

        {/* ── Error waterfall ── */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-xs font-medium text-text-secondary">Error Distribution</h3>
            <span className="text-2xs text-text-ghost font-mono">count</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={errorsByAgent} barCategoryGap="25%">
              <XAxis dataKey="agent" tick={AXIS_STYLE} axisLine={false} tickLine={false}
                tickFormatter={(v: string) => v.replace("Agent", "")} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="errors" radius={[3, 3, 0, 0]}>
                {errorsByAgent.map((entry) => (
                  <Cell
                    key={entry.agent}
                    fill={entry.agent === activeAgent ? "#f87171" : "#3f3f46"}
                    fillOpacity={entry.agent === activeAgent ? 0.9 : 0.4}
                  />
                ))}
                <LabelList dataKey="errors" position="top" fill="#a1a1aa" fontSize={9} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* ── Benchmark comparison ── */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <div className="flex items-baseline justify-between mb-4">
            <h3 className="text-xs font-medium text-text-secondary">Agent Rankings</h3>
            <span className="text-2xs text-text-ghost font-mono">efficiency</span>
          </div>
          {benchmarks.length === 0 ? (
            <p className="text-2xs text-text-ghost py-8 text-center">No benchmark data yet</p>
          ) : (
            <div className="space-y-2">
              {benchmarks.map((b) => {
                const maxScore = Math.max(...benchmarks.map((x) => x.efficiency_score), 1);
                const pct = (b.efficiency_score / maxScore) * 100;
                return (
                  <div
                    key={b.agent}
                    className={`flex items-center gap-3 px-3 py-2 rounded text-xs font-mono ${
                      b.agent === activeAgent ? "bg-bg-surface border border-line" : ""
                    }`}
                  >
                    <span className="w-4 text-text-ghost text-right">#{b.rank}</span>
                    <span className="w-24 truncate text-text-primary">{b.agent.replace("Agent", "")}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: b.trend === "degrading" ? "#f87171" : b.trend === "improving" ? "#34d399" : "#0ea5e9",
                        }}
                      />
                    </div>
                    <span className="text-text-ghost w-10 text-right">{b.efficiency_score.toFixed(2)}</span>
                    <span className={`text-2xs ${
                      b.trend === "improving" ? "text-emerald-400" :
                      b.trend === "degrading" ? "text-red-400" : "text-text-ghost"
                    }`}>
                      {b.trend === "improving" ? "↑" : b.trend === "degrading" ? "↓" : "−"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, warn, error }: { label: string; value: string; warn?: boolean; error?: boolean }) {
  let cls = "text-text-primary";
  if (error && value !== "0") cls = "text-status-error";
  else if (warn) cls = "text-yellow-400";
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-md px-3 py-2.5">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-0.5">{label}</div>
      <div className={`text-sm font-mono font-medium ${cls}`}>{value}</div>
    </div>
  );
}
