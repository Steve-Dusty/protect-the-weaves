"use client";

import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { useStore } from "@/hooks/useStore";
import { fetchDepartments, fetchOptimizationTips, fetchAllOptimizationTips } from "@/lib/api";
import type { Department } from "@/types";

const DEPT_COLORS: Record<string, string> = {
  Platform: "#0ea5e9",
  Product: "#a78bfa",
  Design: "#f472b6",
  Backend: "#34d399",
  ML: "#fbbf24",
  Infra: "#f87171",
  Frontend: "#38bdf8",
  Ops: "#fb923c",
};

const getDeptColor = (dept: string) => DEPT_COLORS[dept] || "#71717a";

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
  },
};

export default function DepartmentLayer() {
  const { state } = useStore();
  const { graphData } = state;
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDept, setSelectedDept] = useState<string | null>(null);
  const [tips, setTips] = useState<string[]>([]);
  const [loadingTips, setLoadingTips] = useState(false);
  const [allTips, setAllTips] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (graphData) {
      fetchDepartments().then((d) => setDepartments(d.departments)).catch(() => {});
      fetchAllOptimizationTips().then((t) => setAllTips(t.tips_by_department)).catch(() => {});
    }
  }, [graphData]);

  useEffect(() => {
    if (selectedDept) {
      setLoadingTips(true);
      fetchOptimizationTips(selectedDept)
        .then((t) => setTips(t.tips))
        .catch(() => setTips([]))
        .finally(() => setLoadingTips(false));
    } else {
      setTips([]);
    }
  }, [selectedDept]);

  if (!graphData || departments.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-xs text-text-ghost">Run a simulation to view department analytics</p>
      </div>
    );
  }

  const totalTokens = departments.reduce((a, d) => a + d.totalTokens, 0);
  const totalRequests = departments.reduce((a, d) => a + d.requests, 0);

  // Stacked comparison data
  const compData = departments.map((d) => ({
    name: d.department,
    tokens: d.totalTokens,
    requests: d.requests,
    errors: d.errors,
    color: getDeptColor(d.department),
  }));

  return (
    <div className="p-6 space-y-5 overflow-auto">
      {/* ── Department cards ── */}
      <div className="grid grid-cols-4 gap-3">
        {departments.map((d) => {
          const pct = totalTokens > 0 ? ((d.totalTokens / totalTokens) * 100).toFixed(1) : "0";
          const isActive = selectedDept === d.department;
          return (
            <button
              key={d.department}
              onClick={() => setSelectedDept(isActive ? null : d.department)}
              className={`
                text-left bg-bg-raised border rounded-lg p-4 transition-all
                ${isActive ? "border-accent/40 ring-1 ring-accent/20" : "border-line-subtle hover:border-line"}
              `}
            >
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: getDeptColor(d.department) }} />
                <span className="text-xs font-medium text-text-primary">{d.department}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-2xs font-mono">
                <div>
                  <span className="text-text-ghost">Requests</span>
                  <div className="text-text-primary">{d.requests}</div>
                </div>
                <div>
                  <span className="text-text-ghost">Tokens</span>
                  <div className="text-text-primary">{d.totalTokens.toLocaleString()}</div>
                </div>
                <div>
                  <span className="text-text-ghost">Users</span>
                  <div className="text-text-primary">{d.userCount}</div>
                </div>
                <div>
                  <span className="text-text-ghost">Share</span>
                  <div className="text-text-primary">{pct}%</div>
                </div>
              </div>
              {d.errors > 0 && (
                <div className="mt-2 text-2xs text-status-error font-mono">
                  {d.errors} errors
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* ── Department drill-down ── */}
      {selectedDept && (
        <DeptDrillDown
          dept={departments.find((d) => d.department === selectedDept)!}
          totalTokens={totalTokens}
          totalRequests={totalRequests}
          tips={tips}
          loadingTips={loadingTips}
        />
      )}

      {/* ── Usage Conservation Tips (All Departments) ── */}
      {Object.keys(allTips).length > 0 && !selectedDept && (
        <div className="bg-gradient-to-br from-emerald-500/5 to-blue-500/5 border border-emerald-500/20 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-medium text-text-primary">Usage Conservation Tips</h3>
              <p className="text-2xs text-text-ghost">Click a department above for detailed recommendations</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(allTips).slice(0, 4).map(([dept, deptTips]) => (
              <button
                key={dept}
                onClick={() => setSelectedDept(dept)}
                className="text-left p-3 rounded-lg bg-bg-surface border border-line-subtle hover:border-line transition-colors"
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getDeptColor(dept) }} />
                  <span className="text-xs font-medium text-text-primary">{dept}</span>
                </div>
                {deptTips.length > 0 ? (
                  <p className="text-2xs text-text-secondary line-clamp-2">{deptTips[0]}</p>
                ) : (
                  <p className="text-2xs text-text-ghost">No specific tips available</p>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Cross-department comparison ── */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <h3 className="text-xs font-medium text-text-secondary mb-4">Token Usage by Department</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={compData} barCategoryGap="20%">
              <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={50} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="tokens" radius={[3, 3, 0, 0]}>
                {compData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} fillOpacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
          <h3 className="text-xs font-medium text-text-secondary mb-4">Request Volume by Department</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={compData} barCategoryGap="20%">
              <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="requests" radius={[3, 3, 0, 0]}>
                {compData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} fillOpacity={0.6} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Department table */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-line-subtle">
          <h3 className="text-xs font-medium text-text-secondary">Department Details</h3>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line-subtle text-text-ghost">
              <th className="text-left font-medium px-4 py-2.5">Department</th>
              <th className="text-right font-medium px-3 py-2.5">Users</th>
              <th className="text-right font-medium px-3 py-2.5">Requests</th>
              <th className="text-right font-medium px-3 py-2.5">Tokens</th>
              <th className="text-right font-medium px-3 py-2.5">Avg Latency</th>
              <th className="text-right font-medium px-3 py-2.5">Errors</th>
              <th className="text-right font-medium px-3 py-2.5">Est. Cost</th>
            </tr>
          </thead>
          <tbody>
            {departments.map((d) => (
              <tr
                key={d.department}
                onClick={() => setSelectedDept(selectedDept === d.department ? null : d.department)}
                className="border-b border-line-subtle cursor-pointer hover:bg-bg-hover transition-colors"
              >
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getDeptColor(d.department) }} />
                    <span className="font-medium text-text-primary">{d.department}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-text-secondary">{d.userCount}</td>
                <td className="px-3 py-2.5 text-right font-mono text-text-primary">{d.requests}</td>
                <td className="px-3 py-2.5 text-right font-mono text-text-primary">{d.totalTokens.toLocaleString()}</td>
                <td className="px-3 py-2.5 text-right font-mono text-text-secondary">{d.avgLatencyMs.toFixed(0)}ms</td>
                <td className={`px-3 py-2.5 text-right font-mono ${d.errors > 0 ? "text-status-error" : "text-text-secondary"}`}>{d.errors}</td>
                <td className="px-3 py-2.5 text-right font-mono text-text-tertiary">${d.costEstimate.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DeptDrillDown({
  dept,
  totalTokens,
  totalRequests,
  tips,
  loadingTips,
}: {
  dept: Department;
  totalTokens: number;
  totalRequests: number;
  tips: string[];
  loadingTips: boolean;
}) {
  const tokenPct = totalTokens > 0 ? ((dept.totalTokens / totalTokens) * 100).toFixed(1) : "0";
  const reqPct = totalRequests > 0 ? ((dept.requests / totalRequests) * 100).toFixed(1) : "0";

  // Calculate potential savings
  const potentialSavings = dept.costEstimate * 0.25; // Assume 25% savings potential

  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg p-4 animate-fade-up">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: getDeptColor(dept.department) }} />
          <h3 className="text-sm font-medium text-text-primary">{dept.department} Department</h3>
        </div>
        {dept.costEstimate > 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-2xs font-mono">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
            </svg>
            Save up to ${potentialSavings.toFixed(4)}/session
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-3 mb-4">
        <MiniStat label="Users" value={dept.userCount.toString()} />
        <MiniStat label="Requests" value={`${dept.requests} (${reqPct}%)`} />
        <MiniStat label="Tokens" value={dept.totalTokens.toLocaleString()} />
        <MiniStat label="Token Share" value={`${tokenPct}%`} />
        <MiniStat label="Avg Latency" value={`${dept.avgLatencyMs.toFixed(0)}ms`} />
        <MiniStat label="Est. Cost" value={`$${dept.costEstimate.toFixed(4)}`} />
      </div>

      {/* Optimization Tips */}
      <div className="border-t border-line-subtle pt-4">
        <div className="flex items-center gap-2 mb-3">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2">
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" strokeLinecap="round" />
          </svg>
          <span className="text-xs font-medium text-text-secondary">Usage Conservation Tips</span>
        </div>

        {loadingTips ? (
          <div className="flex items-center gap-2 text-2xs text-text-ghost">
            <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeDasharray="32" strokeDashoffset="12" />
            </svg>
            Loading recommendations...
          </div>
        ) : tips.length > 0 ? (
          <div className="space-y-2">
            {tips.map((tip, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 p-2.5 rounded-lg bg-bg-surface border border-line-subtle"
              >
                <div className="w-5 h-5 rounded-full bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-2xs font-medium text-amber-400">{i + 1}</span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">{tip}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-2xs text-text-ghost">Run a simulation to generate optimization recommendations.</p>
        )}
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-0.5">{label}</div>
      <div className="text-xs font-mono font-medium text-text-primary">{value}</div>
    </div>
  );
}
