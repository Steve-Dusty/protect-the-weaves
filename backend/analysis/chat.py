from __future__ import annotations

import os
from typing import Any


CHAT_SYSTEM_PROMPT = """You are an expert AI infrastructure engineer embedded inside "Agent DevTools", an observability platform for multi-agent systems.

You have access to the full performance data of the user's agent system including:
- Per-agent latency, token usage, error rates, and call counts
- The call graph (which agents call which)
- Timeline of individual calls

Your job is to answer the user's questions about their system clearly and concisely.
When giving advice, be specific: name the agent, cite the number, suggest the fix.
Keep answers short (2-4 sentences) unless the user asks for detail.
If no system data is available yet, tell the user to run a simulation first.

CURRENT SYSTEM DATA:
{context}"""


def _build_context(graph_data: dict[str, Any] | None) -> str:
    """Build a text summary of the current system state for the LLM."""
    if not graph_data or not graph_data.get("nodes"):
        return "No simulation data available yet. The user needs to run a workload first."

    lines: list[str] = []
    nodes = graph_data["nodes"]
    metrics = graph_data["metrics"]

    lines.append("## Agents")
    for n in nodes:
        if n["id"] == "User":
            continue
        error_rate = (
            round(n["errorCount"] / max(n["callCount"], 1) * 100, 1)
            if n["callCount"] > 0
            else 0
        )
        lines.append(
            f"- {n['id']}: {n['avgLatencyMs']}ms avg latency, "
            f"{n['totalTokens']} tokens, {n['callCount']} calls, "
            f"{error_rate}% error rate"
        )

    lines.append("\n## Call Graph Edges")
    for e in graph_data.get("edges", []):
        lines.append(f"- {e['source']} → {e['target']} (weight: {e['weight']})")

    lines.append("\n## Recent Calls (sample)")
    for entry in metrics.get("timeline", [])[:15]:
        err = f" [ERROR: {entry['error']}]" if entry.get("error") else ""
        lines.append(
            f"  {entry['source']} → {entry['target']} "
            f"({entry['action']}) {entry['latency_ms']}ms, "
            f"{entry['tokens']}tok{err}"
        )

    total_tokens = sum(n["totalTokens"] for n in nodes)
    total_errors = sum(n["errorCount"] for n in nodes)
    lines.append(f"\n## Totals: {total_tokens} tokens, {total_errors} errors")

    return "\n".join(lines)


async def chat_about_system(
    message: str,
    history: list[dict[str, str]],
    graph_data: dict[str, Any] | None,
) -> str:
    """Process a chat message with system context. Uses LLM if available, otherwise heuristic."""
    context = _build_context(graph_data)
    system = CHAT_SYSTEM_PROMPT.format(context=context)

    openai_key = os.getenv("OPENAI_API_KEY")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")

    if openai_key and openai_key != "your_openai_api_key":
        return await _chat_openai(system, message, history, openai_key)
    elif anthropic_key and anthropic_key != "your_anthropic_api_key":
        return await _chat_anthropic(system, message, history, anthropic_key)
    else:
        return _chat_heuristic(message, graph_data)


async def _chat_openai(
    system: str,
    message: str,
    history: list[dict[str, str]],
    api_key: str,
) -> str:
    import openai

    messages = [{"role": "system", "content": system}]
    for h in history[-10:]:
        messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    messages.append({"role": "user", "content": message})

    client = openai.AsyncOpenAI(api_key=api_key)
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=messages,
        temperature=0.3,
        max_tokens=500,
    )
    return resp.choices[0].message.content or "I couldn't generate a response."


async def _chat_anthropic(
    system: str,
    message: str,
    history: list[dict[str, str]],
    api_key: str,
) -> str:
    import anthropic

    messages = []
    for h in history[-10:]:
        messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    messages.append({"role": "user", "content": message})

    client = anthropic.AsyncAnthropic(api_key=api_key)
    resp = await client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=500,
        system=system,
        messages=messages,
    )
    return resp.content[0].text


def _chat_heuristic(message: str, graph_data: dict[str, Any] | None) -> str:
    """Simple keyword-based fallback when no LLM API key is configured."""
    msg = message.lower()

    if not graph_data or not graph_data.get("nodes"):
        return "No simulation data yet. Click **Simulate** to run a workload first, then ask me anything about the results."

    nodes = [n for n in graph_data["nodes"] if n["id"] != "User"]
    if not nodes:
        return "No agent data found in the current simulation."

    by_latency = sorted(nodes, key=lambda n: n["avgLatencyMs"], reverse=True)
    by_tokens = sorted(nodes, key=lambda n: n["totalTokens"], reverse=True)
    error_agents = [n for n in nodes if n["errorCount"] > 0]

    # Match on keywords
    if any(w in msg for w in ["slow", "latency", "bottleneck", "speed", "fast", "time"]):
        worst = by_latency[0]
        return (
            f"**{worst['id']}** is your biggest latency bottleneck at "
            f"**{worst['avgLatencyMs']}ms** average. "
            f"Consider adding a response cache or reducing the context window size. "
            f"If it calls downstream agents sequentially, parallelize those calls."
        )

    if any(w in msg for w in ["token", "cost", "expensive", "usage", "spend"]):
        top = by_tokens[0]
        total = sum(n["totalTokens"] for n in nodes)
        pct = round(top["totalTokens"] / total * 100, 1) if total else 0
        return (
            f"**{top['id']}** consumes **{pct}%** of total tokens "
            f"({top['totalTokens']:,} tokens). "
            f"Try using a smaller model for this agent, or trim the input context."
        )

    if any(w in msg for w in ["error", "fail", "broken", "bug", "crash"]):
        if error_agents:
            lines = []
            for ea in error_agents[:3]:
                rate = round(ea["errorCount"] / max(ea["callCount"], 1) * 100, 1)
                lines.append(f"- **{ea['id']}**: {rate}% error rate ({ea['errorCount']}/{ea['callCount']})")
            return "Agents with errors:\n" + "\n".join(lines) + "\n\nAdd retry logic with exponential backoff and circuit breakers."
        return "No errors detected in the current simulation run."

    if any(w in msg for w in ["memory", "cache", "stor"]):
        mem = next((n for n in nodes if "Memory" in n["id"]), None)
        if mem:
            return (
                f"**{mem['id']}** has **{mem['avgLatencyMs']}ms** avg latency across "
                f"**{mem['callCount']}** calls. If recall latency is high, add an in-memory "
                f"LRU cache for frequently accessed keys."
            )
        return "No MemoryAgent found in the current topology."

    if any(w in msg for w in ["search", "retrieval", "rag", "knowledge"]):
        search = next((n for n in nodes if "Search" in n["id"]), None)
        if search:
            return (
                f"**{search['id']}** averages **{search['avgLatencyMs']}ms** per call. "
                f"If it does search+rerank, consider pre-computing embeddings or "
                f"batching multiple queries into a single request."
            )
        return "No SearchAgent found in the current topology."

    if any(w in msg for w in ["improve", "optimize", "better", "fix", "recommend"]):
        worst = by_latency[0]
        top = by_tokens[0]
        return (
            f"Top priorities: (1) **{worst['id']}** is the latency bottleneck — add caching. "
            f"(2) **{top['id']}** uses the most tokens — switch to a smaller model. "
            f"(3) Parallelize independent sub-calls in RouterAgent."
        )

    # Default: give an overview
    total_tokens = sum(n["totalTokens"] for n in nodes)
    total_errors = sum(n["errorCount"] for n in nodes)
    return (
        f"Current system: **{len(nodes)} agents**, "
        f"**{total_tokens:,}** total tokens, "
        f"**{total_errors}** errors. "
        f"Slowest agent: **{by_latency[0]['id']}** ({by_latency[0]['avgLatencyMs']}ms). "
        f"Ask me about latency, tokens, errors, or specific agents for detailed advice."
    )
