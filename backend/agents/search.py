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

        # Generate contextual search results based on query
        query_lower = query.lower()

        if "api" in query_lower or "rate" in query_lower or "limit" in query_lower:
            output = "🔍 Search Results (3 matches found):\n\n1. **API Rate Limits** (relevance: 0.96)\n   Your tier allows 1,000 requests/hour. Upgrade to Pro for 10,000/hour.\n   📄 /docs/api/rate-limits\n\n2. **API Authentication Guide** (relevance: 0.89)\n   Learn how to authenticate API requests with Bearer tokens.\n   📄 /docs/api/authentication\n\n3. **API Best Practices** (relevance: 0.84)\n   Tips for efficient API usage and caching strategies.\n   📄 /docs/api/best-practices"
        elif "password" in query_lower or "reset" in query_lower or "login" in query_lower:
            output = "🔍 Search Results (2 matches found):\n\n1. **Password Reset Guide** (relevance: 0.98)\n   Step-by-step instructions for resetting your password.\n   📄 /docs/account/password-reset\n\n2. **Account Security Settings** (relevance: 0.87)\n   Learn how to enable 2FA and manage security preferences.\n   📄 /docs/account/security"
        elif "billing" in query_lower or "payment" in query_lower or "invoice" in query_lower:
            output = "🔍 Search Results (4 matches found):\n\n1. **Billing FAQ** (relevance: 0.93)\n   Common questions about billing cycles and payments.\n   📄 /docs/billing/faq\n\n2. **Invoice Management** (relevance: 0.88)\n   How to download and manage your invoices.\n   📄 /docs/billing/invoices\n\n3. **Payment Methods** (relevance: 0.85)\n   Accepted payment methods and how to update them.\n   📄 /docs/billing/payment-methods"
        else:
            # Generic search results
            results = [
                f"🔍 Search Results (5 matches found):\n\n1. **Getting Started Guide** (relevance: 0.92)\n   Complete onboarding guide for new users.\n   📄 /docs/getting-started\n\n2. **FAQ** (relevance: 0.87)\n   Frequently asked questions and answers.\n   📄 /docs/faq\n\n3. **Troubleshooting Common Issues** (relevance: 0.84)\n   Solutions to common problems.\n   📄 /docs/troubleshooting",
                f"🔍 Search Results (3 matches found):\n\n1. **Integration Guide** (relevance: 0.94)\n   How to integrate with third-party services.\n   📄 /docs/integrations/overview\n\n2. **Webhook Documentation** (relevance: 0.89)\n   Set up webhooks for real-time events.\n   📄 /docs/integrations/webhooks\n\n3. **SSO Configuration** (relevance: 0.82)\n   Enterprise SSO setup instructions.\n   📄 /docs/integrations/sso",
            ]
            output = random.choice(results)

        return AgentResult(
            agent=self.name,
            action="search",
            output=output if not error else "",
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

        # Add reranking context
        reranked_output = f"✨ Re-ranked for better relevance:\n\n{search_result.output}\n\n💡 Tip: Results are sorted by semantic similarity to your query."

        return AgentResult(
            agent=self.name,
            action="search_with_rerank",
            output=reranked_output if not search_result.error else search_result.output,
            latency_ms=round(search_result.latency_ms + latency, 2),
            tokens_used=search_result.tokens_used + tokens,
            error=search_result.error,
            sub_calls=[search_result],
        )
