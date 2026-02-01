"""Raw tool implementations used by both MCP server and REST API."""

from __future__ import annotations

import json
from typing import Any

# These will be set by main.py at startup
_store = None
_sample_users: list[dict] = []
_anomaly_detector = None
_forecaster = None
_benchmarker = None
_report_builder = None


def init_tools(store, sample_users, anomaly_detector, forecaster, benchmarker, report_builder):
    global _store, _sample_users, _anomaly_detector, _forecaster, _benchmarker, _report_builder
    _store = store
    _sample_users = sample_users
    _anomaly_detector = anomaly_detector
    _forecaster = forecaster
    _benchmarker = benchmarker
    _report_builder = report_builder


def get_department_usage(department: str) -> str:
    """Get token/cost/request summary for a department."""
    if not _store:
        return json.dumps({"error": "Store not initialized"})

    dept_results = []
    for r in _store.all_results:
        uid = r.user_id or "unknown"
        profile = next((u for u in _sample_users if u["id"] == uid), None)
        if profile and profile["department"] == department:
            dept_results.append(r)

    if not dept_results:
        return json.dumps({"department": department, "message": "No data found"})

    total_tokens = sum(r.tokens_used for r in dept_results)
    total_errors = sum(1 for r in dept_results if r.error)
    avg_lat = sum(r.latency_ms for r in dept_results) / len(dept_results)

    return json.dumps({
        "department": department,
        "requests": len(dept_results),
        "total_tokens": total_tokens,
        "total_errors": total_errors,
        "avg_latency_ms": round(avg_lat, 2),
        "cost_usd": round(total_tokens * 0.00003, 6),
    })


def get_department_agents(department: str) -> str:
    """Get per-agent breakdown for a department."""
    if not _store:
        return json.dumps({"error": "Store not initialized"})

    agent_stats: dict[str, dict] = {}
    for r in _store.all_results:
        uid = r.user_id or "unknown"
        profile = next((u for u in _sample_users if u["id"] == uid), None)
        if not profile or profile["department"] != department:
            continue
        if r.agent not in agent_stats:
            agent_stats[r.agent] = {"calls": 0, "tokens": 0, "errors": 0, "latency_sum": 0}
        agent_stats[r.agent]["calls"] += 1
        agent_stats[r.agent]["tokens"] += r.tokens_used
        agent_stats[r.agent]["latency_sum"] += r.latency_ms
        if r.error:
            agent_stats[r.agent]["errors"] += 1

    breakdown = [
        {
            "agent": a,
            "calls": s["calls"],
            "tokens": s["tokens"],
            "errors": s["errors"],
            "avg_latency_ms": round(s["latency_sum"] / s["calls"], 2),
        }
        for a, s in sorted(agent_stats.items(), key=lambda x: x[1]["tokens"], reverse=True)
    ]
    return json.dumps({"department": department, "agents": breakdown})


def set_budget_limit(department: str, monthly_budget_usd: float) -> str:
    """Set a monthly budget limit for a department. Alerts fire at 80% and 100%."""
    if not _store:
        return json.dumps({"error": "Store not initialized"})
    budget = _store.set_budget(department, monthly_budget_usd)
    return json.dumps({
        "department": department,
        "monthly_budget_usd": budget.monthly_budget_usd,
        "current_spend_usd": round(budget.current_spend_usd, 6),
        "status": "Budget set successfully",
    })


def get_optimization_tips(department: str) -> str:
    """Get AI-powered cost reduction advice for a department."""
    if not _store:
        return json.dumps({"error": "Store not initialized"})

    tips = []
    dept_results = [
        r for r in _store.all_results
        if any(
            u["department"] == department
            for u in _sample_users
            if u["id"] == r.user_id
        )
    ]

    if not dept_results:
        return json.dumps({"department": department, "tips": ["No data available yet. Run a simulation first."]})

    # Analyze patterns
    agent_tokens: dict[str, int] = {}
    agent_errors: dict[str, int] = {}
    for r in dept_results:
        agent_tokens[r.agent] = agent_tokens.get(r.agent, 0) + r.tokens_used
        if r.error:
            agent_errors[r.agent] = agent_errors.get(r.agent, 0) + 1

    if agent_tokens:
        top_agent = max(agent_tokens, key=agent_tokens.get)  # type: ignore
        tips.append(f"Highest token consumer: {top_agent} ({agent_tokens[top_agent]} tokens). Consider caching frequent queries.")

    if agent_errors:
        error_agent = max(agent_errors, key=agent_errors.get)  # type: ignore
        tips.append(f"{error_agent} has {agent_errors[error_agent]} errors. Retry logic could reduce wasted tokens.")

    total_tokens = sum(r.tokens_used for r in dept_results)
    if total_tokens > 5000:
        tips.append("Consider implementing prompt compression to reduce token usage by 20-30%.")

    tips.append("Batch similar requests together to reduce per-request overhead.")
    tips.append("Use agent result caching for repeated queries within 5-minute windows.")

    return json.dumps({"department": department, "tips": tips})


def query_agent_performance(agent_name: str) -> str:
    """Get detailed performance metrics for a specific agent."""
    if not _benchmarker:
        return json.dumps({"error": "Benchmarker not initialized"})
    detail = _benchmarker.get_agent_detail(agent_name)
    return json.dumps(detail)


def get_anomalies(department: str | None = None, severity: str | None = None) -> str:
    """Get recent anomaly events, optionally filtered by department and severity."""
    if not _anomaly_detector:
        return json.dumps({"error": "Anomaly detector not initialized"})
    anomalies = _anomaly_detector.get_anomalies(department=department, severity=severity)
    return json.dumps({"anomalies": anomalies, "count": len(anomalies)})


def get_cost_forecast(department: str, days_ahead: int = 30) -> str:
    """Project future costs for a department."""
    if not _forecaster:
        return json.dumps({"error": "Forecaster not initialized"})
    budget_info = _store.budgets.get(department) if _store else None
    budget = budget_info.monthly_budget_usd if budget_info else None
    forecast = _forecaster.forecast(department, days_ahead, budget)
    return json.dumps(forecast)


def export_report(department: str, format: str = "markdown") -> str:
    """Generate a department report in markdown, csv, or json format."""
    if not _report_builder or not _store:
        return json.dumps({"error": "Report builder not initialized"})
    report = _report_builder.build_department_report(
        department, _store.all_results, _sample_users, format
    )
    if isinstance(report, dict):
        return json.dumps(report)
    return report
