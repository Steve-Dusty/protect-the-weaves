import type {
  AnomalyResponse,
  BenchmarkResponse,
  BudgetResponse,
  ChatMessage,
  ChatResponse,
  ConstellationData,
  CostForecast,
  DepartmentsResponse,
  GraphData,
  RecommendResponse,
  SimulateResponse,
  SnapshotListResponse,
  UserDetailResponse,
  UsersResponse,
} from "@/types";

const BASE = "/api";

export async function simulateWorkload(
  numRequests: number = 12
): Promise<SimulateResponse> {
  const res = await fetch(`${BASE}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ num_requests: numRequests }),
  });
  if (!res.ok) throw new Error(`Simulate failed: ${res.status}`);
  return res.json();
}

export async function simulateStreaming(
  numRequests: number = 12
): Promise<SimulateResponse & { snapshot_id: string }> {
  const res = await fetch(`${BASE}/simulate/streaming`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ num_requests: numRequests }),
  });
  if (!res.ok) throw new Error(`Streaming simulate failed: ${res.status}`);
  return res.json();
}

export async function fetchGraph(): Promise<GraphData> {
  const res = await fetch(`${BASE}/graph`);
  if (!res.ok) throw new Error(`Graph fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchRecommendations(): Promise<RecommendResponse> {
  const res = await fetch(`${BASE}/recommend`, { method: "POST" });
  if (!res.ok) throw new Error(`Recommend failed: ${res.status}`);
  return res.json();
}

export async function fetchUsers(): Promise<UsersResponse> {
  const res = await fetch(`${BASE}/users`);
  if (!res.ok) throw new Error(`Users fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchDepartments(): Promise<DepartmentsResponse> {
  const res = await fetch(`${BASE}/departments`);
  if (!res.ok) throw new Error(`Departments fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchUserDetail(userId: string): Promise<UserDetailResponse> {
  const res = await fetch(`${BASE}/users/${userId}`);
  if (!res.ok) throw new Error(`User detail fetch failed: ${res.status}`);
  return res.json();
}

export async function sendChatMessage(
  message: string,
  history: ChatMessage[]
): Promise<ChatResponse> {
  const res = await fetch(`${BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  if (!res.ok) throw new Error(`Chat failed: ${res.status}`);
  return res.json();
}

// ─── New Observatory API Functions ───────────────────────────────────────────

export async function fetchAnomalies(
  department?: string,
  severity?: string
): Promise<AnomalyResponse> {
  const params = new URLSearchParams();
  if (department) params.set("department", department);
  if (severity) params.set("severity", severity);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${BASE}/api/anomalies${qs}`);
  if (!res.ok) throw new Error(`Anomalies fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchForecasts(
  department: string,
  days: number = 30
): Promise<CostForecast> {
  const res = await fetch(`${BASE}/api/forecasts/${department}?days=${days}`);
  if (!res.ok) throw new Error(`Forecast fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchBenchmarks(): Promise<BenchmarkResponse> {
  const res = await fetch(`${BASE}/api/benchmarks`);
  if (!res.ok) throw new Error(`Benchmarks fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchBudgets(): Promise<BudgetResponse> {
  const res = await fetch(`${BASE}/api/budgets`);
  if (!res.ok) throw new Error(`Budgets fetch failed: ${res.status}`);
  return res.json();
}

export async function setBudget(
  department: string,
  monthlyBudgetUsd: number
): Promise<{ department: string; monthly_budget_usd: number; current_spend_usd: number }> {
  const res = await fetch(`${BASE}/api/budgets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ department, monthly_budget_usd: monthlyBudgetUsd }),
  });
  if (!res.ok) throw new Error(`Set budget failed: ${res.status}`);
  return res.json();
}

export async function fetchSnapshots(): Promise<SnapshotListResponse> {
  const res = await fetch(`${BASE}/api/snapshots`);
  if (!res.ok) throw new Error(`Snapshots fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchReport(
  department: string,
  format: string = "json"
): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}/api/reports/${department}?format=${format}`);
  if (!res.ok) throw new Error(`Report fetch failed: ${res.status}`);
  return res.json();
}

export interface OptimizationTipsResponse {
  department: string;
  tips: string[];
}

export interface AllOptimizationTipsResponse {
  tips_by_department: Record<string, string[]>;
}

export async function fetchOptimizationTips(department: string): Promise<OptimizationTipsResponse> {
  const res = await fetch(`${BASE}/api/tips/${department}`);
  if (!res.ok) throw new Error(`Tips fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchAllOptimizationTips(): Promise<AllOptimizationTipsResponse> {
  const res = await fetch(`${BASE}/api/tips`);
  if (!res.ok) throw new Error(`All tips fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchConstellation(): Promise<ConstellationData> {
  const res = await fetch(`${BASE}/api/constellation`);
  if (!res.ok) throw new Error(`Constellation fetch failed: ${res.status}`);
  return res.json();
}

export interface UsageSuggestion {
  type: string;
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  action: string;
}

export interface HeavyUser {
  user_id: string;
  name: string;
  department: string;
  role: string;
  requests: number;
  tokens: number;
  pct_of_total: number;
  tokens_vs_avg: number;
  errors: number;
  severity: "high" | "medium" | "normal";
  suggestion: string | null;
}

export interface DepartmentInsight {
  department: string;
  tokens: number;
  requests: number;
  users: number;
  errors: number;
  pct_of_total: number;
  cost_estimate: number;
  suggestions: string[];
}

export interface UsageSuggestionsResponse {
  suggestions: UsageSuggestion[];
  heavy_users: HeavyUser[];
  department_insights: DepartmentInsight[];
  summary: {
    total_tokens: number;
    total_requests: number;
    total_users: number;
    avg_tokens_per_user: number;
    total_cost_estimate: number;
  };
}

export async function fetchUsageSuggestions(): Promise<UsageSuggestionsResponse> {
  const res = await fetch(`${BASE}/api/usage-suggestions`);
  if (!res.ok) throw new Error(`Usage suggestions fetch failed: ${res.status}`);
  return res.json();
}

// ─── MCP Tester API ──────────────────────────────────────────────────────────

export interface MCPTool {
  name: string;
  description: string;
  params: { name: string; type: string; required: boolean; default?: unknown }[];
}

export interface MCPToolsResponse {
  tools: MCPTool[];
}

export interface MCPExecuteResponse {
  result?: unknown;
  error?: string;
  success: boolean;
  tool: string;
}

export async function fetchMCPTools(): Promise<MCPToolsResponse> {
  const res = await fetch(`${BASE}/api/mcp/tools`);
  if (!res.ok) throw new Error(`MCP tools fetch failed: ${res.status}`);
  return res.json();
}

export async function executeMCPTool(
  tool: string,
  params: Record<string, unknown>
): Promise<MCPExecuteResponse> {
  const res = await fetch(`${BASE}/api/mcp/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, params }),
  });
  if (!res.ok) throw new Error(`MCP execute failed: ${res.status}`);
  return res.json();
}

export interface MCPChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface MCPToolCall {
  tool: string;
  params: Record<string, unknown>;
}

export interface MCPChatResponse {
  reply: string;
  tool_calls: MCPToolCall[];
}

export async function sendMCPChat(
  message: string,
  history: MCPChatMessage[]
): Promise<MCPChatResponse> {
  const res = await fetch(`${BASE}/api/mcp/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  if (!res.ok) throw new Error(`MCP chat failed: ${res.status}`);
  return res.json();
}
