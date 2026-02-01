from __future__ import annotations

import json
import os
from typing import Any


async def generate_recommendations(
    graph_data: dict[str, Any],
) -> list[str]:
    """Feed graph metrics into an LLM and return optimization suggestions.

    Falls back to heuristic analysis if no API key is available.
    """
    metrics = graph_data["metrics"]
    nodes = graph_data["nodes"]

    summary = _build_summary(nodes, metrics)

    # Try OpenAI first, then Anthropic, then fall back to heuristics
    openai_key = os.getenv("OPENAI_API_KEY")
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")

    if openai_key and openai_key != "your_openai_api_key":
        return await _call_openai(summary, openai_key)
    elif anthropic_key and anthropic_key != "your_anthropic_api_key":
        return await _call_anthropic(summary, anthropic_key)
    else:
        return _heuristic_recommendations(nodes, metrics)


def _build_summary(nodes: list[dict], metrics: dict) -> str:
    lines = ["## Agent System Performance Summary\n"]

    lines.append("### Agents")
    for n in nodes:
        if n["id"] == "User":
            continue
        lines.append(
            f"- **{n['id']}**: avg latency {n['avgLatencyMs']}ms, "
            f"{n['totalTokens']} tokens, {n['errorCount']} errors, "
            f"{n['callCount']} calls"
        )

    total_tokens = sum(n["totalTokens"] for n in nodes)
    total_errors = sum(n["errorCount"] for n in nodes)

    lines.append(f"\n### Totals")
    lines.append(f"- Total tokens: {total_tokens}")
    lines.append(f"- Total errors: {total_errors}")

    lines.append(f"\n### Call Timeline (sample)")
    for entry in metrics["timeline"][:20]:
        lines.append(
            f"  {entry['source']} → {entry['target']} "
            f"({entry['action']}) {entry['latency_ms']}ms "
            f"{entry['tokens']}tok"
            + (f" ERROR: {entry['error']}" if entry["error"] else "")
        )

    return "\n".join(lines)


SYSTEM_PROMPT = """You are an expert AI systems performance engineer.
Given metrics from a multi-agent system, produce 4-6 specific, actionable
optimization recommendations. Each recommendation should:
1. Name the specific agent or interaction
2. Cite the metric that indicates the problem
3. Suggest a concrete fix
Be direct and quantitative. Return a JSON array of strings.
IMPORTANT: Return ONLY a flat array of strings, like ["rec1", "rec2"].
Do NOT return objects. Each element must be a single string."""


def _normalize_recs(raw: Any) -> list[str]:
    """Ensure we always return a flat list of strings, even if the LLM
    returned objects like {agent, metric, recommendation}."""
    if not isinstance(raw, list):
        return [str(raw)]
    result: list[str] = []
    for item in raw:
        if isinstance(item, str):
            result.append(item)
        elif isinstance(item, dict):
            # Flatten object values into a single recommendation string
            parts = []
            for key in ("agent", "metric", "recommendation", "fix", "suggestion"):
                if key in item:
                    parts.append(str(item[key]))
            if parts:
                result.append(" — ".join(parts))
            else:
                result.append(" — ".join(str(v) for v in item.values()))
        else:
            result.append(str(item))
    return result


def _parse_llm_json(text: str) -> list[str]:
    """Strip code fences, parse JSON, normalize to string list."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1]
    if text.endswith("```"):
        text = text.rsplit("```", 1)[0]
    text = text.strip()
    try:
        parsed = json.loads(text)
        return _normalize_recs(parsed)
    except json.JSONDecodeError:
        return [text]


async def _call_openai(summary: str, api_key: str) -> list[str]:
    import openai

    client = openai.AsyncOpenAI(api_key=api_key)
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": summary},
        ],
        temperature=0.4,
        max_tokens=800,
    )
    text = resp.choices[0].message.content or "[]"
    return _parse_llm_json(text)


async def _call_anthropic(summary: str, api_key: str) -> list[str]:
    import anthropic

    client = anthropic.AsyncAnthropic(api_key=api_key)
    resp = await client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=800,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": summary}],
    )
    text = resp.content[0].text
    return _parse_llm_json(text)


def _heuristic_recommendations(
    nodes: list[dict], metrics: dict
) -> list[str]:
    """Rule-based fallback when no LLM API key is available."""
    recs: list[str] = []

    # Find highest latency agent
    agents = [n for n in nodes if n["id"] != "User"]
    if not agents:
        return ["No agent data available for analysis."]

    by_latency = sorted(agents, key=lambda n: n["avgLatencyMs"], reverse=True)
    worst = by_latency[0]
    total_latency = sum(n["avgLatencyMs"] for n in agents)
    pct = round(worst["avgLatencyMs"] / total_latency * 100, 1) if total_latency else 0

    recs.append(
        f"{worst['id']} accounts for {pct}% of total latency "
        f"(avg {worst['avgLatencyMs']}ms). Add response caching or "
        f"reduce context window to lower processing time."
    )

    # Find highest token consumer
    by_tokens = sorted(agents, key=lambda n: n["totalTokens"], reverse=True)
    top_tok = by_tokens[0]
    total_tok = sum(n["totalTokens"] for n in agents)
    tok_pct = round(top_tok["totalTokens"] / total_tok * 100, 1) if total_tok else 0

    recs.append(
        f"{top_tok['id']} consumes {tok_pct}% of total tokens "
        f"({top_tok['totalTokens']} tokens). Consider using a smaller model "
        f"or trimming input context for this agent."
    )

    # Check for agents with errors
    error_agents = [n for n in agents if n["errorCount"] > 0]
    if error_agents:
        for ea in error_agents[:2]:
            rate = round(ea["errorCount"] / max(ea["callCount"], 1) * 100, 1)
            recs.append(
                f"{ea['id']} has a {rate}% error rate "
                f"({ea['errorCount']}/{ea['callCount']} calls). "
                f"Add retry logic with exponential backoff."
            )

    # Check for redundant call patterns
    timeline = metrics.get("timeline", [])
    call_pairs: dict[tuple[str, str], int] = {}
    for entry in timeline:
        pair = (entry["source"], entry["target"])
        call_pairs[pair] = call_pairs.get(pair, 0) + 1

    for (src, tgt), count in sorted(call_pairs.items(), key=lambda x: -x[1]):
        if count >= 4 and src != "User":
            recs.append(
                f"{src} calls {tgt} {count} times in this batch. "
                f"Consider batching these requests or adding a local cache."
            )
            break

    # General recommendation
    if len(agents) >= 3:
        recs.append(
            "RouterAgent dispatches to all downstream agents sequentially. "
            "Parallelize independent sub-calls (e.g., Memory + Search) "
            "to reduce end-to-end latency."
        )

    return recs
