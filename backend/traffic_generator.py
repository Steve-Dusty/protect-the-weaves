"""Background traffic generator for demo mode."""

from __future__ import annotations

import asyncio
import random
import time
import uuid
from typing import TYPE_CHECKING, Literal

if TYPE_CHECKING:
    from agents import RouterAgent
    from store import ObservabilityStore
    from websocket_manager import ConnectionManager


class TrafficGenerator:
    """Generates continuous realistic traffic for demo mode."""

    def __init__(
        self,
        router: RouterAgent | None,
        store: ObservabilityStore,
        ws_manager: ConnectionManager,
        sample_users: list[dict],
        sample_messages: dict[str, list[str]],
    ):
        self.router = router
        self.store = store
        self.ws_manager = ws_manager
        self.sample_users = sample_users
        self.sample_messages = sample_messages

        self.mode: Literal["off", "light", "normal", "peak"] = "off"
        self.running = False
        self._task: asyncio.Task | None = None

        # Mode configurations (requests per second)
        self.patterns = {
            "light": {"rate": 0.17, "variance": 0.08},   # 1 req every 6-11s
            "normal": {"rate": 0.42, "variance": 0.17},  # 1 req every 2-6s
            "peak": {"rate": 1.0, "variance": 0.5},      # 1-2 req/sec
        }

        # Stats tracking
        self.stats = {
            "requests_generated": 0,
            "start_time": None,
        }

        # Department weights (sum = 1.0)
        self.dept_weights = {
            "Platform": 0.25,
            "ML": 0.25,
            "Product": 0.15,
            "Backend": 0.10,
            "Design": 0.08,
            "Infra": 0.07,
            "Frontend": 0.05,
            "Ops": 0.05,
        }

        # Message category selection by department
        self.dept_message_profiles = {
            "Platform": {"support_tier2": 0.60, "search": 0.20, "billing": 0.20},
            "Backend": {"support_tier2": 0.60, "search": 0.20, "billing": 0.20},
            "ML": {"support_tier2": 0.60, "search": 0.20, "billing": 0.20},
            "Product": {"support_tier1": 0.40, "search": 0.30, "billing": 0.30},
            "Design": {"support_tier1": 0.50, "search": 0.30, "billing": 0.20},
            "Frontend": {"support_tier1": 0.50, "search": 0.30, "billing": 0.20},
            "Ops": {"support_tier1": 0.30, "support_tier2": 0.20, "billing": 0.50},
            "Infra": {"support_tier2": 0.40, "search": 0.40, "billing": 0.20},
        }

    async def start(self, mode: Literal["light", "normal", "peak"]) -> None:
        """Start traffic generation in specified mode."""
        if mode not in self.patterns:
            raise ValueError(f"Invalid mode: {mode}")

        # Stop existing task if running
        await self.stop()

        self.mode = mode
        self.running = True
        self.stats["start_time"] = time.time()
        self.stats["requests_generated"] = 0

        print(f"[TrafficGenerator] Starting in {mode} mode")

    async def stop(self) -> None:
        """Stop traffic generation."""
        if self.running:
            print("[TrafficGenerator] Stopping")
            self.running = False
            if self._task and not self._task.done():
                self._task.cancel()
                try:
                    await self._task
                except asyncio.CancelledError:
                    pass
            self.mode = "off"

    async def generate_loop(self) -> None:
        """Main async loop - runs continuously in background."""
        while True:
            if not self.running or self.mode == "off" or not self.router:
                await asyncio.sleep(1)
                continue

            try:
                await self._generate_single_request()

                # Calculate delay based on mode
                pattern = self.patterns[self.mode]
                rate = pattern["rate"]
                variance = pattern["variance"]

                # Add randomness to rate
                actual_rate = max(0.05, rate + random.uniform(-variance, variance))
                delay = 1.0 / actual_rate

                await asyncio.sleep(delay)

            except Exception as e:
                print(f"[TrafficGenerator] Error: {e}")
                await asyncio.sleep(1)

    async def _generate_single_request(self) -> None:
        """Generate and route a single request."""
        if not self.router:
            return

        # 1. Pick department (weighted random)
        department = random.choices(
            list(self.dept_weights.keys()),
            weights=list(self.dept_weights.values()),
            k=1
        )[0]

        # 2. Pick user from that department
        dept_users = [u for u in self.sample_users if u["department"] == department]
        if not dept_users:
            return
        user = random.choice(dept_users)

        # 3. Pick message category based on dept profile
        profile = self.dept_message_profiles.get(department, {})
        if not profile:
            return

        categories = list(profile.keys())
        weights = list(profile.values())
        category = random.choices(categories, weights=weights, k=1)[0]

        # 4. Pick random message from category
        messages_in_category = self.sample_messages.get(category, [])
        if not messages_in_category:
            return
        message = random.choice(messages_in_category)

        # 5. Route through agent system
        try:
            result = await self.router.route(message)

            # 6. Assign user_id and metadata
            result.user_id = user["id"]
            result.request_id = str(uuid.uuid4())[:8]
            result.timestamp = time.time()

            # 7. Inject random errors (3-7%)
            if random.random() < 0.05:
                result.error = "Simulated error"

            # 8. Broadcast trace event
            await self.ws_manager.broadcast("trace", {
                "index": self.stats["requests_generated"],
                "request_id": result.request_id,
                "agent": result.agent,
                "action": result.action,
                "latency_ms": round(result.latency_ms, 2),
                "tokens": result.tokens_used,
                "error": result.error,
                "user_id": result.user_id,
                "timestamp": result.timestamp,
            })

            # 9. Update store
            self.store.all_results.append(result)
            self.store._update_dept_spend([result])

            # 10. Rebuild graph periodically for Observatory layers
            if self.stats["requests_generated"] % 5 == 0 and len(self.store.all_results) > 0:
                try:
                    from analysis.graph_builder import build_graph
                    # Build graph from last 100 results
                    recent_results = self.store.all_results[-100:]
                    self.store.latest_graph = build_graph(recent_results)
                except Exception as graph_err:
                    print(f"[TrafficGenerator] Failed to build graph: {graph_err}")

            # 11. Check budget alerts periodically (every 10 requests)
            if self.stats["requests_generated"] % 10 == 0:
                budget_alerts = self.store.check_budget_alerts()
                for alert in budget_alerts:
                    await self.ws_manager.broadcast("budget_alert", alert)

            # 12. Update stats
            self.stats["requests_generated"] += 1

        except Exception as e:
            print(f"[TrafficGenerator] Request routing failed: {e}")

    def get_status(self) -> dict:
        """Get current demo status and stats."""
        uptime = 0
        current_rps = 0.0

        if self.stats["start_time"]:
            uptime = time.time() - self.stats["start_time"]
            if uptime > 0:
                current_rps = self.stats["requests_generated"] / uptime

        return {
            "running": self.running,
            "mode": self.mode,
            "stats": {
                "requests_generated": self.stats["requests_generated"],
                "uptime_seconds": round(uptime, 1),
                "current_rps": round(current_rps, 2),
            },
        }
