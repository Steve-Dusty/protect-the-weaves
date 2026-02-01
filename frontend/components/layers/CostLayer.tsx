"use client";

import { useState, useEffect, useCallback } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  AreaChart,
  Area,
  PieChart,
  Pie,
} from "recharts";
import { useStore } from "@/hooks/useStore";
import {
  fetchDepartments,
  fetchForecasts,
  fetchBudgets,
  setBudget as apiBudget,
} from "@/lib/api";
import type { Department, CostForecast, DepartmentBudget } from "@/types";

const DEPT_COLORS: Record<string, string> = {
  Platform: "#0ea5e9", Product: "#a78bfa", Design: "#f472b6",
  Backend: "#34d399", ML: "#fbbf24", Infra: "#f87171",
  Frontend: "#38bdf8", Ops: "#fb923c",
};
const getDeptColor = (dept: string) => DEPT_COLORS[dept] || "#71717a";

const AXIS_STYLE = { fontSize: 10, fill: "#3f3f46", fontFamily: "Geist Mono, monospace" };
const tooltipStyle = {
  contentStyle: {
    backgroundColor: "#16161a", border: "1px solid #27272a", borderRadius: 6,
    fontSize: 11, fontFamily: "Geist Mono, monospace", color: "#a1a1aa", padding: "8px 12px",
  },
};

export default function CostLayer() {
  const { state } = useStore();
  const { graphData, budgets: storeBudgets } = state;
  const [departments, setDepartments] = useState<Department[]>([]);
  const [forecast, setForecast] = useState<CostForecast | null>(null);
  const [selectedDept, setSelectedDept] = useState<string>("Platform");
  const [budgets, setBudgets] = useState<DepartmentBudget[]>(storeBudgets);
  const [editDept, setEditDept] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");

  useEffect(() => {
    if (graphData) {
      fetchDepartments().then((d) => {
        setDepartments(d.departments);
        if (d.departments.length > 0 && !d.departments.find(x => x.department === selectedDept)) {
          setSelectedDept(d.departments[0].department);
        }
      }).catch(() => {});
      fetchBudgets().then((b) => setBudgets(b.budgets)).catch(() => {});
    }
  }, [graphData]);

  useEffect(() => {
    if (selectedDept && graphData) {
      fetchForecasts(selectedDept, 30).then(setForecast).catch(() => setForecast(null));
    }
  }, [selectedDept, graphData]);

  const handleSetBudget = useCallback(async (dept: string, amount: number) => {
    try {
      await apiBudget(dept, amount);
      const b = await fetchBudgets();
      setBudgets(b.budgets);
      setEditDept(null);
    } catch (e) {
      console.error(e);
    }
  }, []);

  if (!graphData || departments.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xs text-text-ghost">Run a simulation to view cost analytics</p>
      </div>
    );
  }

  const totalCost = departments.reduce((a, d) => a + d.costEstimate, 0);
  const totalTokens = departments.reduce((a, d) => a + d.totalTokens, 0);
  const totalRequests = departments.reduce((a, d) => a + d.requests, 0);
  const costPerReq = totalRequests > 0 ? totalCost / totalRequests : 0;

  const pieData = departments.map((d) => ({
    name: d.department, value: d.costEstimate, color: getDeptColor(d.department),
  }));

  const agentCostData = (graphData.metrics?.tokensByAgent || []).map((a) => ({
    agent: a.agent.replace("Agent", ""),
    cost: ((a.totalTokens ?? 0) * 0.00003),
    tokens: a.totalTokens ?? 0,
  })).sort((a, b) => b.cost - a.cost);

  return (
    <div className="p-6 space-y-5 overflow-auto">
      {/* ── Cost KPI cards ── */}
      <div className="grid grid-cols-4 gap-3">
        <KPICard label="Total Spend" value={`$${totalCost.toFixed(4)}`} />
        <KPICard
          label="Projected Monthly"
          value={forecast ? `$${forecast.projected_30d.toFixed(4)}` : "—"}
        />
        <KPICard label="Cost / Request" value={`$${costPerReq.toFixed(6)}`} />
        <KPICard label="Total Tokens" value={totalTokens.toLocaleString()} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Cost by department donut */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <h3 className="text-xs font-medium text-text-secondary mb-4">Cost by Department</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                dataKey="value" stroke="#09090b" strokeWidth={2}
              >
                {pieData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} fillOpacity={0.8} />
                ))}
              </Pie>
              <Tooltip {...tooltipStyle} formatter={(v: number) => `$${v.toFixed(6)}`} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 px-1">
            {pieData.map((d) => (
              <div key={d.name} className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-2xs text-text-ghost">{d.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Cost by agent */}
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <h3 className="text-xs font-medium text-text-secondary mb-4">Cost by Agent</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={agentCostData} barCategoryGap="20%">
              <XAxis dataKey="agent" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={50}
                tickFormatter={(v: number) => `$${v.toFixed(4)}`} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => `$${v.toFixed(6)}`} />
              <Bar dataKey="cost" radius={[3, 3, 0, 0]} fill="#0ea5e9" fillOpacity={0.7} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── 30-day forecast ── */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-medium text-text-secondary">30-Day Cost Forecast</h3>
          <div className="flex items-center gap-2">
            {departments.map((d) => (
              <button
                key={d.department}
                onClick={() => setSelectedDept(d.department)}
                className={`px-2 py-0.5 rounded text-2xs font-mono transition-colors ${
                  selectedDept === d.department
                    ? "bg-accent/20 text-accent"
                    : "text-text-ghost hover:text-text-tertiary"
                }`}
              >
                {d.department}
              </button>
            ))}
          </div>
        </div>
        {forecast && forecast.forecast_points.length > 0 ? (
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={forecast.forecast_points}>
              <defs>
                <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="day" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={60}
                tickFormatter={(v: number) => `$${v.toFixed(4)}`} />
              <Tooltip {...tooltipStyle} formatter={(v: number) => `$${v.toFixed(6)}`} />
              <Area type="monotone" dataKey="upper_bound" stroke="none" fill="#0ea5e9" fillOpacity={0.05} />
              <Area type="monotone" dataKey="lower_bound" stroke="none" fill="#0ea5e9" fillOpacity={0.05} />
              <Area type="monotone" dataKey="projected_spend" stroke="#0ea5e9" strokeWidth={2}
                fill="url(#forecastGrad)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-2xs text-text-ghost py-8 text-center">
            Run multiple simulations for forecast data (confidence: {forecast?.confidence || "N/A"})
          </p>
        )}
      </div>

      {/* ── Budget management ── */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-line-subtle">
          <h3 className="text-xs font-medium text-text-secondary">Budget Management</h3>
          <p className="text-2xs text-text-ghost mt-0.5">Set monthly budgets per department</p>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line-subtle text-text-ghost">
              <th className="text-left font-medium px-4 py-2.5">Department</th>
              <th className="text-right font-medium px-3 py-2.5">Current Spend</th>
              <th className="text-right font-medium px-3 py-2.5">Monthly Budget</th>
              <th className="text-right font-medium px-3 py-2.5">Usage</th>
              <th className="text-right font-medium px-3 py-2.5">Status</th>
              <th className="text-right font-medium px-3 py-2.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {departments.map((d) => {
              const budget = budgets.find((b) => b.department === d.department);
              const isEditing = editDept === d.department;
              return (
                <tr key={d.department} className="border-b border-line-subtle hover:bg-bg-hover transition-colors">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getDeptColor(d.department) }} />
                      <span className="font-medium text-text-primary">{d.department}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-text-primary">
                    ${(budget?.current_spend_usd ?? d.costEstimate).toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {isEditing ? (
                      <input
                        type="number"
                        step="0.01"
                        value={editVal}
                        onChange={(e) => setEditVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSetBudget(d.department, parseFloat(editVal));
                          if (e.key === "Escape") setEditDept(null);
                        }}
                        className="w-20 bg-bg-surface border border-line rounded px-2 py-0.5 text-right text-text-primary"
                        autoFocus
                      />
                    ) : (
                      <span className="text-text-secondary">
                        {budget ? `$${budget.monthly_budget_usd.toFixed(2)}` : "Not set"}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {budget ? (
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-16 h-1.5 rounded-full bg-bg-surface overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(budget.usage_pct, 100)}%`,
                              backgroundColor:
                                budget.status === "critical" ? "#f87171" :
                                budget.status === "warning" ? "#fbbf24" : "#34d399",
                            }}
                          />
                        </div>
                        <span className="font-mono text-text-ghost">{budget.usage_pct.toFixed(1)}%</span>
                      </div>
                    ) : (
                      <span className="text-text-ghost">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {budget ? (
                      <span className={`px-1.5 py-0.5 rounded text-2xs font-mono ${
                        budget.status === "critical" ? "bg-red-500/10 text-red-400" :
                        budget.status === "warning" ? "bg-yellow-500/10 text-yellow-400" :
                        "bg-emerald-500/10 text-emerald-400"
                      }`}>
                        {budget.status}
                      </span>
                    ) : (
                      <span className="text-text-ghost text-2xs">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      onClick={() => { setEditDept(d.department); setEditVal(budget?.monthly_budget_usd.toString() || "1.00"); }}
                      className="text-2xs text-accent hover:underline"
                    >
                      {budget ? "Edit" : "Set"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Optimization tips ── */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
        <h3 className="text-xs font-medium text-text-secondary mb-3">Optimization Recommendations</h3>
        <div className="space-y-2 text-xs">
          <Tip text="Cache frequent agent queries to reduce redundant token usage by 20-30%." />
          <Tip text="Batch similar support requests to amortize routing overhead." />
          <Tip text="Consider prompt compression for memory agent to reduce token consumption." />
          <Tip text="Set budget alerts at 80% to prevent overruns." />
        </div>
      </div>
    </div>
  );
}

function KPICard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg px-4 py-3">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-1">{label}</div>
      <div className="text-lg font-mono font-medium font-feature-tabular text-text-primary">{value}</div>
    </div>
  );
}

function Tip({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 px-3 py-2 rounded bg-bg-surface">
      <span className="text-accent mt-0.5">→</span>
      <span className="text-text-secondary">{text}</span>
    </div>
  );
}
