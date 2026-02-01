"use client";

import { useStore } from "@/hooks/useStore";
import Dashboard from "@/components/Dashboard";
import KnowledgeGraph from "@/components/KnowledgeGraph";
import type { GraphNode } from "@/types";

export default function SystemOverview() {
  const { state, dispatch } = useStore();
  const { graphData, simResult, anomalies } = state;

  const totalRequests = simResult?.completed ?? 0;
  const totalTokens = graphData?.metrics?.tokensByAgent?.reduce(
    (a, d) => a + (d.totalTokens ?? 0), 0
  ) ?? 0;
  const totalErrors = simResult?.errors ?? 0;
  const avgLatency = simResult?.avg_latency_ms ?? 0;
  const agentCount = graphData?.nodes?.filter(n => n.type !== "user").length ?? 0;
  const costEstimate = (totalTokens * 0.00003).toFixed(4);

  const handleSelectNode = (node: GraphNode | null) => {
    dispatch({ type: "SET_SELECTED_NODE", payload: node });
  };

  if (!graphData) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-full border border-line flex items-center justify-center">
            <span className="text-xl">◉</span>
          </div>
          <div>
            <p className="text-sm text-text-tertiary">System Overview</p>
            <p className="text-xs text-text-ghost mt-1">
              Run a simulation to populate the observatory
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto">
      {/* ── 6 KPI Cards ── */}
      <div className="grid grid-cols-6 gap-3">
        <KPICard label="Requests" value={totalRequests.toString()} />
        <KPICard label="Tokens" value={totalTokens.toLocaleString()} />
        <KPICard label="Errors" value={totalErrors.toString()} variant={totalErrors > 0 ? "error" : "default"} />
        <KPICard label="Avg Latency" value={`${avgLatency.toFixed(0)}ms`} variant={avgLatency > 500 ? "warn" : "default"} />
        <KPICard label="Agents" value={agentCount.toString()} />
        <KPICard label="Est. Cost" value={`$${costEstimate}`} />
      </div>

      {/* ── Constellation Graph ── */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden" style={{ height: 400 }}>
        <KnowledgeGraph data={graphData} onSelectNode={handleSelectNode} />
      </div>

      {/* ── Mini charts (reuse Dashboard) ── */}
      <Dashboard data={graphData} />

      {/* ── Anomaly Feed ── */}
      {anomalies.length > 0 && (
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <h3 className="text-xs font-medium text-text-secondary mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-status-error animate-pulse" />
            Recent Anomalies
          </h3>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {anomalies.slice(0, 5).map((a) => (
              <div
                key={a.id}
                className={`flex items-center gap-3 px-3 py-2 rounded text-xs font-mono ${
                  a.severity === "critical"
                    ? "bg-red-500/10 text-red-400"
                    : "bg-yellow-500/10 text-yellow-400"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${
                  a.severity === "critical" ? "bg-red-400" : "bg-yellow-400"
                }`} />
                <span className="flex-1 truncate">{a.message}</span>
                <span className="text-text-ghost text-2xs">z={a.z_score}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function KPICard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: string;
  variant?: "default" | "error" | "warn";
}) {
  const valueClass =
    variant === "error" ? "text-status-error" :
    variant === "warn" ? "text-yellow-400" :
    "text-text-primary";

  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg px-4 py-3">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-1">{label}</div>
      <div className={`text-lg font-mono font-medium font-feature-tabular ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}
