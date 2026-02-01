"use client";

import { useReducer, useCallback, useEffect } from "react";
import {
  observatoryReducer,
  initialState,
  StoreContext,
} from "@/hooks/useStore";
import { useWSConnection } from "@/hooks/useWebSocket";
import { getWS } from "@/lib/websocket";
import {
  fetchGraph,
  fetchRecommendations,
  simulateWorkload,
  simulateStreaming,
  fetchAnomalies,
  fetchBudgets,
  fetchBenchmarks,
} from "@/lib/api";

import SystemOverview from "@/components/layers/SystemOverview";
import AgentLayer from "@/components/layers/AgentLayer";
import RequestLayer from "@/components/layers/RequestLayer";
import DepartmentLayer from "@/components/layers/DepartmentLayer";
import CostLayer from "@/components/layers/CostLayer";
import UsageLayer from "@/components/layers/UsageLayer";
import LiveLayer from "@/components/layers/LiveLayer";
import MCPTester from "@/components/MCPTester";
import SimulatePanel from "@/components/SimulatePanel";
import Recommendations from "@/components/Recommendations";

import type { ActiveLayer, AnomalyEvent, TraceEvent } from "@/types";

const LAYERS: { key: ActiveLayer; label: string; icon: string }[] = [
  { key: "overview", label: "Overview", icon: "◉" },
  { key: "agents", label: "Agents", icon: "⬡" },
  { key: "requests", label: "Requests", icon: "↯" },
  { key: "departments", label: "Depts", icon: "◫" },
  { key: "costs", label: "Costs", icon: "$" },
  { key: "usage", label: "Usage", icon: "👥" },
  { key: "live", label: "Live", icon: "●" },
  { key: "mcp", label: "MCP", icon: "⚡" },
];

export default function Home() {
  const [state, dispatch] = useReducer(observatoryReducer, initialState);
  const { connected } = useWSConnection();

  // Sync WS connection state
  useEffect(() => {
    dispatch({ type: "SET_WS_CONNECTED", payload: connected });
  }, [connected]);

  // Subscribe to WS events
  useEffect(() => {
    const ws = getWS();
    ws.connect();

    let traceCount = 0;
    let refreshTimeout: NodeJS.Timeout | null = null;

    const refreshData = () => {
      fetchGraph().then((g) => dispatch({ type: "SET_GRAPH", payload: g })).catch(() => {});
      fetchAnomalies().then((a) => dispatch({ type: "SET_ANOMALIES", payload: a.anomalies })).catch(() => {});
      fetchBenchmarks().then((b) => dispatch({ type: "SET_BENCHMARKS", payload: b.rankings })).catch(() => {});
      fetchBudgets().then((b) => dispatch({ type: "SET_BUDGETS", payload: b.budgets })).catch(() => {});
    };

    const unsubTrace = ws.on("trace", (d) => {
      dispatch({ type: "ADD_TRACE", payload: d as unknown as TraceEvent });
      traceCount++;

      // Refresh data every 5 traces or debounce refresh
      if (traceCount >= 5) {
        traceCount = 0;
        refreshData();
      } else if (!refreshTimeout) {
        // Debounce: refresh 2 seconds after last trace if we haven't hit 5
        refreshTimeout = setTimeout(() => {
          refreshData();
          refreshTimeout = null;
          traceCount = 0;
        }, 2000);
      }
    });
    const unsubAnomaly = ws.on("anomaly", (d) => {
      dispatch({ type: "ADD_ANOMALY", payload: d as unknown as AnomalyEvent });
    });
    const unsubSim = ws.on("simulation_complete", () => {
      // Refresh data when simulation completes
      refreshData();
    });

    return () => {
      unsubTrace();
      unsubAnomaly();
      unsubSim();
      if (refreshTimeout) clearTimeout(refreshTimeout);
    };
  }, []);

  const handleSimulate = useCallback(async (count: number) => {
    dispatch({ type: "SET_LOADING", payload: true });
    dispatch({ type: "SET_RECOMMENDATIONS", payload: [] });
    dispatch({ type: "SET_SELECTED_NODE", payload: null });
    dispatch({ type: "CLEAR_TRACES" });
    try {
      // Use streaming if on live layer, otherwise batch
      if (state.activeLayer === "live") {
        const sim = await simulateStreaming(count);
        dispatch({ type: "SET_SIM_RESULT", payload: sim });
      } else {
        const sim = await simulateWorkload(count);
        dispatch({ type: "SET_SIM_RESULT", payload: sim });
      }
      const graph = await fetchGraph();
      dispatch({ type: "SET_GRAPH", payload: graph });

      // Fetch analysis data
      const [anomalies, benchmarks, budgets] = await Promise.all([
        fetchAnomalies().catch(() => ({ anomalies: [], count: 0 })),
        fetchBenchmarks().catch(() => ({ rankings: [], insights: [] })),
        fetchBudgets().catch(() => ({ budgets: [] })),
      ]);
      dispatch({ type: "SET_ANOMALIES", payload: anomalies.anomalies });
      dispatch({ type: "SET_BENCHMARKS", payload: benchmarks.rankings });
      dispatch({ type: "SET_BUDGETS", payload: budgets.budgets });
    } catch (e) {
      console.error("Simulation failed:", e);
    } finally {
      dispatch({ type: "SET_LOADING", payload: false });
    }
  }, [state.activeLayer]);

  const handleAnalyze = useCallback(async () => {
    dispatch({ type: "SET_REC_LOADING", payload: true });
    try {
      const res = await fetchRecommendations();
      dispatch({ type: "SET_RECOMMENDATIONS", payload: res.recommendations });
    } catch (e) {
      console.error("Recommendation failed:", e);
    } finally {
      dispatch({ type: "SET_REC_LOADING", payload: false });
    }
  }, []);

  return (
    <StoreContext.Provider value={{ state, dispatch }}>
      <div className="flex flex-col h-screen overflow-hidden">
        {/* ── Header ── */}
        <header className="relative z-10 flex items-center justify-between h-12 px-4 border-b border-line-subtle bg-bg-raised/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="text-accent">
                <path d="M12 2L2 7l10 5 10-5-10-5z" fill="currentColor" opacity="0.3" />
                <path d="M2 17l10 5 10-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M2 12l10 5 10-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="text-[13px] font-medium tracking-[-0.01em]">
                Agent Observatory
              </span>
            </div>
            <span className="text-2xs text-text-ghost font-mono">v2.0</span>
          </div>

          {/* Stats bar */}
          <div className="flex items-center gap-1">
            {state.simResult && (
              <>
                <MetricChip label="Processed" value={state.simResult.completed.toString()} />
                <MetricChip
                  label="Errors"
                  value={state.simResult.errors.toString()}
                  variant={state.simResult.errors > 0 ? "error" : "default"}
                />
                <MetricChip
                  label="Avg Latency"
                  value={`${state.simResult.avg_latency_ms.toFixed(0)}ms`}
                />
              </>
            )}
            {state.anomalies.length > 0 && (
              <MetricChip
                label="Anomalies"
                value={state.anomalies.length.toString()}
                variant="error"
              />
            )}
            <div className={`w-1.5 h-1.5 rounded-full ml-2 ${
              state.wsConnected ? "bg-emerald-400" : "bg-zinc-600"
            }`} title={state.wsConnected ? "WS Connected" : "WS Disconnected"} />
          </div>
        </header>

        <div className="flex flex-1 overflow-hidden">
          {/* ── Navigation Rail (left) ── */}
          <nav className="w-16 flex flex-col items-center py-3 gap-1 border-r border-line-subtle bg-bg-raised">
            {LAYERS.map((layer) => (
              <NavButton
                key={layer.key}
                icon={layer.icon}
                label={layer.label}
                active={state.activeLayer === layer.key}
                live={layer.key === "live" && state.liveTraces.length > 0}
                onClick={() => dispatch({ type: "SET_ACTIVE_LAYER", payload: layer.key })}
              />
            ))}

            <div className="mt-auto">
              <SimCompact
                onSimulate={handleSimulate}
                onAnalyze={handleAnalyze}
                loading={state.loading}
                recLoading={state.recLoading}
                hasData={state.graphData !== null}
              />
            </div>
          </nav>

          {/* ── Main Content ── */}
          <main className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between h-10 px-4 border-b border-line-subtle bg-bg">
              <span className="text-xs font-medium text-text-secondary">
                {LAYERS.find((l) => l.key === state.activeLayer)?.label}
              </span>
              <span className="text-2xs text-text-ghost font-mono">
                Layer {LAYERS.findIndex((l) => l.key === state.activeLayer) + 1} of {LAYERS.length}
              </span>
            </div>

            <div className="flex-1 overflow-auto bg-bg">
              {state.activeLayer === "overview" && <SystemOverview />}
              {state.activeLayer === "agents" && <AgentLayer />}
              {state.activeLayer === "requests" && <RequestLayer />}
              {state.activeLayer === "departments" && <DepartmentLayer />}
              {state.activeLayer === "costs" && <CostLayer />}
              {state.activeLayer === "usage" && <UsageLayer />}
              {state.activeLayer === "live" && <LiveLayer />}
              {state.activeLayer === "mcp" && <MCPTester />}
            </div>
          </main>

          {/* ── Right panel (recommendations) ── */}
          {state.recommendations.length > 0 && (
            <aside className="w-80 border-l border-line-subtle bg-bg-raised overflow-y-auto">
              <Recommendations
                items={state.recommendations}
                onClose={() => dispatch({ type: "SET_RECOMMENDATIONS", payload: [] })}
              />
            </aside>
          )}
        </div>
      </div>
    </StoreContext.Provider>
  );
}

/* ── Subcomponents ── */

function MetricChip({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: string;
  variant?: "default" | "error";
}) {
  const colors =
    variant === "error"
      ? "bg-status-error-muted text-status-error"
      : "bg-bg-surface text-text-secondary";

  return (
    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-feature-tabular ${colors}`}>
      <span className="text-text-ghost text-2xs uppercase tracking-wide">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function NavButton({
  icon,
  label,
  active,
  live,
  onClick,
}: {
  icon: string;
  label: string;
  active: boolean;
  live?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`
        relative flex flex-col items-center justify-center w-12 h-12 rounded-lg text-xs transition-all
        ${active
          ? "bg-bg-surface text-text-primary border border-line"
          : "text-text-ghost hover:text-text-tertiary hover:bg-bg-hover"
        }
      `}
      title={label}
    >
      <span className="text-base leading-none">{icon}</span>
      <span className="text-[9px] mt-0.5 font-medium">{label}</span>
      {live && (
        <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
      )}
    </button>
  );
}

function SimCompact({
  onSimulate,
  onAnalyze,
  loading,
  recLoading,
  hasData,
}: {
  onSimulate: (n: number) => void;
  onAnalyze: () => void;
  loading: boolean;
  recLoading: boolean;
  hasData: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 mb-2">
      <button
        onClick={() => onSimulate(12)}
        disabled={loading}
        className="w-10 h-10 rounded-lg bg-accent/20 text-accent hover:bg-accent/30 flex items-center justify-center transition-colors disabled:opacity-50"
        title="Simulate (12 requests)"
      >
        {loading ? (
          <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
        )}
      </button>
      {hasData && (
        <button
          onClick={onAnalyze}
          disabled={recLoading}
          className="w-10 h-10 rounded-lg bg-bg-surface text-text-tertiary hover:text-text-secondary border border-line-subtle flex items-center justify-center transition-colors disabled:opacity-50"
          title="Analyze"
        >
          {recLoading ? (
            <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
