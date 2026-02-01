from __future__ import annotations

import asyncio
import random
import time
from dataclasses import dataclass, field


@dataclass
class AgentResult:
    agent: str
    action: str
    output: str
    latency_ms: float
    tokens_used: int
    error: str | None = None
    sub_calls: list[AgentResult] = field(default_factory=list)
    user_id: str | None = None
    request_id: str = field(default_factory=lambda: "")
    timestamp: float = field(default_factory=lambda: time.time())


async def simulate_latency(base_ms: float, jitter_ms: float = 50.0) -> float:
    """Sleep to simulate real work. Returns actual elapsed ms."""
    delay = max(0.01, (base_ms + random.uniform(-jitter_ms, jitter_ms)) / 1000)
    start = time.perf_counter()
    await asyncio.sleep(delay)
    return (time.perf_counter() - start) * 1000


def simulate_tokens(base: int, variance: int = 40) -> int:
    return max(1, base + random.randint(-variance, variance))


def maybe_error(rate: float = 0.05) -> str | None:
    """Return an error string with the given probability."""
    if random.random() < rate:
        return random.choice([
            "TimeoutError: upstream did not respond",
            "RateLimitError: 429 too many requests",
            "ValueError: malformed payload",
            "ConnectionError: DNS resolution failed",
        ])
    return None
