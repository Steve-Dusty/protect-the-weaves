"""CostForecaster — linear projection of token costs, budget exhaust date estimation."""

from __future__ import annotations

import time
from typing import Any

import numpy as np


class CostForecaster:
    """Projects future token costs using linear regression on historical data."""

    COST_PER_TOKEN = 0.00003

    def __init__(self) -> None:
        self._dept_snapshots: dict[str, list[dict[str, float]]] = {}

    def record_snapshot(self, dept_spend: dict[str, float]) -> None:
        """Record a point-in-time department spend snapshot."""
        ts = time.time()
        for dept, spend in dept_spend.items():
            if dept not in self._dept_snapshots:
                self._dept_snapshots[dept] = []
            self._dept_snapshots[dept].append({"timestamp": ts, "spend": spend})

    def forecast(
        self,
        department: str,
        days_ahead: int = 30,
        budget: float | None = None,
    ) -> dict[str, Any]:
        """Generate cost forecast for a department."""
        snapshots = self._dept_snapshots.get(department, [])

        if len(snapshots) < 2:
            # Not enough data — use simple extrapolation from current spend
            current_spend = snapshots[-1]["spend"] if snapshots else 0.0
            daily_rate = current_spend / max(1, len(snapshots))
            projected = [
                {
                    "day": i,
                    "projected_spend": round(current_spend + daily_rate * i, 6),
                    "lower_bound": round(current_spend + daily_rate * i * 0.7, 6),
                    "upper_bound": round(current_spend + daily_rate * i * 1.3, 6),
                }
                for i in range(days_ahead + 1)
            ]
            return {
                "department": department,
                "current_spend": round(current_spend, 6),
                "daily_rate": round(daily_rate, 6),
                "projected_30d": round(current_spend + daily_rate * 30, 6),
                "confidence": "low",
                "budget_exhaust_date": None,
                "forecast_points": projected,
            }

        # Linear regression
        times = np.array([s["timestamp"] for s in snapshots])
        spends = np.array([s["spend"] for s in snapshots])

        # Normalize time to days from first snapshot
        t0 = times[0]
        days = (times - t0) / 86400.0

        if len(days) >= 2:
            coeffs = np.polyfit(days, spends, 1)
            slope = float(coeffs[0])  # spend per day
            intercept = float(coeffs[1])
        else:
            slope = 0.0
            intercept = float(spends[-1])

        current_day = float((time.time() - t0) / 86400.0)
        current_spend = float(spends[-1])

        projected = []
        for i in range(days_ahead + 1):
            d = current_day + i
            val = slope * d + intercept
            projected.append({
                "day": i,
                "projected_spend": round(max(0, val), 6),
                "lower_bound": round(max(0, val - abs(slope) * 0.3 * i), 6),
                "upper_bound": round(val + abs(slope) * 0.3 * i, 6),
            })

        # Budget exhaust estimation
        exhaust_date = None
        if budget and slope > 0:
            remaining = budget - current_spend
            days_to_exhaust = remaining / slope
            if days_to_exhaust > 0:
                exhaust_date = round(days_to_exhaust, 1)

        return {
            "department": department,
            "current_spend": round(current_spend, 6),
            "daily_rate": round(slope, 6),
            "projected_30d": round(max(0, slope * (current_day + 30) + intercept), 6),
            "confidence": "high" if len(snapshots) >= 5 else "medium",
            "budget_exhaust_date": exhaust_date,
            "forecast_points": projected,
        }

    def get_system_forecast(self, days_ahead: int = 30) -> dict[str, Any]:
        """Aggregate forecast across all departments."""
        all_forecasts = {}
        total_current = 0.0
        total_projected = 0.0

        for dept in self._dept_snapshots:
            f = self.forecast(dept, days_ahead)
            all_forecasts[dept] = f
            total_current += f["current_spend"]
            total_projected += f["projected_30d"]

        return {
            "total_current_spend": round(total_current, 6),
            "total_projected_30d": round(total_projected, 6),
            "by_department": all_forecasts,
        }
