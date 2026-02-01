"use client";

import { useState, useEffect } from "react";
import {
  fetchUsageSuggestions,
  type UsageSuggestionsResponse,
  type HeavyUser,
  type DepartmentInsight,
  type UsageSuggestion,
} from "@/lib/api";

interface UsageSuggestionsPanelProps {
  compact?: boolean;
  onRefresh?: () => void;
}

export default function UsageSuggestionsPanel({ compact = false, onRefresh }: UsageSuggestionsPanelProps) {
  const [data, setData] = useState<UsageSuggestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"users" | "departments" | "tips">("users");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchUsageSuggestions();
      setData(result);
    } catch (e) {
      setError("Failed to load usage suggestions");
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <span className="text-xs text-text-ghost">Analyzing usage patterns...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4">
        <div className="text-xs text-status-error">{error || "No data available"}</div>
        <button onClick={loadData} className="text-xs text-accent mt-2 hover:underline">
          Retry
        </button>
      </div>
    );
  }

  const { heavy_users, department_insights, suggestions, summary } = data;

  if (compact) {
    return (
      <div className="bg-bg-raised border border-line-subtle rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-text-secondary flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            Usage Insights
          </h3>
          <button onClick={loadData} className="text-2xs text-text-ghost hover:text-text-secondary">
            Refresh
          </button>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-bg-surface rounded p-2">
            <div className="text-lg font-mono font-medium">{heavy_users.filter(u => u.severity === "high").length}</div>
            <div className="text-2xs text-text-ghost">High Usage</div>
          </div>
          <div className="bg-bg-surface rounded p-2">
            <div className="text-lg font-mono font-medium">{suggestions.filter(s => s.severity === "high").length}</div>
            <div className="text-2xs text-text-ghost">Alerts</div>
          </div>
          <div className="bg-bg-surface rounded p-2">
            <div className="text-lg font-mono font-medium">${summary.total_cost_estimate.toFixed(2)}</div>
            <div className="text-2xs text-text-ghost">Est. Cost</div>
          </div>
        </div>

        {/* Top 3 Heavy Users */}
        {heavy_users.slice(0, 3).map((user) => (
          <HeavyUserRow key={user.user_id} user={user} compact />
        ))}
      </div>
    );
  }

  return (
    <div className="bg-bg-raised border border-line-subtle rounded-lg overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-line-subtle">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-text-primary flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-amber-400">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            Usage Optimization
          </h3>
          <button onClick={loadData} className="text-2xs text-text-ghost hover:text-text-secondary px-2 py-1 rounded hover:bg-bg-hover">
            Refresh
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-4 gap-3">
          <SummaryStat label="Total Tokens" value={summary.total_tokens.toLocaleString()} />
          <SummaryStat label="Requests" value={summary.total_requests.toString()} />
          <SummaryStat label="Est. Cost" value={`$${summary.total_cost_estimate.toFixed(2)}`} />
          <SummaryStat label="Avg/User" value={Math.round(summary.avg_tokens_per_user).toLocaleString()} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line-subtle">
        <TabButton active={activeTab === "users"} onClick={() => setActiveTab("users")} count={heavy_users.length}>
          Heavy Users
        </TabButton>
        <TabButton active={activeTab === "departments"} onClick={() => setActiveTab("departments")} count={department_insights.length}>
          Departments
        </TabButton>
        <TabButton active={activeTab === "tips"} onClick={() => setActiveTab("tips")} count={suggestions.length}>
          Suggestions
        </TabButton>
      </div>

      {/* Content */}
      <div className="p-4 max-h-80 overflow-y-auto">
        {activeTab === "users" && (
          <div className="space-y-2">
            {heavy_users.length === 0 ? (
              <EmptyState message="No heavy users detected" />
            ) : (
              heavy_users.map((user) => <HeavyUserRow key={user.user_id} user={user} />)
            )}
          </div>
        )}

        {activeTab === "departments" && (
          <div className="space-y-2">
            {department_insights.length === 0 ? (
              <EmptyState message="No department insights available" />
            ) : (
              department_insights.map((dept) => <DepartmentRow key={dept.department} dept={dept} />)
            )}
          </div>
        )}

        {activeTab === "tips" && (
          <div className="space-y-2">
            {suggestions.length === 0 ? (
              <EmptyState message="No suggestions at this time" />
            ) : (
              suggestions.map((tip, i) => <SuggestionRow key={i} suggestion={tip} />)
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="text-sm font-mono font-medium text-text-primary">{value}</div>
      <div className="text-2xs text-text-ghost">{label}</div>
    </div>
  );
}

function TabButton({ children, active, onClick, count }: { children: React.ReactNode; active: boolean; onClick: () => void; count: number }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 px-4 py-2.5 text-xs font-medium transition-colors relative ${
        active ? "text-text-primary bg-bg-surface" : "text-text-ghost hover:text-text-secondary"
      }`}
    >
      {children}
      {count > 0 && (
        <span className={`ml-1.5 px-1.5 py-0.5 rounded text-2xs ${
          active ? "bg-accent/20 text-accent" : "bg-bg-hover text-text-ghost"
        }`}>
          {count}
        </span>
      )}
      {active && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />}
    </button>
  );
}

function HeavyUserRow({ user, compact = false }: { user: HeavyUser; compact?: boolean }) {
  const severityColors = {
    high: "bg-red-500/10 border-red-500/20 text-red-400",
    medium: "bg-amber-500/10 border-amber-500/20 text-amber-400",
    normal: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
  };

  const severityDot = {
    high: "bg-red-400",
    medium: "bg-amber-400",
    normal: "bg-emerald-400",
  };

  if (compact) {
    return (
      <div className="flex items-center gap-3 p-2 rounded bg-bg-surface">
        <div className={`w-2 h-2 rounded-full ${severityDot[user.severity]}`} />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium truncate">{user.name}</div>
          <div className="text-2xs text-text-ghost">{user.department}</div>
        </div>
        <div className="text-xs font-mono text-text-secondary">{user.tokens.toLocaleString()}</div>
      </div>
    );
  }

  return (
    <div className={`p-3 rounded-lg border ${severityColors[user.severity]}`}>
      <div className="flex items-start justify-between mb-2">
        <div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${severityDot[user.severity]}`} />
            <span className="text-sm font-medium text-text-primary">{user.name}</span>
            <span className="text-2xs text-text-ghost px-1.5 py-0.5 rounded bg-bg-hover">{user.role}</span>
          </div>
          <div className="text-2xs text-text-ghost mt-0.5">{user.department}</div>
        </div>
        <div className="text-right">
          <div className="text-xs font-mono">{user.tokens.toLocaleString()} tokens</div>
          <div className="text-2xs text-text-ghost">{user.pct_of_total.toFixed(1)}% of total</div>
        </div>
      </div>
      <div className="flex items-center gap-4 text-2xs text-text-ghost">
        <span>{user.requests} requests</span>
        <span>{user.tokens_vs_avg > 0 ? "+" : ""}{user.tokens_vs_avg.toFixed(0)}% vs avg</span>
        {user.errors > 0 && <span className="text-red-400">{user.errors} errors</span>}
      </div>
      {user.suggestion && (
        <div className="mt-2 text-2xs text-text-secondary bg-bg p-2 rounded">
          💡 {user.suggestion}
        </div>
      )}
    </div>
  );
}

function DepartmentRow({ dept }: { dept: DepartmentInsight }) {
  return (
    <div className="p-3 rounded-lg bg-bg-surface border border-line-subtle">
      <div className="flex items-start justify-between mb-2">
        <div>
          <div className="text-sm font-medium text-text-primary">{dept.department}</div>
          <div className="text-2xs text-text-ghost">{dept.users} users</div>
        </div>
        <div className="text-right">
          <div className="text-xs font-mono">${dept.cost_estimate.toFixed(2)}</div>
          <div className="text-2xs text-text-ghost">{dept.pct_of_total.toFixed(1)}% of total</div>
        </div>
      </div>
      <div className="flex items-center gap-4 text-2xs text-text-ghost mb-2">
        <span>{dept.tokens.toLocaleString()} tokens</span>
        <span>{dept.requests} requests</span>
        {dept.errors > 0 && <span className="text-red-400">{dept.errors} errors</span>}
      </div>
      {dept.suggestions.length > 0 && (
        <div className="space-y-1">
          {dept.suggestions.slice(0, 2).map((s, i) => (
            <div key={i} className="text-2xs text-text-secondary bg-bg p-2 rounded">
              💡 {s}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SuggestionRow({ suggestion }: { suggestion: UsageSuggestion }) {
  const severityColors = {
    high: "border-l-red-400 bg-red-500/5",
    medium: "border-l-amber-400 bg-amber-500/5",
    low: "border-l-blue-400 bg-blue-500/5",
  };

  return (
    <div className={`p-3 rounded-lg border-l-2 ${severityColors[suggestion.severity]}`}>
      <div className="flex items-center gap-2 mb-1">
        <span className="text-sm font-medium text-text-primary">{suggestion.title}</span>
        <span className={`text-2xs px-1.5 py-0.5 rounded ${
          suggestion.severity === "high" ? "bg-red-500/20 text-red-400" :
          suggestion.severity === "medium" ? "bg-amber-500/20 text-amber-400" :
          "bg-blue-500/20 text-blue-400"
        }`}>
          {suggestion.severity}
        </span>
      </div>
      <p className="text-xs text-text-secondary mb-2">{suggestion.description}</p>
      <div className="text-2xs text-accent">Action: {suggestion.action}</div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-8">
      <div className="text-sm text-text-ghost">{message}</div>
      <div className="text-2xs text-text-ghost mt-1">Run a simulation to generate data</div>
    </div>
  );
}

// Export the hook for external use
export function useUsageSuggestions() {
  const [data, setData] = useState<UsageSuggestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchUsageSuggestions();
      setData(result);
    } catch (e) {
      setError("Failed to load usage suggestions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  return { data, loading, error, refresh };
}
