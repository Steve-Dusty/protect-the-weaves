"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Cell,
  LabelList,
} from "recharts";
import type { GraphData } from "@/types";

interface Props {
  data: GraphData | null;
}

/* ── Monochrome palette ── */
const BAR_DEFAULT = "#27272a";
const BAR_ACCENT = "#0ea5e9";
const BAR_WARN = "#fbbf24";
const BAR_ERROR = "#f87171";

const AXIS_STYLE = { fontSize: 10, fill: "#3f3f46", fontFamily: "Geist Mono, monospace" };
const GRID_COLOR = "#1e1e22";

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
  itemStyle: { color: "#fafafa" },
  cursor: { stroke: "#27272a", strokeWidth: 1 },
};

export default function Dashboard({ data }: Props) {
  if (!data || data.nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xs text-text-ghost">
          Run a simulation to view metrics
        </p>
      </div>
    );
  }

  const { latencyByAgent, tokensByAgent, errorsByAgent, timeline } =
    data.metrics;

  const maxLatency = Math.max(
    ...latencyByAgent.map((d) => d.avgLatencyMs ?? 0),
    1
  );

  const totalTokens = tokensByAgent.reduce(
    (acc, d) => acc + (d.totalTokens ?? 0),
    0
  );
  const totalErrors = errorsByAgent.reduce(
    (acc, d) => acc + (d.errors ?? 0),
    0
  );
  const avgLatency =
    latencyByAgent.reduce((acc, d) => acc + (d.avgLatencyMs ?? 0), 0) /
    (latencyByAgent.length || 1);

  return (
    <div className="p-6 space-y-6 overflow-auto">
      {/* ── Summary row ── */}
      <div className="grid grid-cols-4 gap-3">
        <SummaryCard label="Agents" value={latencyByAgent.length.toString()} />
        <SummaryCard
          label="Avg Latency"
          value={`${avgLatency.toFixed(0)}ms`}
          warn={avgLatency > 500}
        />
        <SummaryCard
          label="Total Tokens"
          value={totalTokens.toLocaleString()}
        />
        <SummaryCard
          label="Total Errors"
          value={totalErrors.toString()}
          error={totalErrors > 0}
        />
      </div>

      {/* ── Charts grid ── */}
      <div className="grid grid-cols-2 gap-4">
        {/* Latency */}
        <ChartCard title="Latency by agent" unit="ms">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={latencyByAgent} barCategoryGap="25%">
              <XAxis
                dataKey="agent"
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) => v.replace("Agent", "")}
              />
              <YAxis
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="avgLatencyMs" radius={[3, 3, 0, 0]}>
                {latencyByAgent.map((entry) => {
                  const ratio = (entry.avgLatencyMs ?? 0) / maxLatency;
                  let fill = BAR_DEFAULT;
                  if (ratio > 0.7) fill = BAR_ERROR;
                  else if (ratio > 0.4) fill = BAR_WARN;
                  else fill = BAR_ACCENT;
                  return <Cell key={entry.agent} fill={fill} fillOpacity={0.8} />;
                })}
                <LabelList dataKey="avgLatencyMs" position="top" fill="#a1a1aa" fontSize={9} formatter={(v: number) => `${v.toFixed(0)}ms`} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Tokens */}
        <ChartCard title="Token consumption" unit="tokens">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={tokensByAgent} barCategoryGap="25%">
              <XAxis
                dataKey="agent"
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) => v.replace("Agent", "")}
              />
              <YAxis
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                width={50}
              />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="totalTokens"
                radius={[3, 3, 0, 0]}
                fill="#27272a"
                fillOpacity={0.6}
              >
                {tokensByAgent.map((entry, i) => {
                  const isMax =
                    (entry.totalTokens ?? 0) ===
                    Math.max(...tokensByAgent.map((d) => d.totalTokens ?? 0));
                  return (
                    <Cell
                      key={entry.agent}
                      fill={isMax ? BAR_ACCENT : BAR_DEFAULT}
                      fillOpacity={isMax ? 0.8 : 0.45}
                    />
                  );
                })}
                <LabelList dataKey="totalTokens" position="top" fill="#a1a1aa" fontSize={9} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Errors */}
        <ChartCard title="Error distribution" unit="count">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={errorsByAgent} barCategoryGap="25%">
              <XAxis
                dataKey="agent"
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) => v.replace("Agent", "")}
              />
              <YAxis
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                width={30}
                allowDecimals={false}
              />
              <Tooltip {...tooltipStyle} />
              <Bar
                dataKey="errors"
                radius={[3, 3, 0, 0]}
                fill={BAR_ERROR}
                fillOpacity={0.7}
              >
                <LabelList dataKey="errors" position="top" fill="#a1a1aa" fontSize={9} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Timeline */}
        <ChartCard title="Call timeline" unit="ms / tokens">
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={timeline}>
              <defs>
                <linearGradient id="latGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="index"
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={AXIS_STYLE}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <Tooltip
                {...tooltipStyle}
                labelFormatter={(i) => {
                  const entry = timeline[Number(i)];
                  return entry
                    ? `${entry.source} → ${entry.target}`
                    : `#${i}`;
                }}
              />
              <Area
                type="monotone"
                dataKey="latency_ms"
                stroke="#0ea5e9"
                strokeWidth={1.5}
                fill="url(#latGrad)"
                dot={false}
                activeDot={{ r: 3, fill: "#0ea5e9", stroke: "#09090b", strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="tokens"
                stroke="#3f3f46"
                strokeWidth={1}
                strokeDasharray="3 3"
                fill="transparent"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

/* ── Subcomponents ── */

function SummaryCard({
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
  let valueClass = "text-text-primary";
  if (error && Number(value) > 0) valueClass = "text-status-error";
  else if (warn) valueClass = "text-status-warn";

  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg px-4 py-3">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-1">
        {label}
      </div>
      <div
        className={`text-lg font-mono font-medium font-feature-tabular ${valueClass}`}
      >
        {value}
      </div>
    </div>
  );
}

function ChartCard({
  title,
  unit,
  children,
}: {
  title: string;
  unit: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
      <div className="flex items-baseline justify-between mb-4">
        <h3 className="text-xs font-medium text-text-secondary">{title}</h3>
        <span className="text-2xs text-text-ghost font-mono">{unit}</span>
      </div>
      {children}
    </div>
  );
}
