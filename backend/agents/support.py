from __future__ import annotations

import random

import weave

from .base import AgentResult, maybe_error, simulate_latency, simulate_tokens
from .memory import MemoryAgent
from .search import SearchAgent


class SupportAgent:
    """Handles customer support — calls Memory + Search to build context."""

    name = "SupportAgent"

    def __init__(self, memory: MemoryAgent, search: SearchAgent) -> None:
        self.memory = memory
        self.search = search

    @weave.op()
    async def handle_ticket(self, ticket: str) -> AgentResult:
        sub_calls: list[AgentResult] = []

        # Recall past context
        mem_result = await self.memory.recall(ticket)
        sub_calls.append(mem_result)

        # Search knowledge base
        search_result = await self.search.search_with_rerank(ticket)
        sub_calls.append(search_result)

        # "Generate" a response (simulated LLM call)
        latency = await simulate_latency(base_ms=600, jitter_ms=200)
        tokens = simulate_tokens(base=500, variance=120)
        error = maybe_error(rate=0.03)

        responses = [
            "I've found a matching article. Here's how to resolve your issue...",
            "Based on your account history, I recommend the following steps...",
            "This appears to be a known issue. Our team is working on a fix...",
            "I've escalated this to a specialist. You'll hear back within 24h.",
        ]

        total_latency = latency + sum(s.latency_ms for s in sub_calls)
        total_tokens = tokens + sum(s.tokens_used for s in sub_calls)

        # Store interaction in memory
        store_result = await self.memory.store(
            key=f"ticket:{ticket[:30]}",
            value="handled",
        )
        sub_calls.append(store_result)

        return AgentResult(
            agent=self.name,
            action="handle_ticket",
            output=random.choice(responses) if not error else "",
            latency_ms=round(total_latency + store_result.latency_ms, 2),
            tokens_used=total_tokens + store_result.tokens_used,
            error=error,
            sub_calls=sub_calls,
        )
