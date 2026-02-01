"""ReportBuilder — export system/department reports as JSON/CSV/Markdown."""

from __future__ import annotations

import csv
import io
import time
from typing import Any

from agents.base import AgentResult


class ReportBuilder:
    """Generates exportable reports from observability data."""

    COST_PER_TOKEN = 0.00003

    def build_department_report(
        self,
        department: str,
        results: list[AgentResult],
        sample_users: list[dict],
        format: str = "json",
    ) -> dict[str, Any] | str:
        """Build a report for a specific department."""
        # Filter results by department
        dept_results = []
        for r in results:
            uid = r.user_id or "unknown"
            profile = next((u for u in sample_users if u["id"] == uid), None)
            if profile and profile["department"] == department:
                dept_results.append(r)

        if not dept_results:
            empty = {"department": department, "message": "No data available"}
            if format == "json":
                return empty
            elif format == "csv":
                return f"department,message\n{department},No data available"
            else:
                return f"# {department} Report\n\nNo data available."

        # Aggregate stats
        total_requests = len(dept_results)
        total_tokens = sum(r.tokens_used for r in dept_results)
        total_errors = sum(1 for r in dept_results if r.error)
        avg_latency = sum(r.latency_ms for r in dept_results) / total_requests
        total_cost = total_tokens * self.COST_PER_TOKEN

        # Per-agent breakdown
        agent_stats: dict[str, dict] = {}
        for r in dept_results:
            if r.agent not in agent_stats:
                agent_stats[r.agent] = {
                    "calls": 0, "tokens": 0, "errors": 0, "latency_sum": 0.0
                }
            agent_stats[r.agent]["calls"] += 1
            agent_stats[r.agent]["tokens"] += r.tokens_used
            agent_stats[r.agent]["latency_sum"] += r.latency_ms
            if r.error:
                agent_stats[r.agent]["errors"] += 1

        report_data = {
            "department": department,
            "generated_at": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
            "summary": {
                "total_requests": total_requests,
                "total_tokens": total_tokens,
                "total_errors": total_errors,
                "error_rate": round(total_errors / total_requests * 100, 2),
                "avg_latency_ms": round(avg_latency, 2),
                "total_cost_usd": round(total_cost, 6),
            },
            "agent_breakdown": [
                {
                    "agent": agent,
                    "calls": s["calls"],
                    "tokens": s["tokens"],
                    "errors": s["errors"],
                    "avg_latency_ms": round(s["latency_sum"] / s["calls"], 2),
                    "cost_usd": round(s["tokens"] * self.COST_PER_TOKEN, 6),
                }
                for agent, s in sorted(
                    agent_stats.items(), key=lambda x: x[1]["tokens"], reverse=True
                )
            ],
        }

        if format == "json":
            return report_data
        elif format == "csv":
            return self._to_csv(report_data)
        else:
            return self._to_markdown(report_data)

    def build_system_report(
        self,
        results: list[AgentResult],
        sample_users: list[dict],
        format: str = "json",
    ) -> dict[str, Any] | str:
        """Build a system-wide report."""
        total_requests = len(results)
        total_tokens = sum(r.tokens_used for r in results)
        total_errors = sum(1 for r in results if r.error)
        avg_latency = (
            sum(r.latency_ms for r in results) / total_requests
            if total_requests
            else 0
        )

        report_data = {
            "title": "System Observatory Report",
            "generated_at": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
            "summary": {
                "total_requests": total_requests,
                "total_tokens": total_tokens,
                "total_errors": total_errors,
                "error_rate": round(
                    total_errors / max(total_requests, 1) * 100, 2
                ),
                "avg_latency_ms": round(avg_latency, 2),
                "total_cost_usd": round(total_tokens * self.COST_PER_TOKEN, 6),
            },
        }

        if format == "json":
            return report_data
        elif format == "csv":
            return self._to_csv(report_data)
        else:
            return self._to_markdown(report_data)

    @staticmethod
    def _to_csv(data: dict) -> str:
        output = io.StringIO()
        summary = data.get("summary", {})
        writer = csv.writer(output)
        writer.writerow(["metric", "value"])
        for k, v in summary.items():
            writer.writerow([k, v])

        agents = data.get("agent_breakdown", [])
        if agents:
            writer.writerow([])
            writer.writerow(["agent", "calls", "tokens", "errors", "avg_latency_ms", "cost_usd"])
            for a in agents:
                writer.writerow([
                    a["agent"], a["calls"], a["tokens"],
                    a["errors"], a["avg_latency_ms"], a["cost_usd"],
                ])
        return output.getvalue()

    @staticmethod
    def _to_markdown(data: dict) -> str:
        dept = data.get("department", data.get("title", "System"))
        s = data.get("summary", {})
        lines = [
            f"# {dept} Observatory Report",
            f"*Generated: {data.get('generated_at', 'N/A')}*",
            "",
            "## Summary",
            f"| Metric | Value |",
            f"|--------|-------|",
        ]
        for k, v in s.items():
            label = k.replace("_", " ").title()
            lines.append(f"| {label} | {v} |")

        agents = data.get("agent_breakdown", [])
        if agents:
            lines.extend([
                "",
                "## Agent Breakdown",
                "| Agent | Calls | Tokens | Errors | Avg Latency | Cost |",
                "|-------|-------|--------|--------|-------------|------|",
            ])
            for a in agents:
                lines.append(
                    f"| {a['agent']} | {a['calls']} | {a['tokens']} | "
                    f"{a['errors']} | {a['avg_latency_ms']}ms | ${a['cost_usd']} |"
                )

        return "\n".join(lines)
