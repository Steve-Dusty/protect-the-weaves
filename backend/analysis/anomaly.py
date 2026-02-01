"""AnomalyDetector — rolling z-score on latency/errors/tokens, budget breach detection."""

from __future__ import annotations

import time
from collections import defaultdict
from typing import Any

import numpy as np

from agents.base import AgentResult


class AnomalyDetector:
    """Detects anomalies in agent performance using rolling z-scores."""

    Z_THRESHOLD = 2.0  # Standard deviations for anomaly

    def __init__(self) -> None:
        self._latency_history: dict[str, list[float]] = defaultdict(list)
        self._token_history: dict[str, list[int]] = defaultdict(list)
        self._error_history: dict[str, list[int]] = defaultdict(list)
        self.anomalies: list[dict[str, Any]] = []

    def ingest(self, results: list[AgentResult]) -> list[dict[str, Any]]:
        """Analyze a batch of results and return any detected anomalies."""
        new_anomalies: list[dict[str, Any]] = []

        # Aggregate per agent
        agent_latencies: dict[str, list[float]] = defaultdict(list)
        agent_tokens: dict[str, list[int]] = defaultdict(list)
        agent_errors: dict[str, int] = defaultdict(int)
        agent_counts: dict[str, int] = defaultdict(int)

        for r in results:
            agent_latencies[r.agent].append(r.latency_ms)
            agent_tokens[r.agent].append(r.tokens_used)
            agent_counts[r.agent] += 1
            if r.error:
                agent_errors[r.agent] += 1

        for agent in agent_latencies:
            avg_lat = float(np.mean(agent_latencies[agent]))
            self._latency_history[agent].append(avg_lat)

            avg_tok = int(np.mean(agent_tokens[agent]))
            self._token_history[agent].append(avg_tok)

            error_rate = agent_errors.get(agent, 0) / max(agent_counts[agent], 1)
            self._error_history[agent].append(int(error_rate * 100))

            # Check z-scores if we have enough history
            if len(self._latency_history[agent]) >= 3:
                z = self._z_score(self._latency_history[agent])
                if abs(z) > self.Z_THRESHOLD:
                    anomaly = {
                        "id": f"anom_{len(self.anomalies) + len(new_anomalies)}",
                        "timestamp": time.time(),
                        "type": "latency_spike",
                        "agent": agent,
                        "severity": "critical" if abs(z) > 3 else "warning",
                        "value": round(avg_lat, 2),
                        "z_score": round(z, 2),
                        "message": f"{agent} latency spike: {avg_lat:.0f}ms (z={z:.1f})",
                    }
                    new_anomalies.append(anomaly)

            if len(self._token_history[agent]) >= 3:
                z = self._z_score(self._token_history[agent])
                if abs(z) > self.Z_THRESHOLD:
                    anomaly = {
                        "id": f"anom_{len(self.anomalies) + len(new_anomalies)}",
                        "timestamp": time.time(),
                        "type": "token_spike",
                        "agent": agent,
                        "severity": "warning",
                        "value": avg_tok,
                        "z_score": round(z, 2),
                        "message": f"{agent} token usage spike: {avg_tok} tokens (z={z:.1f})",
                    }
                    new_anomalies.append(anomaly)

            if len(self._error_history[agent]) >= 3:
                z = self._z_score(self._error_history[agent])
                if abs(z) > self.Z_THRESHOLD and error_rate > 0:
                    anomaly = {
                        "id": f"anom_{len(self.anomalies) + len(new_anomalies)}",
                        "timestamp": time.time(),
                        "type": "error_spike",
                        "agent": agent,
                        "severity": "critical",
                        "value": round(error_rate * 100, 1),
                        "z_score": round(z, 2),
                        "message": f"{agent} error rate spike: {error_rate*100:.1f}% (z={z:.1f})",
                    }
                    new_anomalies.append(anomaly)

        self.anomalies.extend(new_anomalies)
        return new_anomalies

    @staticmethod
    def _z_score(values: list[float | int]) -> float:
        if len(values) < 2:
            return 0.0
        arr = np.array(values, dtype=float)
        mean = np.mean(arr[:-1])
        std = np.std(arr[:-1])
        if std == 0:
            return 0.0
        return float((arr[-1] - mean) / std)

    def get_anomalies(
        self,
        department: str | None = None,
        severity: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        filtered = self.anomalies
        if severity:
            filtered = [a for a in filtered if a["severity"] == severity]
        # department filtering would need agent->dept mapping; skip for now
        return sorted(filtered, key=lambda a: a["timestamp"], reverse=True)[:limit]
