from __future__ import annotations

import random

import weave

from .base import AgentResult, maybe_error, simulate_latency, simulate_tokens
from .billing import BillingAgent
from .search import SearchAgent
from .support import SupportAgent


class RouterAgent:
    """Central dispatcher — classifies intent and routes to the right agent."""

    name = "RouterAgent"

    def __init__(
        self,
        support: SupportAgent,
        billing: BillingAgent,
        search: SearchAgent,
    ) -> None:
        self.support = support
        self.billing = billing
        self.search = search

    @weave.op()
    async def classify_intent(self, message: str) -> str:
        """Simulate LLM-based intent classification."""
        await simulate_latency(base_ms=250, jitter_ms=80)
        intents = ["support", "billing", "search", "support", "support"]
        return random.choice(intents)

    @weave.op()
    async def route(self, message: str) -> AgentResult:
        sub_calls: list[AgentResult] = []

        # Step 1: classify
        classify_latency_start = __import__("time").perf_counter()
        intent = await self.classify_intent(message)
        classify_ms = (__import__("time").perf_counter() - classify_latency_start) * 1000
        classify_tokens = simulate_tokens(base=80, variance=20)

        error = maybe_error(rate=0.02)
        if error:
            return AgentResult(
                agent=self.name,
                action="route",
                output="",
                latency_ms=round(classify_ms, 2),
                tokens_used=classify_tokens,
                error=error,
            )

        # Step 2: dispatch
        if intent == "billing":
            account_id = f"ACC-{random.randint(1000, 9999)}"
            if random.random() < 0.4:
                result = await self.billing.process_refund(account_id, "$29.99")
            else:
                result = await self.billing.check_balance(account_id)
            sub_calls.append(result)
        elif intent == "search":
            result = await self.search.search_with_rerank(message)
            sub_calls.append(result)
        else:
            result = await self.support.handle_ticket(message)
            sub_calls.append(result)

        total_latency = classify_ms + sum(s.latency_ms for s in sub_calls)
        total_tokens = classify_tokens + sum(s.tokens_used for s in sub_calls)

        return AgentResult(
            agent=self.name,
            action=f"route→{intent}",
            output=result.output,
            latency_ms=round(total_latency, 2),
            tokens_used=total_tokens,
            error=result.error,
            sub_calls=sub_calls,
        )
