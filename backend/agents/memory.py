from __future__ import annotations

import random

import weave

from .base import AgentResult, maybe_error, simulate_latency, simulate_tokens


class MemoryAgent:
    """Simulates a vector-store / memory retrieval agent."""

    name = "MemoryAgent"

    @weave.op()
    async def recall(self, query: str) -> AgentResult:
        latency = await simulate_latency(base_ms=320, jitter_ms=120)
        tokens = simulate_tokens(base=180, variance=60)
        error = maybe_error(rate=0.04)

        memories = [
            f"Previous ticket about '{query}' resolved on 2024-11-03",
            f"User preference: prefers email over chat",
            f"Account note: enterprise tier, priority support",
        ]

        return AgentResult(
            agent=self.name,
            action="recall",
            output=random.choice(memories) if not error else "",
            latency_ms=round(latency, 2),
            tokens_used=tokens,
            error=error,
        )

    @weave.op()
    async def store(self, key: str, value: str) -> AgentResult:
        latency = await simulate_latency(base_ms=150, jitter_ms=40)
        tokens = simulate_tokens(base=60, variance=20)
        error = maybe_error(rate=0.02)

        return AgentResult(
            agent=self.name,
            action="store",
            output=f"Stored '{key}'" if not error else "",
            latency_ms=round(latency, 2),
            tokens_used=tokens,
            error=error,
        )
