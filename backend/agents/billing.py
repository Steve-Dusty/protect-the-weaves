from __future__ import annotations

import random

import weave

from .base import AgentResult, maybe_error, simulate_latency, simulate_tokens
from .memory import MemoryAgent


class BillingAgent:
    """Handles billing inquiries — looks up account data via Memory."""

    name = "BillingAgent"

    def __init__(self, memory: MemoryAgent) -> None:
        self.memory = memory

    @weave.op()
    async def check_balance(self, account_id: str) -> AgentResult:
        mem = await self.memory.recall(f"balance:{account_id}")

        latency = await simulate_latency(base_ms=180, jitter_ms=50)
        tokens = simulate_tokens(base=120, variance=30)
        error = maybe_error(rate=0.03)

        balance = random.choice(["$142.50", "$0.00", "$1,287.33", "$49.99"])
        output = f"💳 Account Balance for {account_id}:\n\nCurrent Balance: {balance}\nLast Updated: Just now\nPayment Status: Active\n\nYour next billing date is in 15 days. Need to update your payment method or have questions about charges? Let me know!"

        return AgentResult(
            agent=self.name,
            action="check_balance",
            output=output if not error else "",
            latency_ms=round(latency + mem.latency_ms, 2),
            tokens_used=tokens + mem.tokens_used,
            error=error,
            sub_calls=[mem],
        )

    @weave.op()
    async def process_refund(self, account_id: str, amount: str) -> AgentResult:
        mem = await self.memory.recall(f"refund:{account_id}")

        latency = await simulate_latency(base_ms=350, jitter_ms=100)
        tokens = simulate_tokens(base=200, variance=50)
        error = maybe_error(rate=0.06)

        store = await self.memory.store(
            key=f"refund:{account_id}",
            value=f"refunded {amount}",
        )

        output = f"✅ Refund Processed Successfully!\n\nAmount: {amount}\nAccount: {account_id}\nProcessing Time: 3-5 business days\nRefund ID: REF-{random.randint(10000, 99999)}\n\nThe funds will be returned to your original payment method. You'll receive a confirmation email shortly with tracking details. If you have any questions, feel free to reach out!"

        return AgentResult(
            agent=self.name,
            action="process_refund",
            output=output if not error else "",
            latency_ms=round(latency + mem.latency_ms + store.latency_ms, 2),
            tokens_used=tokens + mem.tokens_used + store.tokens_used,
            error=error,
            sub_calls=[mem, store],
        )
