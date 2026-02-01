"""FastMCP server with 8 tools, 4 resources, 3 prompts for department self-service."""

from __future__ import annotations

import json

from fastmcp import FastMCP

import tools

mcp = FastMCP("Agent Observatory")


# ─── Tools (8) ───────────────────────────────────────────────────────────────


@mcp.tool()
def get_department_usage(department: str) -> str:
    """Get token/cost/request summary for a department."""
    return tools.get_department_usage(department)


@mcp.tool()
def get_department_agents(department: str) -> str:
    """Get per-agent breakdown for a department."""
    return tools.get_department_agents(department)


@mcp.tool()
def set_budget_limit(department: str, monthly_budget_usd: float) -> str:
    """Set a monthly budget limit for a department. Alerts fire at 80% and 100%."""
    return tools.set_budget_limit(department, monthly_budget_usd)


@mcp.tool()
def get_optimization_tips(department: str) -> str:
    """Get AI-powered cost reduction advice for a department."""
    return tools.get_optimization_tips(department)


@mcp.tool()
def query_agent_performance(agent_name: str) -> str:
    """Get detailed performance metrics for a specific agent."""
    return tools.query_agent_performance(agent_name)


@mcp.tool()
def get_anomalies(department: str | None = None, severity: str | None = None) -> str:
    """Get recent anomaly events, optionally filtered by department and severity."""
    return tools.get_anomalies(department, severity)


@mcp.tool()
def get_cost_forecast(department: str, days_ahead: int = 30) -> str:
    """Project future costs for a department."""
    return tools.get_cost_forecast(department, days_ahead)


@mcp.tool()
def export_report(department: str, format: str = "markdown") -> str:
    """Generate a department report in markdown, csv, or json format."""
    return tools.export_report(department, format)


# ─── Resources (4) ───────────────────────────────────────────────────────────


@mcp.resource("observatory://system/health")
def system_health() -> str:
    """System health summary."""
    return tools.get_anomalies()


@mcp.resource("observatory://departments/{dept}/dashboard")
def department_dashboard(dept: str) -> str:
    """Full department dashboard data."""
    usage = json.loads(tools.get_department_usage(dept))
    agents = json.loads(tools.get_department_agents(dept))
    return json.dumps({"usage": usage, "agents": agents})


@mcp.resource("observatory://agents/{name}/metrics")
def agent_metrics(name: str) -> str:
    """Agent-specific metrics."""
    return tools.query_agent_performance(name)


@mcp.resource("observatory://budgets")
def all_budgets() -> str:
    """All budget configurations."""
    return json.dumps({"budgets": []})


# ─── Prompts (3) ─────────────────────────────────────────────────────────────


@mcp.prompt()
def department_review(department: str) -> str:
    """Review and optimize a department's agent usage."""
    usage = tools.get_department_usage(department)
    agents = tools.get_department_agents(department)
    tips = tools.get_optimization_tips(department)
    return (
        f"Please review the following department data and provide optimization recommendations.\n\n"
        f"## Department Usage\n{usage}\n\n"
        f"## Agent Breakdown\n{agents}\n\n"
        f"## Current Tips\n{tips}\n\n"
        f"Analyze the data and suggest specific, actionable improvements for the {department} department."
    )


@mcp.prompt()
def budget_planning(department: str) -> str:
    """Help plan budgets based on forecast data."""
    forecast = tools.get_cost_forecast(department, 30)
    usage = tools.get_department_usage(department)
    return (
        f"Help plan the monthly budget for the {department} department.\n\n"
        f"## Current Usage\n{usage}\n\n"
        f"## 30-Day Forecast\n{forecast}\n\n"
        f"Based on this data, recommend a monthly budget and explain your reasoning."
    )


@mcp.prompt()
def incident_analysis(anomaly_id: str) -> str:
    """Analyze a specific anomaly event."""
    anomalies_data = json.loads(tools.get_anomalies())
    anomaly = next(
        (a for a in anomalies_data.get("anomalies", []) if a.get("id") == anomaly_id),
        None,
    )
    if not anomaly:
        return f"Anomaly {anomaly_id} not found. Available anomalies:\n{json.dumps(anomalies_data, indent=2)}"
    return (
        f"Analyze this anomaly event and suggest remediation steps.\n\n"
        f"## Anomaly Details\n{json.dumps(anomaly, indent=2)}\n\n"
        f"Explain what likely caused this anomaly and recommend specific fixes."
    )


if __name__ == "__main__":
    mcp.run()
