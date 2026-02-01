"""Central ObservabilityStore — snapshot history, budget tracking, pub/sub for WebSocket."""

from __future__ import annotations

import time
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Callable

from agents.base import AgentResult


@dataclass
class DepartmentBudget:
    department: str
    monthly_budget_usd: float
    current_spend_usd: float = 0.0
    alert_thresholds: list[float] = field(default_factory=lambda: [0.8, 1.0])
    alerts_fired: list[float] = field(default_factory=list)


@dataclass
class Snapshot:
    id: str
    timestamp: float
    results: list[AgentResult]
    graph: dict[str, Any]
    summary: dict[str, Any]


class ObservabilityStore:
    """In-memory store for all observability data across simulations."""

    # Cost per token (rough approximation)
    COST_PER_TOKEN = 0.00003

    def __init__(self, sample_users: list[dict] | None = None) -> None:
        self.snapshots: list[Snapshot] = []
        self.all_results: list[AgentResult] = []
        self.latest_graph: dict[str, Any] | None = None
        self.budgets: dict[str, DepartmentBudget] = {}
        self.sample_users: list[dict] = sample_users or []

        # Pub/sub for WebSocket broadcasting
        self._subscribers: list[Callable[[str, dict], Any]] = []

        # Department spend tracking across all snapshots
        self._dept_spend: dict[str, float] = defaultdict(float)

    def subscribe(self, callback: Callable[[str, dict], Any]) -> None:
        self._subscribers.append(callback)

    def unsubscribe(self, callback: Callable[[str, dict], Any]) -> None:
        self._subscribers = [s for s in self._subscribers if s is not callback]

    async def publish(self, event_type: str, data: dict) -> None:
        for cb in self._subscribers:
            try:
                result = cb(event_type, data)
                if hasattr(result, "__await__"):
                    await result
            except Exception:
                pass

    def add_snapshot(
        self, results: list[AgentResult], graph: dict[str, Any]
    ) -> Snapshot:
        errors = sum(1 for r in results if r.error)
        total_tokens = sum(r.tokens_used for r in results)
        avg_lat = (
            round(sum(r.latency_ms for r in results) / len(results), 2)
            if results
            else 0
        )

        snapshot = Snapshot(
            id=str(uuid.uuid4())[:8],
            timestamp=time.time(),
            results=results,
            graph=graph,
            summary={
                "total_requests": len(results),
                "errors": errors,
                "total_tokens": total_tokens,
                "avg_latency_ms": avg_lat,
                "cost_usd": round(total_tokens * self.COST_PER_TOKEN, 6),
            },
        )

        self.snapshots.append(snapshot)
        self.all_results.extend(results)
        self.latest_graph = graph

        # Update department spend
        self._update_dept_spend(results)

        return snapshot

    def _update_dept_spend(self, results: list[AgentResult]) -> None:
        for r in results:
            uid = r.user_id or "unknown"
            profile = next((u for u in self.sample_users if u["id"] == uid), None)
            dept = profile["department"] if profile else "Unknown"
            cost = r.tokens_used * self.COST_PER_TOKEN
            self._dept_spend[dept] += cost

            # Check budget alerts
            if dept in self.budgets:
                budget = self.budgets[dept]
                budget.current_spend_usd = self._dept_spend[dept]

    def get_dept_spend(self, department: str) -> float:
        return self._dept_spend.get(department, 0.0)

    def get_all_dept_spend(self) -> dict[str, float]:
        return dict(self._dept_spend)

    def set_budget(self, department: str, monthly_budget_usd: float) -> DepartmentBudget:
        if department in self.budgets:
            self.budgets[department].monthly_budget_usd = monthly_budget_usd
            self.budgets[department].alerts_fired = []
        else:
            self.budgets[department] = DepartmentBudget(
                department=department,
                monthly_budget_usd=monthly_budget_usd,
                current_spend_usd=self._dept_spend.get(department, 0.0),
            )
        return self.budgets[department]

    def get_budgets(self) -> list[dict[str, Any]]:
        result = []
        for dept, budget in self.budgets.items():
            budget.current_spend_usd = self._dept_spend.get(dept, 0.0)
            pct = (
                (budget.current_spend_usd / budget.monthly_budget_usd * 100)
                if budget.monthly_budget_usd > 0
                else 0
            )
            result.append({
                "department": dept,
                "monthly_budget_usd": budget.monthly_budget_usd,
                "current_spend_usd": round(budget.current_spend_usd, 6),
                "usage_pct": round(pct, 2),
                "status": "critical" if pct >= 100 else "warning" if pct >= 80 else "ok",
            })
        return result

    def check_budget_alerts(self) -> list[dict[str, Any]]:
        alerts = []
        for dept, budget in self.budgets.items():
            budget.current_spend_usd = self._dept_spend.get(dept, 0.0)
            if budget.monthly_budget_usd <= 0:
                continue
            pct = budget.current_spend_usd / budget.monthly_budget_usd
            for threshold in budget.alert_thresholds:
                if pct >= threshold and threshold not in budget.alerts_fired:
                    budget.alerts_fired.append(threshold)
                    alerts.append({
                        "department": dept,
                        "threshold": threshold,
                        "current_pct": round(pct * 100, 2),
                        "spend": round(budget.current_spend_usd, 6),
                        "budget": budget.monthly_budget_usd,
                    })
        return alerts

    def get_snapshot_list(self) -> list[dict[str, Any]]:
        return [
            {
                "id": s.id,
                "timestamp": s.timestamp,
                "summary": s.summary,
            }
            for s in self.snapshots
        ]

    def get_snapshot(self, snapshot_id: str) -> Snapshot | None:
        return next((s for s in self.snapshots if s.id == snapshot_id), None)
