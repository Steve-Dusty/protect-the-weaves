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
  PieChart,
  Pie,
  AreaChart,
  Area,
} from "recharts";
import type { UserProfile, Department, GraphData } from "@/types";
import { fetchUsers, fetchDepartments, fetchUserDetail } from "@/lib/api";

const AXIS_STYLE = {
  fontSize: 10,
  fill: "#3f3f46",
  fontFamily: "Geist Mono, monospace",
};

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

interface Props {
  hasData: boolean;
}

export default function UsersPanel({ hasData }: Props) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selected, setSelected] = useState<UserProfile | null>(null);
  const [userGraph, setUserGraph] = useState<GraphData | null>(null);
  const [view, setView] = useState<"overview" | "detail">("overview");

  useEffect(() => {
    if (!hasData) return;
    Promise.all([fetchUsers(), fetchDepartments()])
      .then(([u, d]) => {
        setUsers(u.users);
        setDepartments(d.departments);
      })
      .catch(console.error);
  }, [hasData]);

  const handleSelectUser = useCallback(async (user: UserProfile) => {
    setSelected(user);
    setView("detail");
    try {
      const detail = await fetchUserDetail(user.id);
      setUserGraph(detail.graph);
    } catch {
      setUserGraph(null);
    }
  }, []);

  if (!hasData || users.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-bg-surface border border-line">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-text-ghost">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M23 21v-2a4 4 0 00-3-3.87" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <path d="M16 3.13a4 4 0 010 7.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </div>
          <p className="text-xs text-text-tertiary">No user data</p>
          <p className="text-2xs text-text-ghost">Run a simulation to track users</p>
        </div>
      </div>
    );
  }

  if (view === "detail" && selected) {
    return (
      <UserDetail
        user={selected}
        graph={userGraph}
        onBack={() => { setView("overview"); setSelected(null); }}
      />
    );
  }

  return <OverviewView users={users} departments={departments} onSelectUser={handleSelectUser} />;
}

/* ═══════════════════════════════════════════════════════════════
   Overview View — departments + user table + charts
   ═══════════════════════════════════════════════════════════════ */

function OverviewView({
  users,
  departments,
  onSelectUser,
}: {
  users: UserProfile[];
  departments: Department[];
  onSelectUser: (u: UserProfile) => void;
}) {
  const totalTokens = users.reduce((a, u) => a + u.totalTokens, 0);
  const totalRequests = users.reduce((a, u) => a + u.requests, 0);
  const totalErrors = users.reduce((a, u) => a + u.errors, 0);
  const maxTokens = Math.max(...users.map((u) => u.totalTokens), 1);

  const deptPieData = departments.map((d) => ({
    name: d.department,
    value: d.totalTokens,
    color: getDeptColor(d.department),
  }));

  const tokenData = users.map((u) => ({
    name: u.name.split(" ")[0],
    tokens: u.totalTokens,
    id: u.id,
  }));

  return (
    <div className="p-6 space-y-5 overflow-auto">
      {/* Summary */}
      <div className="grid grid-cols-4 gap-3">
        <SummaryCard label="Active Users" value={users.length.toString()} />
        <SummaryCard label="Total Requests" value={totalRequests.toString()} />
        <SummaryCard label="Total Tokens" value={totalTokens.toLocaleString()} />
        <SummaryCard label="Total Errors" value={totalErrors.toString()} error={totalErrors > 0} />
      </div>

      {/* Department + Token charts */}
      <div className="grid grid-cols-3 gap-4">
        {/* Department breakdown */}
        <ChartCard title="Token share by department" unit="tokens" className="col-span-1">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={deptPieData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                dataKey="value"
                stroke="#09090b"
                strokeWidth={2}
              >
                {deptPieData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} fillOpacity={0.8} />
                ))}
              </Pie>
              <Tooltip {...tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
          {/* Dept legend */}
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 px-1">
            {deptPieData.map((d) => (
              <div key={d.name} className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: d.color }} />
                <span className="text-2xs text-text-ghost">{d.name}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        {/* Token usage by user */}
        <ChartCard title="Token usage by user" unit="tokens" className="col-span-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={tokenData} barCategoryGap="18%">
              <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={50} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="tokens" radius={[3, 3, 0, 0]}>
                {tokenData.map((entry) => {
                  const ratio = entry.tokens / maxTokens;
                  const fill = ratio > 0.7 ? "#f87171" : ratio > 0.4 ? "#fbbf24" : "#0ea5e9";
                  return <Cell key={entry.id} fill={fill} fillOpacity={0.8} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Department table */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-line-subtle">
          <h3 className="text-xs font-medium text-text-secondary">Department Analytics</h3>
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
              <tr key={d.department} className="border-b border-line-subtle hover:bg-bg-hover transition-colors">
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

      {/* User table */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-line-subtle">
          <h3 className="text-xs font-medium text-text-secondary">User Activity</h3>
          <p className="text-2xs text-text-ghost mt-0.5">Click a user to view their trace graph</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line-subtle text-text-ghost">
                <th className="text-left font-medium px-4 py-2.5">User</th>
                <th className="text-left font-medium px-3 py-2.5">Dept</th>
                <th className="text-right font-medium px-3 py-2.5">Requests</th>
                <th className="text-right font-medium px-3 py-2.5">Tokens</th>
                <th className="text-right font-medium px-3 py-2.5">Avg Latency</th>
                <th className="text-right font-medium px-3 py-2.5">Errors</th>
                <th className="text-left font-medium px-3 py-2.5">Agents</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const tokenPct = totalTokens > 0 ? (user.totalTokens / totalTokens) * 100 : 0;
                return (
                  <tr
                    key={user.id}
                    onClick={() => onSelectUser(user)}
                    className="border-b border-line-subtle cursor-pointer hover:bg-bg-hover transition-colors"
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-full bg-bg-surface border border-line flex items-center justify-center text-2xs font-medium text-text-tertiary">
                          {user.name.split(" ").map((n) => n[0]).join("")}
                        </div>
                        <div>
                          <div className="font-medium text-text-primary">{user.name}</div>
                          <div className="text-2xs text-text-ghost">{user.role}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-bg-surface text-2xs text-text-tertiary">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: getDeptColor(user.department) }} />
                        {user.department}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-text-primary">{user.requests}</td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-12 h-1 rounded-full bg-bg-surface overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(tokenPct * 2, 100)}%`,
                              backgroundColor: tokenPct > 20 ? "#f87171" : "#0ea5e9",
                            }}
                          />
                        </div>
                        <span className="font-mono text-text-primary">{user.totalTokens.toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-text-secondary">{user.avgLatencyMs.toFixed(0)}ms</td>
                    <td className={`px-3 py-2.5 text-right font-mono ${user.errors > 0 ? "text-status-error" : "text-text-secondary"}`}>
                      {user.errors}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1 flex-wrap">
                        {user.agentsUsed.slice(0, 3).map((a) => (
                          <span key={a} className="px-1.5 py-0.5 rounded bg-bg-surface text-2xs text-text-ghost">
                            {a.replace("Agent", "")}
                          </span>
                        ))}
                        {user.agentsUsed.length > 3 && (
                          <span className="text-2xs text-text-ghost">+{user.agentsUsed.length - 3}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════
   User Detail View — per-user graph, metrics, action log
   ═══════════════════════════════════════════════════════════════ */

function UserDetail({
  user,
  graph,
  onBack,
}: {
  user: UserProfile;
  graph: GraphData | null;
  onBack: () => void;
}) {
  const errorRate = user.requests > 0 ? ((user.errors / user.requests) * 100).toFixed(1) : "0";

  return (
    <div className="p-6 space-y-5 overflow-auto animate-fade-up">
      {/* Back + header */}
      <div className="flex items-center gap-4">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs text-text-tertiary hover:text-text-secondary transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M12 19l-7-7 7-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          All Users
        </button>
        <div className="h-4 w-px bg-line" />
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-accent-muted flex items-center justify-center text-xs font-medium text-accent">
            {user.name.split(" ").map((n) => n[0]).join("")}
          </div>
          <div>
            <div className="text-sm font-medium text-text-primary">{user.name}</div>
            <div className="text-2xs text-text-ghost">
              {user.role} &middot; {user.department} &middot; {user.email}
            </div>
          </div>
        </div>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-5 gap-3">
        <MiniStat label="Requests" value={user.requests.toString()} />
        <MiniStat label="Total Tokens" value={user.totalTokens.toLocaleString()} />
        <MiniStat label="Avg Latency" value={`${user.avgLatencyMs.toFixed(0)}ms`} />
        <MiniStat label="Error Rate" value={`${errorRate}%`} error={user.errors > 0} />
        <MiniStat label="Est. Cost" value={`$${(user.totalTokens * 0.00003).toFixed(4)}`} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Per-user agent usage chart */}
        {graph && graph.metrics.tokensByAgent.length > 0 && (
          <ChartCard title={`${user.name.split(" ")[0]}'s agent usage`} unit="tokens">
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={graph.metrics.tokensByAgent} barCategoryGap="20%">
                <XAxis
                  dataKey="agent"
                  tick={AXIS_STYLE}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => v.replace("Agent", "")}
                />
                <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={40} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="totalTokens" radius={[3, 3, 0, 0]} fill="#0ea5e9" fillOpacity={0.7} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        )}

        {/* Per-user latency chart */}
        {graph && graph.metrics.latencyByAgent.length > 0 && (
          <ChartCard title={`${user.name.split(" ")[0]}'s latency profile`} unit="ms">
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={graph.metrics.latencyByAgent}>
                <defs>
                  <linearGradient id="userLatGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="agent"
                  tick={AXIS_STYLE}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => v.replace("Agent", "")}
                />
                <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={40} />
                <Tooltip {...tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="avgLatencyMs"
                  stroke="#0ea5e9"
                  strokeWidth={1.5}
                  fill="url(#userLatGrad)"
                  dot={{ r: 3, fill: "#0ea5e9", stroke: "#09090b", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
        )}
      </div>

      {/* Agents used */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
        <h3 className="text-xs font-medium text-text-secondary mb-3">Agents Invoked</h3>
        <div className="flex flex-wrap gap-2">
          {user.agentsUsed.map((agent) => {
            const nodeData = graph?.nodes.find((n) => n.id === agent);
            return (
              <div
                key={agent}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-bg border border-line-subtle"
              >
                <div className="w-2 h-2 rounded-full bg-accent" />
                <span className="text-xs font-medium text-text-primary">{agent}</span>
                {nodeData && (
                  <span className="text-2xs text-text-ghost font-mono">
                    {nodeData.avgLatencyMs}ms &middot; {nodeData.totalTokens}tok
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Action log */}
      <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-line-subtle">
          <h3 className="text-xs font-medium text-text-secondary">Request Log</h3>
        </div>
        <div className="max-h-60 overflow-y-auto">
          {user.actions.map((a, i) => (
            <div
              key={i}
              className="flex items-center gap-3 px-4 py-2 border-b border-line-subtle text-xs font-mono hover:bg-bg-hover transition-colors"
            >
              <span className="text-2xs text-text-ghost w-5 text-right">{i + 1}</span>
              <span className="text-text-tertiary w-28 shrink-0 truncate">{a.action}</span>
              <span className="text-text-secondary">{a.latency_ms}ms</span>
              <span className="text-text-ghost">{a.tokens}tok</span>
              {a.error && (
                <span className="text-status-error text-2xs truncate ml-auto">{a.error}</span>
              )}
              {!a.error && (
                <span className="text-status-ok text-2xs ml-auto">OK</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Shared Subcomponents ── */

function SummaryCard({ label, value, error }: { label: string; value: string; error?: boolean }) {
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg px-4 py-3">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-1">{label}</div>
      <div className={`text-lg font-mono font-medium font-feature-tabular ${error && Number(value) > 0 ? "text-status-error" : "text-text-primary"}`}>
        {value}
      </div>
    </div>
  );
}

function ChartCard({ title, unit, children, className = "" }: { title: string; unit: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-bg-raised border border-line-subtle rounded-lg p-4 ${className}`}>
      <div className="flex items-baseline justify-between mb-4">
        <h3 className="text-xs font-medium text-text-secondary">{title}</h3>
        <span className="text-2xs text-text-ghost font-mono">{unit}</span>
      </div>
      {children}
    </div>
  );
}

function MiniStat({ label, value, error }: { label: string; value: string; error?: boolean }) {
  return (
    <div className="bg-bg-raised border border-line-subtle rounded-md px-3 py-2.5">
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-0.5">{label}</div>
      <div className={`text-sm font-mono font-medium ${error ? "text-status-error" : "text-text-primary"}`}>{value}</div>
    </div>
  );
}
