from __future__ import annotations

import random

import weave

from .base import AgentResult, maybe_error, simulate_latency, simulate_tokens


class SearchAgent:
    """Simulates a web / knowledge-base search agent."""

    name = "SearchAgent"

    @weave.op()
    async def search(self, query: str) -> AgentResult:
        latency = await simulate_latency(base_ms=450, jitter_ms=150)
        tokens = simulate_tokens(base=300, variance=80)
        error = maybe_error(rate=0.07)

        results = [
            f"KB article: How to reset password (relevance 0.94)",
            f"FAQ: Billing cycle explained (relevance 0.88)",
            f"Doc: API rate limits and quotas (relevance 0.91)",
            f"Guide: Setting up SSO integration (relevance 0.85)",
        ]

        return AgentResult(
            agent=self.name,
            action="search",
            output=random.choice(results) if not error else "",
            latency_ms=round(latency, 2),
            tokens_used=tokens,
            error=error,
        )

    @weave.op()
    async def search_with_rerank(self, query: str) -> AgentResult:
        """Search then rerank — double the cost."""
        search_result = await self.search(query)

        latency = await simulate_latency(base_ms=200, jitter_ms=60)
        tokens = simulate_tokens(base=150, variance=40)

        return AgentResult(
            agent=self.name,
            action="search_with_rerank",
            output=f"Reranked: {search_result.output}",
            latency_ms=round(search_result.latency_ms + latency, 2),
            tokens_used=search_result.tokens_used + tokens,
            error=search_result.error,
            sub_calls=[search_result],
        )
