"use client";

import type { GraphNode } from "@/types";

interface Props {
  node: GraphNode;
}

const TYPE_LABELS: Record<string, string> = {
  user: "Entry Point",
  agent: "Agent",
  tool: "Tool / Service",
};

export default function NodeDetails({ node }: Props) {
  const errorRate =
    node.callCount > 0
      ? ((node.errorCount / node.callCount) * 100).toFixed(1)
      : "0.0";

  const isHighLatency = node.avgLatencyMs > 500;
  const hasErrors = node.errorCount > 0;

  return (
    <div className="px-4 py-3 border-t border-line-subtle animate-fade-up">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <div
          className="w-2 h-2 rounded-full"
          style={{
            backgroundColor:
              node.type === "user"
                ? "#4ade80"
                : node.type === "tool"
                ? "#fbbf24"
                : "#0ea5e9",
          }}
        />
        <span className="text-xs font-medium text-text-primary">
          {node.label}
        </span>
        <span className="ml-auto text-2xs text-text-ghost font-mono">
          {TYPE_LABELS[node.type] ?? node.type}
        </span>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-2">
        <MetricCell label="Calls" value={node.callCount.toString()} />
        <MetricCell
          label="Avg Latency"
          value={`${node.avgLatencyMs}ms`}
          warn={isHighLatency}
        />
        <MetricCell
          label="Tokens"
          value={node.totalTokens.toLocaleString()}
        />
        <MetricCell
          label="Error Rate"
          value={`${errorRate}%`}
          error={hasErrors}
        />
      </div>
    </div>
  );
}

function MetricCell({
  label,
  value,
  warn,
  error,
}: {
  label: string;
  value: string;
  warn?: boolean;
  error?: boolean;
}) {
  let valueColor = "text-text-primary";
  let bg = "bg-bg";
  if (error) {
    valueColor = "text-status-error";
    bg = "bg-status-error-muted";
  } else if (warn) {
    valueColor = "text-status-warn";
    bg = "bg-status-warn-muted";
  }

  return (
    <div className={`${bg} rounded-md px-2.5 py-2`}>
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-0.5">
        {label}
      </div>
      <div className={`text-xs font-mono font-medium font-feature-tabular ${valueColor}`}>
        {value}
      </div>
    </div>
  );
}
