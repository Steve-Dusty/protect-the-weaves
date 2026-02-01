export interface GraphNode {
  id: string;
  label: string;
  type: "user" | "agent" | "tool";
  avgLatencyMs: number;
  totalTokens: number;
  errorCount: number;
  callCount: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight?: number;
  type?: string;
}

export interface RequestNode {
  id: string;
  label: string;
  type: "request";
  category: string;
  primaryAgent: string;
  latencyMs: number;
  tokens: number;
  error: string | null;
  agentsInvolved: string[];
  userId: string | null;
}

export interface TimelineEntry {
  index: number;
  source: string;
  target: string;
  action: string;
  latency_ms: number;
  tokens: number;
  error: string | null;
}

export interface AgentMetric {
  agent: string;
  avgLatencyMs?: number;
  totalTokens?: number;
  errors?: number;
}

export interface GraphMetrics {
  latencyByAgent: AgentMetric[];
  tokensByAgent: AgentMetric[];
  errorsByAgent: AgentMetric[];
  timeline: TimelineEntry[];
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  requestNodes?: RequestNode[];
  requestEdges?: GraphEdge[];
  peerEdges?: GraphEdge[];
  metrics: GraphMetrics;
}

export interface SimulateResponse {
  total_requests: number;
  completed: number;
  errors: number;
  avg_latency_ms: number;
}

export interface RecommendResponse {
  recommendations: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  reply: string;
}

export interface UserAction {
  action: string;
  latency_ms: number;
  tokens: number;
  error: string | null;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  requests: number;
  totalTokens: number;
  avgLatencyMs: number;
  errors: number;
  agentsUsed: string[];
  actions: UserAction[];
}

export interface UsersResponse {
  users: UserProfile[];
}

export interface Department {
  department: string;
  userCount: number;
  requests: number;
  totalTokens: number;
  avgLatencyMs: number;
  errors: number;
  costEstimate: number;
}

export interface DepartmentsResponse {
  departments: Department[];
}

export interface UserDetailResponse {
  user: { id: string; name: string; email: string; role: string; department: string } | null;
  graph: GraphData | null;
  summary: {
    requests: number;
    totalTokens: number;
    avgLatencyMs: number;
    errors: number;
  } | null;
}

// ─── New Observatory Types ───────────────────────────────────────────────────

export interface AnomalyEvent {
  id: string;
  timestamp: number;
  type: "latency_spike" | "token_spike" | "error_spike";
  agent: string;
  severity: "warning" | "critical";
  value: number;
  z_score: number;
  message: string;
}

export interface AnomalyResponse {
  anomalies: AnomalyEvent[];
  count: number;
}

export interface DepartmentBudget {
  department: string;
  monthly_budget_usd: number;
  current_spend_usd: number;
  usage_pct: number;
  status: "ok" | "warning" | "critical";
}

export interface BudgetResponse {
  budgets: DepartmentBudget[];
}

export interface ForecastPoint {
  day: number;
  projected_spend: number;
  lower_bound: number;
  upper_bound: number;
}

export interface CostForecast {
  department: string;
  current_spend: number;
  daily_rate: number;
  projected_30d: number;
  confidence: "low" | "medium" | "high";
  budget_exhaust_date: number | null;
  forecast_points: ForecastPoint[];
}

export interface SnapshotMeta {
  id: string;
  timestamp: number;
  summary: {
    total_requests: number;
    errors: number;
    total_tokens: number;
    avg_latency_ms: number;
    cost_usd: number;
  };
}

export interface SnapshotListResponse {
  snapshots: SnapshotMeta[];
}

export interface TraceEvent {
  index: number;
  request_id: string;
  agent: string;
  action: string;
  latency_ms: number;
  tokens: number;
  error: string | null;
  user_id: string;
  timestamp: number;
}

export interface BenchmarkRanking {
  rank: number;
  agent: string;
  avg_latency_ms: number;
  avg_tokens: number;
  total_calls: number;
  error_rate: number;
  efficiency_score: number;
  trend: "improving" | "degrading" | "stable";
}

export interface BenchmarkResponse {
  rankings: BenchmarkRanking[];
  insights: string[];
}

export interface ConstellationNode {
  id: string;
  type: "star" | "nebula";
  category?: string;
  department?: string;
  agent?: string;
  latencyMs?: number;
  tokens?: number;
  error?: string | null;
  size: number;
  agentsInvolved?: string[];
  timestamp?: number;
  spiralPos?: { x: number; y: number };
  nebulaPos?: { x: number; y: number };
}

export interface ConstellationEdge {
  source: string;
  target: string;
  type: string;
}

export interface ConstellationData {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
  agents: string[];
  departments: string[];
  departmentPositions: Record<string, { x: number; y_start: number }>;
  departmentGroups: Record<string, number[]>;
}

export type WSEventType =
  | "trace"
  | "anomaly"
  | "budget_alert"
  | "simulation_complete"
  | "pong";

export interface WSMessage {
  type: WSEventType;
  data: Record<string, unknown>;
}

export type ActiveLayer =
  | "overview"
  | "agents"
  | "requests"
  | "departments"
  | "costs"
  | "usage"
  | "live"
  | "mcp";

export interface DemoStatus {
  running: boolean;
  mode: "off" | "light" | "normal" | "peak";
  stats: {
    requests_generated: number;
    uptime_seconds: number;
    current_rps: number;
  };
}
