from __future__ import annotations

import asyncio
import random
import time
import uuid

from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()

from agents import (
    BillingAgent,
    MemoryAgent,
    RouterAgent,
    SearchAgent,
    SupportAgent,
)
from agents.base import AgentResult
from analysis.graph_builder import build_graph, build_constellation_data
from analysis.recommender import generate_recommendations
from analysis.chat import chat_about_system
from analysis.anomaly import AnomalyDetector
from analysis.forecaster import CostForecaster
from analysis.benchmarker import AgentBenchmarker
from analysis.report_builder import ReportBuilder
from store import ObservabilityStore
import tools
from websocket_manager import ConnectionManager
from weave_client import init_weave

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------
app = FastAPI(title="Agent Observatory API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Shared state
# ---------------------------------------------------------------------------
store: ObservabilityStore  # initialized after SAMPLE_USERS defined
ws_manager = ConnectionManager()
anomaly_detector = AnomalyDetector()
forecaster = CostForecaster()
benchmarker = AgentBenchmarker()
report_builder = ReportBuilder()

# Keep backward compat
_latest_results: list[AgentResult] = []
_latest_graph: dict | None = None


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup() -> None:
    init_weave()

    # Initialize tools module (used by both MCP server and REST API)
    try:
        from tools import init_tools
        init_tools(store, SAMPLE_USERS, anomaly_detector, forecaster, benchmarker, report_builder)
    except Exception:
        pass

    # Initialize router for traffic generator
    memory = MemoryAgent()
    search = SearchAgent()
    support = SupportAgent(memory=memory, search=search)
    billing = BillingAgent(memory=memory)
    router = RouterAgent(support=support, billing=billing, search=search)
    traffic_generator.router = router

    # Start background traffic generation loop
    asyncio.create_task(traffic_generator.generate_loop())


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class SimulateRequest(BaseModel):
    num_requests: int = 12


class SimulateResponse(BaseModel):
    total_requests: int
    completed: int
    errors: int
    avg_latency_ms: float


class ChatRequest(BaseModel):
    message: str
    history: list[dict[str, str]] = []


class ChatResponse(BaseModel):
    reply: str



class BudgetRequest(BaseModel):
    department: str
    monthly_budget_usd: float


# ---------------------------------------------------------------------------
# Sample Data
# ---------------------------------------------------------------------------
# Expanded message pool categorized by type for realistic demo traffic
DEMO_MESSAGES = {
    "support_tier1": [
        "I can't log into my account",
        "Password reset not working",
        "Can't access dashboard",
        "Login timeout issues",
        "2FA code not arriving",
        "Account locked after failed attempts",
        "Forgot username, need help",
        "Session expires too quickly",
        "Can't update profile information",
        "Email verification link expired",
        "Profile picture won't upload",
        "Notification settings not saving",
        "Mobile app won't sync",
        "Browser compatibility issues",
        "Dark mode not working",
    ],
    "support_tier2": [
        "API integration failing",
        "Webhook not triggering",
        "Data export incomplete",
        "SSO configuration issues",
        "Rate limiting errors",
        "GraphQL query optimization",
        "Batch processing failures",
        "Webhook signature validation",
        "OAuth token refresh issues",
        "Database migration support",
        "Custom domain setup help",
        "CORS configuration problems",
        "WebSocket connection drops",
        "API versioning questions",
        "SDK authentication errors",
    ],
    "billing": [
        "How do I upgrade my plan?",
        "My payment was charged twice",
        "I need a refund for last month",
        "Billing address needs updating",
        "Invoice not received",
        "Payment method declined",
        "Upgrade to enterprise plan",
        "Downgrade subscription tier",
        "Cancel my subscription",
        "Proration questions",
        "Tax exemption certificate",
        "Volume discount inquiry",
        "Annual vs monthly pricing",
        "Add payment method",
        "Update credit card info",
    ],
    "search": [
        "Where can I find the API docs?",
        "What are the rate limits?",
        "How do I add team members?",
        "Search isn't returning results",
        "Find API v2 documentation",
        "Search integration guides",
        "Locate webhook examples",
        "Find pricing information",
        "Search for changelog",
        "Look up error codes",
        "Find migration guide",
        "Search security best practices",
        "Locate SDK documentation",
        "Find compliance information",
        "Search feature roadmap",
    ],
}

# Flatten for backward compatibility
SAMPLE_MESSAGES = [
    msg for category in DEMO_MESSAGES.values() for msg in category
]

SAMPLE_USERS = [
    {"id": "usr_01", "name": "Alice Chen", "email": "alice@acme.co", "role": "Engineer", "department": "Platform"},
    {"id": "usr_02", "name": "Bob Martinez", "email": "bob@acme.co", "role": "PM", "department": "Product"},
    {"id": "usr_03", "name": "Carol Wu", "email": "carol@acme.co", "role": "Designer", "department": "Design"},
    {"id": "usr_04", "name": "David Kim", "email": "david@acme.co", "role": "Engineer", "department": "Backend"},
    {"id": "usr_05", "name": "Eve Johnson", "email": "eve@acme.co", "role": "Data Scientist", "department": "ML"},
    {"id": "usr_06", "name": "Frank Lee", "email": "frank@acme.co", "role": "SRE", "department": "Infra"},
    {"id": "usr_07", "name": "Grace Patel", "email": "grace@acme.co", "role": "Engineer", "department": "Frontend"},
    {"id": "usr_08", "name": "Henry Zhao", "email": "henry@acme.co", "role": "Manager", "department": "Ops"},
]

# Initialize store now that SAMPLE_USERS is defined
store = ObservabilityStore(sample_users=SAMPLE_USERS)

# Import and initialize traffic generator
from traffic_generator import TrafficGenerator

traffic_generator = TrafficGenerator(
    router=None,  # Will be set after agent init
    store=store,
    ws_manager=ws_manager,
    sample_users=SAMPLE_USERS,
    sample_messages=DEMO_MESSAGES,
)


# ---------------------------------------------------------------------------
# WebSocket
# ---------------------------------------------------------------------------
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection alive; client can send pings
            data = await websocket.receive_text()
            if data == "ping":
                await ws_manager.send_personal(websocket, "pong", {})
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


# ---------------------------------------------------------------------------
# Routes — Simulation
# ---------------------------------------------------------------------------
@app.post("/simulate", response_model=SimulateResponse)
async def simulate(req: SimulateRequest):
    """Run a batch of simulated customer requests through the agent system."""
    global _latest_results, _latest_graph

    memory = MemoryAgent()
    search = SearchAgent()
    support = SupportAgent(memory=memory, search=search)
    billing = BillingAgent(memory=memory)
    router = RouterAgent(support=support, billing=billing, search=search)

    messages = random.choices(SAMPLE_MESSAGES, k=req.num_requests)
    user_assignments = random.choices(SAMPLE_USERS, k=req.num_requests)

    results = await asyncio.gather(
        *[router.route(msg) for msg in messages],
        return_exceptions=True,
    )

    agent_results: list[AgentResult] = []
    for i, r in enumerate(results):
        if isinstance(r, AgentResult):
            r.user_id = user_assignments[i]["id"]
            r.request_id = str(uuid.uuid4())[:8]
            r.timestamp = time.time()
            agent_results.append(r)

            # Broadcast each trace for live view
            await ws_manager.broadcast("trace", {
                "index": i,
                "request_id": r.request_id,
                "agent": r.agent,
                "action": r.action,
                "latency_ms": round(r.latency_ms, 2),
                "tokens": r.tokens_used,
                "error": r.error,
                "user_id": r.user_id,
                "timestamp": r.timestamp,
            })

    _latest_results = agent_results
    _latest_graph = build_graph(agent_results)

    # Store snapshot
    snapshot = store.add_snapshot(agent_results, _latest_graph)

    # Run analysis
    new_anomalies = anomaly_detector.ingest(agent_results)
    benchmarker.ingest(agent_results)
    forecaster.record_snapshot(store.get_all_dept_spend())

    # Check budget alerts
    budget_alerts = store.check_budget_alerts()

    # Broadcast via WebSocket
    await ws_manager.broadcast("simulation_complete", {
        "snapshot_id": snapshot.id,
        "summary": snapshot.summary,
    })

    for anomaly in new_anomalies:
        await ws_manager.broadcast("anomaly", anomaly)

    for alert in budget_alerts:
        await ws_manager.broadcast("budget_alert", alert)

    errors = sum(1 for r in agent_results if r.error)
    avg_lat = (
        round(sum(r.latency_ms for r in agent_results) / len(agent_results), 2)
        if agent_results
        else 0
    )

    return SimulateResponse(
        total_requests=req.num_requests,
        completed=len(agent_results),
        errors=errors,
        avg_latency_ms=avg_lat,
    )


@app.post("/simulate/streaming")
async def simulate_streaming(req: SimulateRequest):
    """Streaming simulation — broadcasts each trace via WebSocket as it completes."""
    global _latest_results, _latest_graph

    memory = MemoryAgent()
    search = SearchAgent()
    support = SupportAgent(memory=memory, search=search)
    billing = BillingAgent(memory=memory)
    router = RouterAgent(support=support, billing=billing, search=search)

    messages = random.choices(SAMPLE_MESSAGES, k=req.num_requests)
    user_assignments = random.choices(SAMPLE_USERS, k=req.num_requests)

    agent_results: list[AgentResult] = []

    for i, msg in enumerate(messages):
        try:
            r = await router.route(msg)
            if isinstance(r, AgentResult):
                r.user_id = user_assignments[i]["id"]
                r.request_id = str(uuid.uuid4())[:8]
                r.timestamp = time.time()
                agent_results.append(r)

                # Broadcast each trace as it completes
                await ws_manager.broadcast("trace", {
                    "index": i,
                    "request_id": r.request_id,
                    "agent": r.agent,
                    "action": r.action,
                    "latency_ms": round(r.latency_ms, 2),
                    "tokens": r.tokens_used,
                    "error": r.error,
                    "user_id": r.user_id,
                    "timestamp": r.timestamp,
                })
        except Exception:
            pass

    _latest_results = agent_results
    _latest_graph = build_graph(agent_results)
    snapshot = store.add_snapshot(agent_results, _latest_graph)

    new_anomalies = anomaly_detector.ingest(agent_results)
    benchmarker.ingest(agent_results)
    forecaster.record_snapshot(store.get_all_dept_spend())
    budget_alerts = store.check_budget_alerts()

    await ws_manager.broadcast("simulation_complete", {
        "snapshot_id": snapshot.id,
        "summary": snapshot.summary,
    })
    for anomaly in new_anomalies:
        await ws_manager.broadcast("anomaly", anomaly)
    for alert in budget_alerts:
        await ws_manager.broadcast("budget_alert", alert)

    errors = sum(1 for r in agent_results if r.error)
    avg_lat = (
        round(sum(r.latency_ms for r in agent_results) / len(agent_results), 2)
        if agent_results
        else 0
    )
    return {
        "total_requests": req.num_requests,
        "completed": len(agent_results),
        "errors": errors,
        "avg_latency_ms": avg_lat,
        "snapshot_id": snapshot.id,
    }


# ---------------------------------------------------------------------------
# Routes — Graph & Recommendations
# ---------------------------------------------------------------------------
@app.get("/graph")
async def get_graph():
    """Return the knowledge graph + metrics from the last simulation or demo traffic."""
    # Try store.latest_graph first (updated by demo traffic), fallback to _latest_graph (from simulate button)
    graph = store.latest_graph if store.latest_graph else _latest_graph
    if graph is None:
        return {"nodes": [], "edges": [], "metrics": {
            "latencyByAgent": [],
            "tokensByAgent": [],
            "errorsByAgent": [],
            "timeline": [],
        }}
    return graph


@app.post("/recommend")
async def recommend():
    """Generate LLM-powered optimization recommendations."""
    if _latest_graph is None:
        return {"recommendations": ["Run a simulation first to generate data."]}
    recs = await generate_recommendations(_latest_graph)
    return {"recommendations": recs}


# ---------------------------------------------------------------------------
# Routes — Users & Departments
# ---------------------------------------------------------------------------
@app.get("/users")
async def get_users():
    """Return per-user usage analytics from the last simulation."""
    if not _latest_results:
        return {"users": []}

    user_map: dict[str, dict] = {}
    for r in _latest_results:
        uid = r.user_id or "unknown"
        if uid not in user_map:
            profile = next((u for u in SAMPLE_USERS if u["id"] == uid), None)
            user_map[uid] = {
                "id": uid,
                "name": profile["name"] if profile else uid,
                "email": profile["email"] if profile else "",
                "role": profile["role"] if profile else "",
                "department": profile["department"] if profile else "",
                "requests": 0,
                "totalTokens": 0,
                "totalLatencyMs": 0,
                "errors": 0,
                "agents_used": set(),
                "actions": [],
            }

        entry = user_map[uid]
        entry["requests"] += 1
        entry["totalTokens"] += r.tokens_used
        entry["totalLatencyMs"] += r.latency_ms
        if r.error:
            entry["errors"] += 1
        entry["agents_used"].add(r.agent)
        for sub in r.sub_calls:
            entry["agents_used"].add(sub.agent)
            for subsub in sub.sub_calls:
                entry["agents_used"].add(subsub.agent)
        entry["actions"].append({
            "action": r.action,
            "latency_ms": round(r.latency_ms, 2),
            "tokens": r.tokens_used,
            "error": r.error,
        })

    users = []
    for uid, data in sorted(user_map.items(), key=lambda x: x[1]["totalTokens"], reverse=True):
        users.append({
            "id": data["id"],
            "name": data["name"],
            "email": data["email"],
            "role": data["role"],
            "department": data["department"],
            "requests": data["requests"],
            "totalTokens": data["totalTokens"],
            "avgLatencyMs": round(data["totalLatencyMs"] / max(data["requests"], 1), 2),
            "errors": data["errors"],
            "agentsUsed": sorted(data["agents_used"]),
            "actions": data["actions"],
        })

    return {"users": users}


@app.get("/users/{user_id}")
async def get_user_detail(user_id: str):
    """Return detailed trace data for a specific user."""
    if not _latest_results:
        return {"user": None, "graph": None}

    user_results = [r for r in _latest_results if r.user_id == user_id]
    if not user_results:
        return {"user": None, "graph": None}

    profile = next((u for u in SAMPLE_USERS if u["id"] == user_id), None)
    graph = build_graph(user_results)

    return {
        "user": profile,
        "graph": graph,
        "summary": {
            "requests": len(user_results),
            "totalTokens": sum(r.tokens_used for r in user_results),
            "avgLatencyMs": round(sum(r.latency_ms for r in user_results) / len(user_results), 2),
            "errors": sum(1 for r in user_results if r.error),
        },
    }


@app.get("/departments")
async def get_departments():
    """Return aggregated analytics by department."""
    if not _latest_results:
        return {"departments": []}

    dept_map: dict[str, dict] = {}
    for r in _latest_results:
        uid = r.user_id or "unknown"
        profile = next((u for u in SAMPLE_USERS if u["id"] == uid), None)
        dept = profile["department"] if profile else "Unknown"

        if dept not in dept_map:
            dept_map[dept] = {
                "department": dept,
                "users": set(),
                "requests": 0,
                "totalTokens": 0,
                "totalLatencyMs": 0,
                "errors": 0,
            }
        dept_map[dept]["users"].add(uid)
        dept_map[dept]["requests"] += 1
        dept_map[dept]["totalTokens"] += r.tokens_used
        dept_map[dept]["totalLatencyMs"] += r.latency_ms
        if r.error:
            dept_map[dept]["errors"] += 1

    departments = []
    for dept, data in sorted(dept_map.items(), key=lambda x: x[1]["totalTokens"], reverse=True):
        departments.append({
            "department": data["department"],
            "userCount": len(data["users"]),
            "requests": data["requests"],
            "totalTokens": data["totalTokens"],
            "avgLatencyMs": round(data["totalLatencyMs"] / max(data["requests"], 1), 2),
            "errors": data["errors"],
            "costEstimate": round(data["totalTokens"] * 0.00003, 4),
        })

    return {"departments": departments}


# ---------------------------------------------------------------------------
# Routes — Usage Suggestions (for departments and users)
# ---------------------------------------------------------------------------
@app.get("/api/usage-suggestions")
async def get_usage_suggestions():
    """Get usage suggestions for all users and departments to help reduce costs."""
    all_results = store.all_results or _latest_results or []

    if not all_results:
        return {"suggestions": [], "heavy_users": [], "department_insights": []}

    # Calculate totals for comparison
    total_tokens = sum(r.tokens_used for r in all_results)
    total_requests = len(all_results)
    avg_tokens_per_request = total_tokens / total_requests if total_requests > 0 else 0

    # Analyze per-user usage
    user_stats: dict[str, dict] = {}
    for r in all_results:
        uid = r.user_id or "unknown"
        if uid not in user_stats:
            profile = next((u for u in SAMPLE_USERS if u["id"] == uid), None)
            user_stats[uid] = {
                "user_id": uid,
                "name": profile["name"] if profile else "Unknown",
                "department": profile["department"] if profile else "Unknown",
                "role": profile["role"] if profile else "Unknown",
                "requests": 0,
                "tokens": 0,
                "errors": 0,
                "agents_used": set(),
            }
        user_stats[uid]["requests"] += 1
        user_stats[uid]["tokens"] += r.tokens_used
        user_stats[uid]["agents_used"].add(r.agent)
        if r.error:
            user_stats[uid]["errors"] += 1

    # Identify heavy users (above average)
    avg_tokens_per_user = total_tokens / len(user_stats) if user_stats else 0
    heavy_users = []

    for uid, stats in user_stats.items():
        pct_of_total = (stats["tokens"] / total_tokens * 100) if total_tokens > 0 else 0
        tokens_vs_avg = stats["tokens"] / avg_tokens_per_user if avg_tokens_per_user > 0 else 1

        suggestion = None
        severity = "normal"

        if tokens_vs_avg > 2.0:
            severity = "high"
            suggestion = f"Using {tokens_vs_avg:.1f}x more tokens than average. Consider batching requests or using cached responses."
        elif tokens_vs_avg > 1.5:
            severity = "medium"
            suggestion = f"Token usage is {int((tokens_vs_avg - 1) * 100)}% above average. Review query patterns for optimization."
        elif stats["errors"] > 0 and stats["errors"] / stats["requests"] > 0.1:
            severity = "medium"
            suggestion = f"High error rate ({stats['errors']}/{stats['requests']} requests). Errors waste tokens - consider retry logic."

        heavy_users.append({
            "user_id": uid,
            "name": stats["name"],
            "department": stats["department"],
            "role": stats["role"],
            "requests": stats["requests"],
            "tokens": stats["tokens"],
            "pct_of_total": round(pct_of_total, 1),
            "tokens_vs_avg": round(tokens_vs_avg, 2),
            "errors": stats["errors"],
            "severity": severity,
            "suggestion": suggestion,
        })

    # Sort by tokens (highest first)
    heavy_users.sort(key=lambda x: x["tokens"], reverse=True)

    # Department-level insights
    dept_stats: dict[str, dict] = {}
    for uid, stats in user_stats.items():
        dept = stats["department"]
        if dept not in dept_stats:
            dept_stats[dept] = {"tokens": 0, "requests": 0, "users": 0, "errors": 0}
        dept_stats[dept]["tokens"] += stats["tokens"]
        dept_stats[dept]["requests"] += stats["requests"]
        dept_stats[dept]["users"] += 1
        dept_stats[dept]["errors"] += stats["errors"]

    department_insights = []
    avg_dept_tokens = total_tokens / len(dept_stats) if dept_stats else 0

    for dept, stats in dept_stats.items():
        pct_of_total = (stats["tokens"] / total_tokens * 100) if total_tokens > 0 else 0
        tokens_vs_avg = stats["tokens"] / avg_dept_tokens if avg_dept_tokens > 0 else 1
        cost_estimate = stats["tokens"] * 0.00003

        suggestions = []
        if tokens_vs_avg > 1.5:
            suggestions.append(f"Department uses {int((tokens_vs_avg - 1) * 100)}% more tokens than average")
        if stats["errors"] > 0:
            suggestions.append(f"Has {stats['errors']} failed requests - review error handling")
        if stats["requests"] > 0 and stats["tokens"] / stats["requests"] > avg_tokens_per_request * 1.3:
            suggestions.append("High tokens per request - consider prompt optimization")

        department_insights.append({
            "department": dept,
            "tokens": stats["tokens"],
            "requests": stats["requests"],
            "users": stats["users"],
            "errors": stats["errors"],
            "pct_of_total": round(pct_of_total, 1),
            "cost_estimate": round(cost_estimate, 4),
            "suggestions": suggestions if suggestions else ["Usage within normal range"],
        })

    department_insights.sort(key=lambda x: x["tokens"], reverse=True)

    # Generate overall suggestions
    suggestions = []
    if heavy_users and heavy_users[0]["tokens_vs_avg"] > 2:
        top_user = heavy_users[0]
        suggestions.append({
            "type": "user_heavy",
            "severity": "high",
            "title": f"{top_user['name']} is using {top_user['pct_of_total']}% of all tokens",
            "description": f"Consider reviewing {top_user['name']}'s ({top_user['department']}) usage patterns. They're using {top_user['tokens_vs_avg']:.1f}x the average.",
            "action": "Review user activity and suggest query optimization",
        })

    if department_insights:
        top_dept = department_insights[0]
        if top_dept["pct_of_total"] > 40:
            suggestions.append({
                "type": "dept_heavy",
                "severity": "medium",
                "title": f"{top_dept['department']} department uses {top_dept['pct_of_total']}% of resources",
                "description": f"The {top_dept['department']} team might benefit from department-wide optimization training.",
                "action": "Schedule optimization review with department lead",
            })

    total_errors = sum(u["errors"] for u in heavy_users)
    if total_errors > 0 and total_errors / total_requests > 0.05:
        suggestions.append({
            "type": "error_rate",
            "severity": "medium",
            "title": f"System-wide error rate is {total_errors/total_requests*100:.1f}%",
            "description": "High error rates waste tokens on failed requests. Implement better error handling.",
            "action": "Add retry logic with exponential backoff",
        })

    return {
        "suggestions": suggestions,
        "heavy_users": heavy_users[:10],  # Top 10
        "department_insights": department_insights,
        "summary": {
            "total_tokens": total_tokens,
            "total_requests": total_requests,
            "total_users": len(user_stats),
            "avg_tokens_per_user": round(avg_tokens_per_user, 0),
            "total_cost_estimate": round(total_tokens * 0.00003, 4),
        }
    }


# ---------------------------------------------------------------------------
# Routes — Chat
# ---------------------------------------------------------------------------
@app.post("/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    """Chat with the system about agent performance."""
    reply = await chat_about_system(
        message=req.message,
        history=req.history,
        graph_data=_latest_graph,
    )
    return ChatResponse(reply=reply)


# ---------------------------------------------------------------------------
# Routes — Snapshots
# ---------------------------------------------------------------------------
@app.get("/api/snapshots")
async def get_snapshots():
    """List all simulation snapshots."""
    return {"snapshots": store.get_snapshot_list()}


@app.get("/api/snapshots/{snapshot_id}")
async def get_snapshot(snapshot_id: str):
    """Get a specific snapshot."""
    s = store.get_snapshot(snapshot_id)
    if not s:
        return {"error": "Snapshot not found"}
    return {"id": s.id, "timestamp": s.timestamp, "summary": s.summary, "graph": s.graph}


# ---------------------------------------------------------------------------
# Routes — Anomalies
# ---------------------------------------------------------------------------
@app.get("/api/anomalies")
async def get_anomalies(
    department: str | None = Query(None),
    severity: str | None = Query(None),
):
    """Get detected anomalies."""
    anomalies = anomaly_detector.get_anomalies(department=department, severity=severity)
    return {"anomalies": anomalies, "count": len(anomalies)}


# ---------------------------------------------------------------------------
# Routes — Forecasts
# ---------------------------------------------------------------------------
@app.get("/api/forecasts/{department}")
async def get_forecast(department: str, days: int = Query(30)):
    """Get cost forecast for a department."""
    budget_info = store.budgets.get(department)
    budget = budget_info.monthly_budget_usd if budget_info else None
    return forecaster.forecast(department, days, budget)


# ---------------------------------------------------------------------------
# Routes — Benchmarks
# ---------------------------------------------------------------------------
@app.get("/api/benchmarks")
async def get_benchmarks():
    """Get agent comparison benchmark data."""
    return benchmarker.get_comparison()


# ---------------------------------------------------------------------------
# Routes — Budgets
# ---------------------------------------------------------------------------
@app.post("/api/budgets")
async def set_budget(req: BudgetRequest):
    """Set a department budget."""
    budget = store.set_budget(req.department, req.monthly_budget_usd)
    return {
        "department": req.department,
        "monthly_budget_usd": budget.monthly_budget_usd,
        "current_spend_usd": round(budget.current_spend_usd, 6),
    }


@app.get("/api/budgets")
async def get_budgets():
    """Get all budgets."""
    return {"budgets": store.get_budgets()}


# ---------------------------------------------------------------------------
# Routes — Optimization Tips
# ---------------------------------------------------------------------------
@app.get("/api/tips/{department}")
async def get_optimization_tips(department: str):
    """Get optimization tips for a department to help conserve usage."""
    import json as _json
    result = _json.loads(tools.get_optimization_tips(department))
    return result


@app.get("/api/tips")
async def get_all_optimization_tips():
    """Get optimization tips for all departments."""
    import json as _json
    all_tips = {}

    # Get unique departments from users
    departments = list(set(u["department"] for u in SAMPLE_USERS))

    for dept in departments:
        result = _json.loads(tools.get_optimization_tips(dept))
        all_tips[dept] = result.get("tips", [])

    return {"tips_by_department": all_tips}


# ---------------------------------------------------------------------------
# Routes — Reports
# ---------------------------------------------------------------------------
@app.get("/api/reports/{department}")
async def get_report(department: str, format: str = Query("json")):
    """Export a department report."""
    report = report_builder.build_department_report(
        department, store.all_results or _latest_results, SAMPLE_USERS, format
    )
    if isinstance(report, dict):
        return report
    return {"content": report, "format": format}


# ---------------------------------------------------------------------------
# Routes — Constellation
# ---------------------------------------------------------------------------
@app.get("/api/constellation")
async def get_constellation():
    """Get multi-layer constellation graph data."""
    results = store.all_results if store.all_results else _latest_results
    if not results:
        return {"nodes": [], "edges": [], "agents": [], "departments": []}
    return build_constellation_data(results, SAMPLE_USERS)


# ---------------------------------------------------------------------------
# MCP Tester API
# ---------------------------------------------------------------------------
class MCPToolRequest(BaseModel):
    tool: str
    params: dict = {}


@app.get("/api/mcp/tools")
async def list_mcp_tools():
    """List available MCP tools with their schemas."""
    tools = [
        {
            "name": "get_department_usage",
            "description": "Get token/cost/request summary for a department",
            "params": [{"name": "department", "type": "string", "required": True}],
        },
        {
            "name": "get_department_agents",
            "description": "Get per-agent breakdown for a department",
            "params": [{"name": "department", "type": "string", "required": True}],
        },
        {
            "name": "set_budget_limit",
            "description": "Set a monthly budget limit for a department",
            "params": [
                {"name": "department", "type": "string", "required": True},
                {"name": "monthly_budget_usd", "type": "number", "required": True},
            ],
        },
        {
            "name": "get_optimization_tips",
            "description": "Get AI-powered cost reduction advice for a department",
            "params": [{"name": "department", "type": "string", "required": True}],
        },
        {
            "name": "query_agent_performance",
            "description": "Get detailed performance metrics for a specific agent",
            "params": [{"name": "agent_name", "type": "string", "required": True}],
        },
        {
            "name": "get_anomalies",
            "description": "Get recent anomaly events",
            "params": [
                {"name": "department", "type": "string", "required": False},
                {"name": "severity", "type": "string", "required": False},
            ],
        },
        {
            "name": "get_cost_forecast",
            "description": "Project future costs for a department",
            "params": [
                {"name": "department", "type": "string", "required": True},
                {"name": "days_ahead", "type": "number", "required": False, "default": 30},
            ],
        },
        {
            "name": "export_report",
            "description": "Generate a department report",
            "params": [
                {"name": "department", "type": "string", "required": True},
                {"name": "format", "type": "string", "required": False, "default": "markdown"},
            ],
        },
    ]
    return {"tools": tools}


@app.post("/api/mcp/execute")
async def execute_mcp_tool(req: MCPToolRequest):
    """Execute an MCP tool and return the result."""
    import json
    import tools

    tool_map = {
        "get_department_usage": tools.get_department_usage,
        "get_department_agents": tools.get_department_agents,
        "set_budget_limit": tools.set_budget_limit,
        "get_optimization_tips": tools.get_optimization_tips,
        "query_agent_performance": tools.query_agent_performance,
        "get_anomalies": tools.get_anomalies,
        "get_cost_forecast": tools.get_cost_forecast,
        "export_report": tools.export_report,
    }

    if req.tool not in tool_map:
        return {"error": f"Unknown tool: {req.tool}", "success": False}

    try:
        fn = tool_map[req.tool]
        result = fn(**req.params)
        # Parse JSON string result from MCP tools
        try:
            parsed = json.loads(result)
            return {"result": parsed, "success": True, "tool": req.tool}
        except json.JSONDecodeError:
            return {"result": result, "success": True, "tool": req.tool}
    except Exception as e:
        return {"error": str(e), "success": False, "tool": req.tool}


class MCPChatRequest(BaseModel):
    message: str
    history: list[dict[str, str]] = []


@app.post("/api/mcp/chat")
async def mcp_chat(req: MCPChatRequest):
    """AI-powered MCP chat that understands natural language and calls tools."""
    import json
    import os
    import tools

    tool_map = {
        "get_department_usage": tools.get_department_usage,
        "get_department_agents": tools.get_department_agents,
        "set_budget_limit": tools.set_budget_limit,
        "get_optimization_tips": tools.get_optimization_tips,
        "query_agent_performance": tools.query_agent_performance,
        "get_anomalies": tools.get_anomalies,
        "get_cost_forecast": tools.get_cost_forecast,
        "export_report": tools.export_report,
    }

    tools_schema = [
        {
            "type": "function",
            "function": {
                "name": "get_department_usage",
                "description": "Get token/cost/request summary for a department",
                "parameters": {
                    "type": "object",
                    "properties": {"department": {"type": "string", "description": "Department name (Platform, Product, Design, Backend, ML, Infra, Frontend, Ops)"}},
                    "required": ["department"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_department_agents",
                "description": "Get per-agent breakdown for a department",
                "parameters": {
                    "type": "object",
                    "properties": {"department": {"type": "string"}},
                    "required": ["department"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_optimization_tips",
                "description": "Get cost reduction advice for a department",
                "parameters": {
                    "type": "object",
                    "properties": {"department": {"type": "string"}},
                    "required": ["department"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "query_agent_performance",
                "description": "Get performance metrics for a specific agent (RouterAgent, SupportAgent, BillingAgent, SearchAgent, MemoryAgent)",
                "parameters": {
                    "type": "object",
                    "properties": {"agent_name": {"type": "string"}},
                    "required": ["agent_name"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_anomalies",
                "description": "Get recent anomaly events, optionally filtered",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "department": {"type": "string"},
                        "severity": {"type": "string", "enum": ["warning", "critical"]},
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "get_cost_forecast",
                "description": "Project future costs for a department",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "department": {"type": "string"},
                        "days_ahead": {"type": "integer", "default": 30},
                    },
                    "required": ["department"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_budget_limit",
                "description": "Set monthly budget for a department",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "department": {"type": "string"},
                        "monthly_budget_usd": {"type": "number"},
                    },
                    "required": ["department", "monthly_budget_usd"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "export_report",
                "description": "Generate a report for a department",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "department": {"type": "string"},
                        "format": {"type": "string", "enum": ["json", "csv", "markdown"], "default": "markdown"},
                    },
                    "required": ["department"],
                },
            },
        },
    ]

    system_prompt = """You are an AI assistant for the Agent Observatory platform. You help users analyze agent performance, costs, and anomalies.

Available departments: Platform, Product, Design, Backend, ML, Infra, Frontend, Ops
Available agents: RouterAgent, SupportAgent, BillingAgent, SearchAgent, MemoryAgent

When users ask questions, use the appropriate tools to get data. Be concise and helpful. Format numbers nicely. If data is unavailable, suggest running a simulation first."""

    messages = [{"role": "system", "content": system_prompt}]
    for h in req.history:
        messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    messages.append({"role": "user", "content": req.message})

    tool_calls_made = []

    # Try OpenAI first
    openai_key = os.getenv("OPENAI_API_KEY")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")

    if openai_key:
        try:
            from openai import OpenAI
            client = OpenAI(api_key=openai_key)
            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=messages,
                tools=tools_schema,
                tool_choice="auto",
            )
            msg = response.choices[0].message

            # Handle tool calls
            if msg.tool_calls:
                for tc in msg.tool_calls:
                    fn_name = tc.function.name
                    fn_args = json.loads(tc.function.arguments)
                    tool_calls_made.append({"tool": fn_name, "params": fn_args})

                    if fn_name in tool_map:
                        result = tool_map[fn_name](**fn_args)
                        messages.append({"role": "assistant", "content": None, "tool_calls": [{"id": tc.id, "type": "function", "function": {"name": fn_name, "arguments": tc.function.arguments}}]})
                        messages.append({"role": "tool", "tool_call_id": tc.id, "content": result})

                # Get final response
                response2 = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=messages,
                )
                return {
                    "reply": response2.choices[0].message.content,
                    "tool_calls": tool_calls_made,
                }

            return {"reply": msg.content, "tool_calls": []}
        except Exception as e:
            pass  # Fall through to Anthropic

    if anthropic_key:
        try:
            from anthropic import Anthropic
            client = Anthropic(api_key=anthropic_key)

            # Convert tools to Anthropic format
            anthropic_tools = [
                {
                    "name": t["function"]["name"],
                    "description": t["function"]["description"],
                    "input_schema": t["function"]["parameters"],
                }
                for t in tools_schema
            ]

            response = client.messages.create(
                model="claude-sonnet-4-20250514",
                max_tokens=1024,
                system=system_prompt,
                messages=[{"role": m["role"] if m["role"] != "system" else "user", "content": m["content"]} for m in messages[1:]],
                tools=anthropic_tools,
            )

            # Handle tool use
            tool_use_blocks = [b for b in response.content if b.type == "tool_use"]
            if tool_use_blocks:
                tool_results = []
                for tb in tool_use_blocks:
                    tool_calls_made.append({"tool": tb.name, "params": tb.input})
                    if tb.name in tool_map:
                        result = tool_map[tb.name](**tb.input)
                        tool_results.append({"type": "tool_result", "tool_use_id": tb.id, "content": result})

                # Get final response
                messages2 = [{"role": m["role"] if m["role"] != "system" else "user", "content": m["content"]} for m in messages[1:]]
                messages2.append({"role": "assistant", "content": response.content})
                messages2.append({"role": "user", "content": tool_results})

                response2 = client.messages.create(
                    model="claude-sonnet-4-20250514",
                    max_tokens=1024,
                    system=system_prompt,
                    messages=messages2,
                )
                text_content = "".join(b.text for b in response2.content if hasattr(b, "text"))
                return {"reply": text_content, "tool_calls": tool_calls_made}

            text_content = "".join(b.text for b in response.content if hasattr(b, "text"))
            return {"reply": text_content, "tool_calls": []}
        except Exception as e:
            pass  # Fall through to heuristic

    # Heuristic fallback (no API key)
    msg_lower = req.message.lower()
    reply = ""

    # Try to understand intent and call tools
    if any(w in msg_lower for w in ["usage", "how much", "spending", "cost"]):
        dept = None
        for d in ["platform", "product", "design", "backend", "ml", "infra", "frontend", "ops"]:
            if d in msg_lower:
                dept = d.capitalize()
                break
        if dept:
            result = json.loads(tools.get_department_usage(dept))
            tool_calls_made.append({"tool": "get_department_usage", "params": {"department": dept}})
            reply = f"**{dept} Department Usage:**\n- Requests: {result.get('requests', 0)}\n- Tokens: {result.get('total_tokens', 0):,}\n- Errors: {result.get('total_errors', 0)}\n- Cost: ${result.get('cost_usd', 0):.4f}"
        else:
            reply = "Which department? Available: Platform, Product, Design, Backend, ML, Infra, Frontend, Ops"

    elif any(w in msg_lower for w in ["anomal", "issue", "problem", "error", "alert"]):
        result = json.loads(tools.get_anomalies())
        tool_calls_made.append({"tool": "get_anomalies", "params": {}})
        anomalies = result.get("anomalies", [])
        if anomalies:
            reply = f"**Found {len(anomalies)} anomalies:**\n" + "\n".join(f"- {a['message']}" for a in anomalies[:5])
        else:
            reply = "No anomalies detected. The system is running smoothly."

    elif any(w in msg_lower for w in ["agent", "performance", "latency"]):
        agent = None
        for a in ["router", "support", "billing", "search", "memory"]:
            if a in msg_lower:
                agent = f"{a.capitalize()}Agent"
                break
        if agent:
            result = json.loads(tools.query_agent_performance(agent))
            tool_calls_made.append({"tool": "query_agent_performance", "params": {"agent_name": agent}})
            if result.get("current"):
                c = result["current"]
                reply = f"**{agent} Performance:**\n- Avg Latency: {c.get('avg_latency_ms', 0):.0f}ms\n- Avg Tokens: {c.get('avg_tokens', 0):.0f}\n- Error Rate: {c.get('error_rate', 0):.1f}%\n- Efficiency: {c.get('efficiency_score', 0):.2f}"
            else:
                reply = f"No data for {agent} yet. Run a simulation first."
        else:
            reply = "Which agent? Available: RouterAgent, SupportAgent, BillingAgent, SearchAgent, MemoryAgent"

    elif any(w in msg_lower for w in ["tip", "optimize", "save", "reduce", "advice"]):
        dept = None
        for d in ["platform", "product", "design", "backend", "ml", "infra", "frontend", "ops"]:
            if d in msg_lower:
                dept = d.capitalize()
                break
        if dept:
            result = json.loads(tools.get_optimization_tips(dept))
            tool_calls_made.append({"tool": "get_optimization_tips", "params": {"department": dept}})
            tips = result.get("tips", [])
            reply = f"**Optimization Tips for {dept}:**\n" + "\n".join(f"- {t}" for t in tips)
        else:
            reply = "Which department do you want tips for? Available: Platform, Product, Design, Backend, ML, Infra, Frontend, Ops"

    elif any(w in msg_lower for w in ["forecast", "predict", "project", "future"]):
        dept = None
        for d in ["platform", "product", "design", "backend", "ml", "infra", "frontend", "ops"]:
            if d in msg_lower:
                dept = d.capitalize()
                break
        if dept:
            result = json.loads(tools.get_cost_forecast(dept, 30))
            tool_calls_made.append({"tool": "get_cost_forecast", "params": {"department": dept, "days_ahead": 30}})
            reply = f"**30-Day Forecast for {dept}:**\n- Current Spend: ${result.get('current_spend', 0):.4f}\n- Projected 30d: ${result.get('projected_30d', 0):.4f}\n- Daily Rate: ${result.get('daily_rate', 0):.6f}\n- Confidence: {result.get('confidence', 'N/A')}"
        else:
            reply = "Which department? Available: Platform, Product, Design, Backend, ML, Infra, Frontend, Ops"

    elif any(w in msg_lower for w in ["hi", "hello", "hey", "help"]):
        reply = """**Welcome to Agent Observatory AI!** I can help you with:

- **Usage**: "How much is Platform spending?"
- **Anomalies**: "Are there any issues?"
- **Performance**: "How is the SupportAgent doing?"
- **Forecasts**: "Predict costs for Backend"
- **Tips**: "How can ML reduce costs?"

Just ask naturally!"""

    else:
        reply = """I can help you analyze your agent system. Try asking:
- "What's the usage for Platform department?"
- "Show me any anomalies"
- "How is the SupportAgent performing?"
- "Give me optimization tips for Backend"
- "Forecast costs for ML department\""""

    return {"reply": reply, "tool_calls": tool_calls_made}


# ---------------------------------------------------------------------------
# Routes — Demo App (Customer Support Interface)
# ---------------------------------------------------------------------------
class DemoMessageRequest(BaseModel):
    message: str
    department: str = "Platform"
    user_name: str = "Demo User"


@app.post("/api/demo-app/message")
async def demo_app_message(req: DemoMessageRequest):
    """Process a single message from the demo app and return agent response."""
    # Find or create a demo user for this department
    demo_user = next(
        (u for u in SAMPLE_USERS if u["department"] == req.department),
        SAMPLE_USERS[0]  # Fallback to first user
    )

    # Initialize agents
    memory = MemoryAgent()
    search = SearchAgent()
    support = SupportAgent(memory=memory, search=search)
    billing = BillingAgent(memory=memory)
    router = RouterAgent(support=support, billing=billing, search=search)

    try:
        # Route the message
        result = await router.route(req.message)
        result.user_id = demo_user["id"]
        result.request_id = str(uuid.uuid4())[:8]
        result.timestamp = time.time()

        # Broadcast trace
        await ws_manager.broadcast("trace", {
            "index": len(store.all_results),
            "request_id": result.request_id,
            "agent": result.agent,
            "action": result.action,
            "latency_ms": round(result.latency_ms, 2),
            "tokens": result.tokens_used,
            "error": result.error,
            "user_id": result.user_id,
            "timestamp": result.timestamp,
        })

        # Store the result
        store.all_results.append(result)
        store._update_dept_spend([result])

        # Check for budget alerts
        budget_alerts = store.check_budget_alerts()
        for alert in budget_alerts:
            await ws_manager.broadcast("budget_alert", alert)

        # Analyze for anomalies
        new_anomalies = anomaly_detector.ingest([result])
        for anomaly in new_anomalies:
            await ws_manager.broadcast("anomaly", anomaly)

        # Return the result with the actual agent response
        return {
            "success": True,
            "agent": result.agent,
            "action": result.action,
            "output": result.output,  # The actual helpful response from the agent
            "latency_ms": round(result.latency_ms, 2),
            "tokens": result.tokens_used,
            "error": result.error,
            "request_id": result.request_id,
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
        }


# ---------------------------------------------------------------------------
# Routes — Demo Mode
# ---------------------------------------------------------------------------
@app.post("/api/demo/start")
async def start_demo(mode: str = "normal"):
    """Start continuous traffic generation."""
    if mode not in ["light", "normal", "peak"]:
        return {"error": "Invalid mode. Must be: light, normal, or peak"}
    await traffic_generator.start(mode)
    return {"status": "running", "mode": mode}


@app.post("/api/demo/stop")
async def stop_demo():
    """Stop traffic generation."""
    await traffic_generator.stop()
    return {"status": "stopped"}


@app.get("/api/demo/status")
async def get_demo_status():
    """Get current demo state."""
    return traffic_generator.get_status()


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@app.get("/health")
async def health():
    return {
        "status": "ok",
        "snapshots": len(store.snapshots),
        "total_results": len(store.all_results),
        "anomalies": len(anomaly_detector.anomalies),
        "active_budgets": len(store.budgets),
        "demo_mode": traffic_generator.mode,
        "demo_running": traffic_generator.running,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
