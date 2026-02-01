"use client";

import { useEffect, useState, useRef } from "react";
import { useStore } from "@/hooks/useStore";
import { useWSEventStream } from "@/hooks/useWebSocket";
import type { TraceEvent, AnomalyEvent } from "@/types";

const CATEGORY_COLORS: Record<string, string> = {
  support: "#38bdf8",
  billing: "#f472b6",
  search: "#fbbf24",
  general: "#71717a",
};

export default function LiveLayer() {
  const { state } = useStore();
  const { wsConnected, liveTraces, anomalies } = state;
  const streamTraces = useWSEventStream<TraceEvent>("trace", 100);

  // Use store traces or stream traces (whichever is populated)
  const traces = liveTraces.length > 0 ? liveTraces : streamTraces;

  // Ticking counters
  const [counters, setCounters] = useState({ reqPerSec: 0, tokPerSec: 0, errPerSec: 0 });
  const counterRef = useRef({ reqs: 0, toks: 0, errs: 0, lastTime: Date.now() });

  useEffect(() => {
    if (traces.length === 0) return;
    const latest = traces[0];
    const ref = counterRef.current;
    ref.reqs++;
    ref.toks += latest?.tokens || 0;
    if (latest?.error) ref.errs++;
  }, [traces.length]);

  useEffect(() => {
    const interval = setInterval(() => {
      const ref = counterRef.current;
      const elapsed = (Date.now() - ref.lastTime) / 1000;
      if (elapsed > 0) {
        setCounters({
          reqPerSec: Math.round(ref.reqs / elapsed * 10) / 10,
          tokPerSec: Math.round(ref.toks / elapsed),
          errPerSec: Math.round(ref.errs / elapsed * 10) / 10,
        });
      }
      ref.reqs = 0;
      ref.toks = 0;
      ref.errs = 0;
      ref.lastTime = Date.now();
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const criticalAnomalies = anomalies.filter((a) => a.severity === "critical");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Anomaly ticker banner ── */}
      {criticalAnomalies.length > 0 && (
        <div className="h-8 bg-red-500/10 border-b border-red-500/20 flex items-center overflow-hidden">
          <div className="flex items-center gap-3 animate-ticker-scroll whitespace-nowrap">
            {criticalAnomalies.map((a) => (
              <span key={a.id} className="text-2xs font-mono text-red-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                {a.message}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ── Ticking counters ── */}
      <div className="flex items-center gap-4 px-6 py-3 border-b border-line-subtle bg-bg-raised">
        <TickCounter label="req/s" value={counters.reqPerSec.toFixed(1)} />
        <TickCounter label="tok/s" value={counters.tokPerSec.toString()} />
        <TickCounter label="err/s" value={counters.errPerSec.toFixed(1)} error={counters.errPerSec > 0} />
        <div className="ml-auto flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-400 animate-pulse" : "bg-zinc-600"}`} />
          <span className="text-2xs text-text-ghost font-mono">
            {wsConnected ? "LIVE" : "DISCONNECTED"}
          </span>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* ── Live trace feed ── */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-4 py-2 border-b border-line-subtle bg-bg-raised sticky top-0 z-10">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-secondary">Live Trace Feed</span>
              <span className="text-2xs text-text-ghost font-mono">{traces.length} events</span>
            </div>
          </div>
          <div className="divide-y divide-line-subtle">
            {traces.length === 0 ? (
              <div className="flex items-center justify-center py-20">
                <div className="text-center space-y-2">
                  <div className="text-2xl">●</div>
                  <p className="text-xs text-text-ghost">
                    {wsConnected
                      ? "Waiting for traces... Run a streaming simulation"
                      : "WebSocket disconnected"}
                  </p>
                </div>
              </div>
            ) : (
              traces.map((trace, i) => (
                <TraceRow key={`${trace.request_id || i}-${trace.timestamp || i}`} trace={trace} index={i} />
              ))
            )}
          </div>
        </div>

        {/* ── Live constellation panel ── */}
        <div className="w-80 border-l border-line-subtle flex flex-col overflow-hidden">
          <div className="px-4 py-2 border-b border-line-subtle bg-bg-raised">
            <span className="text-xs font-medium text-text-secondary">Live Constellation</span>
          </div>
          <div className="flex-1 relative bg-bg overflow-hidden">
            <LiveConstellation traces={traces} />
          </div>

          {/* Recent anomalies */}
          <div className="border-t border-line-subtle">
            <div className="px-4 py-2 bg-bg-raised">
              <span className="text-2xs font-medium text-text-ghost">Recent Anomalies</span>
            </div>
            <div className="max-h-40 overflow-y-auto">
              {anomalies.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  className={`px-4 py-2 text-2xs font-mono border-b border-line-subtle ${
                    a.severity === "critical" ? "animate-anomaly-pulse" : ""
                  }`}
                >
                  <span className={a.severity === "critical" ? "text-red-400" : "text-yellow-400"}>
                    {a.message}
                  </span>
                </div>
              ))}
              {anomalies.length === 0 && (
                <div className="px-4 py-3 text-2xs text-text-ghost">No anomalies</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TraceRow({ trace, index }: { trace: TraceEvent; index: number }) {
  const action = trace.action || "";
  const category =
    action.toLowerCase().includes("billing") ? "billing" :
    action.toLowerCase().includes("search") ? "search" :
    action.toLowerCase().includes("support") ? "support" : "general";

  const color = trace.error ? "#f87171" : CATEGORY_COLORS[category] || "#71717a";

  return (
    <div
      className="flex items-center gap-3 px-4 py-2 text-xs font-mono hover:bg-bg-hover transition-colors live-item"
      style={{ animationDelay: `${Math.min(index * 30, 300)}ms` }}
    >
      <div className="w-2 h-2 rounded-full shrink-0 animate-node-appear" style={{ backgroundColor: color }} />
      <span className="text-text-ghost w-14 truncate">{trace.request_id || `#${trace.index}`}</span>
      <span className="text-text-primary w-20 truncate">{(trace.agent || "").replace("Agent", "")}</span>
      <span className="text-text-tertiary flex-1 truncate">{trace.action}</span>
      <span className="text-text-secondary w-16 text-right">{(trace.latency_ms || 0).toFixed(0)}ms</span>
      <span className="text-text-ghost w-12 text-right">{trace.tokens || 0}tok</span>
      {trace.error ? (
        <span className="text-red-400 text-2xs w-8 text-right">ERR</span>
      ) : (
        <span className="text-emerald-400 text-2xs w-8 text-right">OK</span>
      )}
    </div>
  );
}

function TickCounter({ label, value, error }: { label: string; value: string; error?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-2xs text-text-ghost uppercase tracking-wide">{label}</span>
      <span className={`text-sm font-mono font-medium font-feature-tabular ${
        error ? "text-status-error" : "text-text-primary"
      }`}>
        {value}
      </span>
    </div>
  );
}

function LiveConstellation({ traces }: { traces: TraceEvent[] }) {
  // Simple CSS-based live constellation visualization
  const containerRef = useRef<HTMLDivElement>(null);

  // Map traces to visual dots
  const recentTraces = traces.slice(0, 30);

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {recentTraces.map((trace, i) => {
        const action = trace.action || "";
        const category =
          action.toLowerCase().includes("billing") ? "billing" :
          action.toLowerCase().includes("search") ? "search" :
          action.toLowerCase().includes("support") ? "support" : "general";

        const color = trace.error ? "#f87171" : CATEGORY_COLORS[category] || "#71717a";

        // Position in a spiral
        const angle = (i / 30) * Math.PI * 4;
        const radius = 30 + i * 3.5;
        const cx = 50 + (radius / 2) * Math.cos(angle);
        const cy = 50 + (radius / 2) * Math.sin(angle);
        const size = 4 + ((trace.tokens || 100) / 500) * 6;

        return (
          <div
            key={`${trace.request_id || i}-${i}`}
            className="absolute rounded-full animate-node-appear"
            style={{
              left: `${cx}%`,
              top: `${cy}%`,
              width: size,
              height: size,
              backgroundColor: color,
              opacity: 1 - i * 0.025,
              transform: "translate(-50%, -50%)",
              animationDelay: `${i * 50}ms`,
            }}
            title={`${trace.agent} · ${(trace.latency_ms || 0).toFixed(0)}ms · ${trace.tokens || 0}tok`}
          />
        );
      })}
      {recentTraces.length === 0 && (
        <div className="flex items-center justify-center h-full">
          <span className="text-2xs text-text-ghost">Awaiting traces...</span>
        </div>
      )}
    </div>
  );
}
