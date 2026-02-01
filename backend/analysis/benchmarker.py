"""AgentBenchmarker — cross-agent efficiency ranking, cross-simulation trends."""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from agents.base import AgentResult


class AgentBenchmarker:
    """Ranks agents by efficiency and tracks trends across simulations."""

    def __init__(self) -> None:
        self._history: list[dict[str, Any]] = []  # per-simulation snapshots

    def ingest(self, results: list[AgentResult]) -> None:
        """Record a simulation's agent metrics for trend tracking."""
        agent_stats: dict[str, dict] = defaultdict(
            lambda: {"latencies": [], "tokens": [], "errors": 0, "calls": 0}
        )

        def _walk(r: AgentResult) -> None:
            s = agent_stats[r.agent]
            s["latencies"].append(r.latency_ms)
            s["tokens"].append(r.tokens_used)
            s["calls"] += 1
            if r.error:
                s["errors"] += 1
            for sub in r.sub_calls:
                _walk(sub)

        for r in results:
            _walk(r)

        snapshot: dict[str, Any] = {}
        for agent, s in agent_stats.items():
            avg_lat = sum(s["latencies"]) / max(len(s["latencies"]), 1)
            avg_tok = sum(s["tokens"]) / max(len(s["tokens"]), 1)
            error_rate = s["errors"] / max(s["calls"], 1)
            # Efficiency score: lower is better (normalized composite)
            efficiency = avg_lat / 1000 + avg_tok / 500 + error_rate * 10
            snapshot[agent] = {
                "avg_latency_ms": round(avg_lat, 2),
                "avg_tokens": round(avg_tok, 1),
                "total_calls": s["calls"],
                "error_rate": round(error_rate * 100, 2),
                "efficiency_score": round(efficiency, 3),
            }

        self._history.append(snapshot)

    def get_rankings(self) -> list[dict[str, Any]]:
        """Return agents ranked by efficiency (best first)."""
        if not self._history:
            return []

        latest = self._history[-1]
        rankings = []
        for agent, stats in sorted(
            latest.items(), key=lambda x: x[1]["efficiency_score"]
        ):
            trend = self._get_trend(agent)
            rankings.append({
                "rank": len(rankings) + 1,
                "agent": agent,
                **stats,
                "trend": trend,
            })
        return rankings

    def _get_trend(self, agent: str) -> str:
        """Determine if an agent is improving, degrading, or stable."""
        scores = [
            h[agent]["efficiency_score"]
            for h in self._history
            if agent in h
        ]
        if len(scores) < 2:
            return "stable"
        recent = scores[-1]
        prev = scores[-2]
        delta = recent - prev
        if delta < -0.1:
            return "improving"
        elif delta > 0.1:
            return "degrading"
        return "stable"

    def get_comparison(self) -> dict[str, Any]:
        """Return comprehensive benchmark comparison data."""
        rankings = self.get_rankings()
        if not rankings:
            return {"rankings": [], "insights": []}

        insights = []
        if rankings:
            best = rankings[0]
            worst = rankings[-1]
            insights.append(
                f"Most efficient: {best['agent']} (score: {best['efficiency_score']})"
            )
            insights.append(
                f"Least efficient: {worst['agent']} (score: {worst['efficiency_score']})"
            )

            # Find degrading agents
            degrading = [r for r in rankings if r["trend"] == "degrading"]
            if degrading:
                names = ", ".join(r["agent"] for r in degrading)
                insights.append(f"Degrading performance: {names}")

            # Find high error rate agents
            high_err = [r for r in rankings if r["error_rate"] > 5]
            if high_err:
                for r in high_err:
                    insights.append(
                        f"{r['agent']} has {r['error_rate']}% error rate — investigate"
                    )

        return {"rankings": rankings, "insights": insights}

    def get_agent_detail(self, agent_name: str) -> dict[str, Any]:
        """Deep dive metrics for a specific agent across all simulations."""
        history_points = []
        for i, snapshot in enumerate(self._history):
            if agent_name in snapshot:
                history_points.append({
                    "simulation": i + 1,
                    **snapshot[agent_name],
                })

        return {
            "agent": agent_name,
            "simulations_seen": len(history_points),
            "history": history_points,
            "current": history_points[-1] if history_points else None,
        }
