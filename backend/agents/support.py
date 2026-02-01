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

        # Generate contextual responses based on the ticket
        ticket_lower = ticket.lower()

        if "log" in ticket_lower or "login" in ticket_lower or "access" in ticket_lower:
            response = "I can help you with that! Here are the steps to regain access:\n\n1. Try resetting your password at /reset-password\n2. Clear your browser cache and cookies\n3. If the issue persists, check if your account has been temporarily locked for security reasons\n\nI've also sent a verification email to your registered address. Let me know if you need further assistance!"
        elif "billing" in ticket_lower or "charge" in ticket_lower or "payment" in ticket_lower or "refund" in ticket_lower:
            response = "I've reviewed your billing details. Based on your account history, I can help you with:\n\n• Reviewing recent charges\n• Processing refunds if applicable\n• Updating payment methods\n• Adjusting your subscription plan\n\nYour account is in good standing. Would you like me to investigate a specific charge?"
        elif "api" in ticket_lower or "integration" in ticket_lower or "webhook" in ticket_lower or "docs" in ticket_lower:
            response = "I've found relevant documentation for your question. Here's what you need:\n\n📚 API Documentation: See our complete API reference at /docs/api\n🔑 Authentication: Make sure you're using a valid API key\n⚡ Rate Limits: Your current tier allows 1000 requests/hour\n\nFor webhooks, ensure your endpoint returns a 200 status code. Would you like me to walk you through the integration steps?"
        elif "password" in ticket_lower or "reset" in ticket_lower:
            response = "I'll help you reset your password right away!\n\n1. Click the 'Forgot Password' link on the login page\n2. Enter your email address\n3. Check your inbox for a reset link (valid for 1 hour)\n4. Create a new strong password\n\nIf you don't receive the email within 5 minutes, check your spam folder or let me know and I'll resend it."
        elif "slow" in ticket_lower or "performance" in ticket_lower or "loading" in ticket_lower:
            response = "I understand performance issues can be frustrating. Here's what I've found:\n\n🔍 Diagnostics:\n• Your region: US-East\n• Current load: Normal\n• Recommended action: Clear browser cache\n\nIf the issue persists, try:\n1. Using a different browser\n2. Disabling browser extensions\n3. Checking your internet connection speed\n\nI've also flagged this for our infrastructure team to investigate. Expect improvements within 24 hours."
        else:
            # Generic helpful response
            responses = [
                "I've reviewed your request and found several relevant resources that should help. Based on similar cases, the typical resolution time is under 2 hours. I've opened a ticket (#" + str(random.randint(1000, 9999)) + ") and our team will reach out shortly with next steps. In the meantime, check your email for a detailed guide.",
                "Thank you for reaching out! I've analyzed your issue and here's what I recommend:\n\n1. Review the documentation at /docs/help\n2. Check our status page for any known issues\n3. Try the troubleshooting steps I've sent to your email\n\nIf none of these resolve your issue, I've escalated this to a senior specialist who will contact you within 4 business hours.",
                "I've found a matching solution in our knowledge base! This issue typically occurs when there's a configuration mismatch. I've prepared a step-by-step guide and sent it to your email. The fix usually takes about 5 minutes to implement. Let me know if you need clarification on any of the steps!",
                "Good news! I've identified the cause of your issue. It appears to be related to a recent update we deployed. Our engineering team is aware and has already pushed a fix that's rolling out now. You should see improvements within the next hour. I'll follow up with you to confirm everything is working smoothly.",
            ]
            response = random.choice(responses)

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
            output=response if not error else "",
            latency_ms=round(total_latency + store_result.latency_ms, 2),
            tokens_used=total_tokens + store_result.tokens_used,
            error=error,
            sub_calls=sub_calls,
        )
