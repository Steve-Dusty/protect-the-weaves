"use client";

import { useState, useEffect } from "react";
import {
  fetchUsageSuggestions,
  type UsageSuggestionsResponse,
  type HeavyUser,
  type DepartmentInsight,
  type UsageSuggestion,
} from "@/lib/api";

export default function UsageLayer() {
  const [data, setData] = useState<UsageSuggestionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<HeavyUser | null>(null);

  useEffect(() => {
    loadData();
    // Auto-refresh every 5 seconds
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const result = await fetchUsageSuggestions();
      setData(result);
      setError(null);
    } catch (e) {
      setError("Failed to load usage data");
    } finally {
      setLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-text-ghost">Loading usage data...</p>
        </div>
      </div>
    );
  }

  if (!data || (data.heavy_users.length === 0 && data.department_insights.length === 0)) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-full border border-line flex items-center justify-center">
            <span className="text-xl">👥</span>
          </div>
          <div>
            <p className="text-sm text-text-tertiary">Usage Recommendations</p>
            <p className="text-xs text-text-ghost mt-1">
              Run a simulation or start demo mode to see user & department usage patterns
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { heavy_users, department_insights, suggestions, summary } = data;

  return (
    <div className="p-6 space-y-6 overflow-auto">
      {/* Summary Stats */}
      <div className="grid grid-cols-5 gap-3">
        <SummaryCard label="Total Users" value={summary.total_users.toString()} />
        <SummaryCard label="Total Requests" value={summary.total_requests.toLocaleString()} />
        <SummaryCard label="Total Tokens" value={summary.total_tokens.toLocaleString()} />
        <SummaryCard label="Avg/User" value={Math.round(summary.avg_tokens_per_user).toLocaleString()} />
        <SummaryCard label="Est. Cost" value={`$${summary.total_cost_estimate.toFixed(2)}`} highlight />
      </div>

      {/* Alerts/Suggestions */}
      {suggestions.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-text-secondary uppercase tracking-wide">
            Optimization Alerts
          </h3>
          <div className="grid grid-cols-1 gap-2">
            {suggestions.map((s, i) => (
              <AlertCard key={i} suggestion={s} />
            ))}
          </div>
        </div>
      )}

      {/* Two Column Layout */}
      <div className="grid grid-cols-2 gap-6">
        {/* Heavy Users */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-text-secondary uppercase tracking-wide">
              User Usage Rankings
            </h3>
            <span className="text-2xs text-text-ghost">
              {heavy_users.filter(u => u.severity === "high").length} high, {heavy_users.filter(u => u.severity === "medium").length} medium
            </span>
          </div>
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
            {heavy_users.map((user, index) => (
              <UserCard
                key={user.user_id}
                user={user}
                rank={index + 1}
                selected={selectedUser?.user_id === user.user_id}
                onClick={() => setSelectedUser(selectedUser?.user_id === user.user_id ? null : user)}
              />
            ))}
          </div>
        </div>

        {/* Department Insights */}
        <div className="space-y-3">
          <h3 className="text-xs font-medium text-text-secondary uppercase tracking-wide">
            Department Breakdown
          </h3>
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
            {department_insights.map((dept) => (
              <DepartmentCard key={dept.department} dept={dept} />
            ))}
          </div>
        </div>
      </div>

      {/* Selected User Details */}
      {selectedUser && (
        <UserDetailPanel user={selectedUser} onClose={() => setSelectedUser(null)} />
      )}
    </div>
  );
}

function SummaryCard({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-4 py-3 ${highlight ? "bg-accent/10 border border-accent/20" : "bg-bg-raised border border-line-subtle"}`}>
      <div className="text-2xs text-text-ghost uppercase tracking-wide mb-1">{label}</div>
      <div className={`text-lg font-mono font-medium ${highlight ? "text-accent" : "text-text-primary"}`}>
        {value}
      </div>
    </div>
  );
}

function AlertCard({ suggestion }: { suggestion: UsageSuggestion }) {
  const colors = {
    high: "bg-red-500/10 border-red-500/20 text-red-400",
    medium: "bg-amber-500/10 border-amber-500/20 text-amber-400",
    low: "bg-blue-500/10 border-blue-500/20 text-blue-400",
  };

  const icons = {
    high: "🚨",
    medium: "⚠️",
    low: "💡",
  };

  return (
    <div className={`p-4 rounded-lg border ${colors[suggestion.severity]}`}>
      <div className="flex items-start gap-3">
        <span className="text-lg">{icons[suggestion.severity]}</span>
        <div className="flex-1">
          <div className="font-medium text-sm text-text-primary mb-1">{suggestion.title}</div>
          <p className="text-xs text-text-secondary mb-2">{suggestion.description}</p>
          <div className="text-xs text-accent">
            Recommended: {suggestion.action}
          </div>
        </div>
      </div>
    </div>
  );
}

function UserCard({ user, rank, selected, onClick }: { user: HeavyUser; rank: number; selected: boolean; onClick: () => void }) {
  const severityColors = {
    high: "border-red-500/30 bg-red-500/5",
    medium: "border-amber-500/30 bg-amber-500/5",
    normal: "border-line-subtle bg-bg-raised",
  };

  const severityDot = {
    high: "bg-red-400",
    medium: "bg-amber-400",
    normal: "bg-emerald-400",
  };

  return (
    <div
      onClick={onClick}
      className={`p-3 rounded-lg border cursor-pointer transition-all hover:bg-bg-hover ${severityColors[user.severity]} ${selected ? "ring-1 ring-accent" : ""}`}
    >
      <div className="flex items-center gap-3">
        <div className="text-lg font-mono text-text-ghost w-6 text-center">#{rank}</div>
        <div className={`w-2 h-2 rounded-full ${severityDot[user.severity]}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm text-text-primary">{user.name}</span>
            <span className="text-2xs text-text-ghost px-1.5 py-0.5 rounded bg-bg-surface">{user.role}</span>
          </div>
          <div className="text-2xs text-text-ghost">{user.department}</div>
        </div>
        <div className="text-right">
          <div className="text-sm font-mono text-text-primary">{user.tokens.toLocaleString()}</div>
          <div className="text-2xs text-text-ghost">{user.pct_of_total.toFixed(1)}%</div>
        </div>
      </div>
      {user.suggestion && (
        <div className="mt-2 ml-9 text-2xs text-text-secondary bg-bg-surface p-2 rounded">
          {user.suggestion}
        </div>
      )}
    </div>
  );
}

function DepartmentCard({ dept }: { dept: DepartmentInsight }) {
  const isHigh = dept.pct_of_total > 25;
  const isMedium = dept.pct_of_total > 15;

  return (
    <div className={`p-4 rounded-lg border ${
      isHigh ? "border-red-500/20 bg-red-500/5" :
      isMedium ? "border-amber-500/20 bg-amber-500/5" :
      "border-line-subtle bg-bg-raised"
    }`}>
      <div className="flex items-center justify-between mb-3">
        <div className="font-medium text-text-primary">{dept.department}</div>
        <div className="text-sm font-mono text-accent">${dept.cost_estimate.toFixed(2)}</div>
      </div>

      {/* Usage Bar */}
      <div className="h-2 bg-bg-surface rounded-full overflow-hidden mb-3">
        <div
          className={`h-full rounded-full ${
            isHigh ? "bg-red-400" : isMedium ? "bg-amber-400" : "bg-emerald-400"
          }`}
          style={{ width: `${Math.min(dept.pct_of_total, 100)}%` }}
        />
      </div>

      <div className="grid grid-cols-4 gap-2 text-center text-2xs">
        <div>
          <div className="text-text-ghost">Users</div>
          <div className="font-mono text-text-secondary">{dept.users}</div>
        </div>
        <div>
          <div className="text-text-ghost">Requests</div>
          <div className="font-mono text-text-secondary">{dept.requests}</div>
        </div>
        <div>
          <div className="text-text-ghost">Tokens</div>
          <div className="font-mono text-text-secondary">{dept.tokens.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-text-ghost">% Total</div>
          <div className="font-mono text-text-secondary">{dept.pct_of_total.toFixed(1)}%</div>
        </div>
      </div>

      {dept.errors > 0 && (
        <div className="mt-2 text-2xs text-red-400">
          {dept.errors} errors ({(dept.errors / dept.requests * 100).toFixed(1)}% error rate)
        </div>
      )}

      {dept.suggestions.length > 0 && dept.suggestions[0] !== "Usage within normal range" && (
        <div className="mt-3 space-y-1">
          {dept.suggestions.map((s, i) => (
            <div key={i} className="text-2xs text-text-secondary bg-bg-surface p-2 rounded">
              💡 {s}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UserDetailPanel({ user, onClose }: { user: HeavyUser; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-bg-raised border border-line rounded-xl p-6 max-w-lg w-full mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium">User Details</h3>
          <button onClick={onClose} className="text-text-ghost hover:text-text-secondary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className={`w-16 h-16 rounded-xl flex items-center justify-center text-2xl font-bold ${
              user.severity === "high" ? "bg-red-500/20 text-red-400" :
              user.severity === "medium" ? "bg-amber-500/20 text-amber-400" :
              "bg-emerald-500/20 text-emerald-400"
            }`}>
              {user.name.charAt(0)}
            </div>
            <div>
              <div className="text-xl font-medium">{user.name}</div>
              <div className="text-sm text-text-secondary">{user.role} · {user.department}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <StatBox label="Tokens Used" value={user.tokens.toLocaleString()} />
            <StatBox label="Requests" value={user.requests.toString()} />
            <StatBox label="% of Total" value={`${user.pct_of_total.toFixed(1)}%`} />
            <StatBox label="vs Average" value={`${user.tokens_vs_avg > 0 ? "+" : ""}${((user.tokens_vs_avg - 1) * 100).toFixed(0)}%`} highlight={user.tokens_vs_avg > 1.5} />
          </div>

          {user.errors > 0 && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-400">
              {user.errors} failed requests ({(user.errors / user.requests * 100).toFixed(1)}% error rate)
            </div>
          )}

          {user.suggestion && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <div className="text-sm font-medium text-amber-400 mb-1">Recommendation</div>
              <p className="text-sm text-text-secondary">{user.suggestion}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="bg-bg-surface rounded-lg p-3">
      <div className="text-2xs text-text-ghost mb-1">{label}</div>
      <div className={`text-lg font-mono ${highlight ? "text-red-400" : "text-text-primary"}`}>{value}</div>
    </div>
  );
}
