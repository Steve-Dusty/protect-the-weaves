from __future__ import annotations

from collections import defaultdict
from typing import Any

from agents.base import AgentResult


def _collect_agents_in_chain(result: AgentResult) -> list[str]:
    """Get all agent names involved in a result chain."""
    agents = [result.agent]
    for sub in result.sub_calls:
        agents.extend(_collect_agents_in_chain(sub))
    return agents


def _flatten_calls(
    result: AgentResult,
    parent: str | None = None,
) -> list[dict[str, Any]]:
    """Recursively flatten the call tree into a list of edge records."""
    records: list[dict[str, Any]] = []

    if parent:
        records.append(
            {
                "source": parent,
                "target": result.agent,
                "action": result.action,
                "latency_ms": result.latency_ms,
                "tokens": result.tokens_used,
                "error": result.error,
            }
        )

    for sub in result.sub_calls:
        records.extend(_flatten_calls(sub, parent=result.agent))

    return records


def build_graph(results: list[AgentResult]) -> dict[str, Any]:
    """Turn a batch of AgentResults into a rich graph + metrics payload.

    Produces two layers of nodes:
    - 'request' nodes: one per workload message (small dots)
    - 'agent' nodes: one per agent type (larger hubs)

    Edges connect requests → their primary agent, and agents → agents
    for sub-calls. This creates the dense constellation layout.
    """

    # --- Per-request nodes + edges ---
    request_nodes: list[dict[str, Any]] = []
    request_edges: list[dict[str, Any]] = []

    # --- Agent-level aggregation (for metrics + hub nodes) ---
    agent_latency: dict[str, list[float]] = defaultdict(list)
    agent_tokens: dict[str, list[int]] = defaultdict(list)
    agent_errors: dict[str, int] = defaultdict(int)
    agent_calls: dict[str, int] = defaultdict(int)
    agent_edge_counts: dict[tuple[str, str], int] = defaultdict(int)
    timeline: list[dict[str, Any]] = []

    all_flat_edges: list[dict[str, Any]] = []

    for i, r in enumerate(results):
        req_id = f"req_{i}"
        # Determine which agents were in the chain
        chain_agents = list(dict.fromkeys(_collect_agents_in_chain(r)))
        primary_agent = r.agent

        # Determine a category based on the route action
        action = r.action or ""
        if "billing" in action.lower():
            category = "billing"
        elif "search" in action.lower():
            category = "search"
        elif "support" in action.lower():
            category = "support"
        else:
            category = "general"

        request_nodes.append({
            "id": req_id,
            "label": f"#{i+1}",
            "type": "request",
            "category": category,
            "primaryAgent": primary_agent,
            "latencyMs": round(r.latency_ms, 2),
            "tokens": r.tokens_used,
            "error": r.error,
            "agentsInvolved": chain_agents,
            "userId": r.user_id,
        })

        # Edge: request → primary agent
        request_edges.append({
            "source": req_id,
            "target": primary_agent,
            "type": "request_to_agent",
        })

        # Edges: request → each sub-agent it touched
        for agent_name in chain_agents:
            if agent_name != primary_agent:
                request_edges.append({
                    "source": req_id,
                    "target": agent_name,
                    "type": "request_to_agent",
                })

        # Also connect requests that share agents (peer connections)
        # We'll do this after building all nodes

        # Flatten for agent-level metrics
        flat = _flatten_calls(r, parent=None)
        flat.append({
            "source": "User",
            "target": r.agent,
            "action": r.action,
            "latency_ms": r.latency_ms,
            "tokens": r.tokens_used,
            "error": r.error,
        })
        all_flat_edges.extend(flat)

    # --- Build agent-level metrics ---
    for idx, e in enumerate(all_flat_edges):
        src, tgt = e["source"], e["target"]
        agent_latency[tgt].append(e["latency_ms"])
        agent_tokens[tgt].append(e["tokens"])
        if e["error"]:
            agent_errors[tgt] += 1
        agent_calls[tgt] += 1
        agent_edge_counts[(src, tgt)] += 1
        timeline.append({
            "index": idx,
            "source": src,
            "target": tgt,
            "action": e["action"],
            "latency_ms": round(e["latency_ms"], 2),
            "tokens": e["tokens"],
            "error": e["error"],
        })

    # --- Agent hub nodes ---
    all_agent_names = set()
    for e in all_flat_edges:
        all_agent_names.add(e["source"])
        all_agent_names.add(e["target"])

    agent_nodes: list[dict[str, Any]] = []
    for name in sorted(all_agent_names):
        avg_lat = (
            round(sum(agent_latency[name]) / len(agent_latency[name]), 2)
            if agent_latency[name]
            else 0
        )
        total_tok = sum(agent_tokens[name])
        err_count = agent_errors[name]
        call_count = agent_calls[name]

        node_type = "user" if name == "User" else "agent"
        if "Search" in name:
            node_type = "tool"
        elif "Memory" in name:
            node_type = "tool"

        agent_nodes.append({
            "id": name,
            "label": name,
            "type": node_type,
            "avgLatencyMs": avg_lat,
            "totalTokens": total_tok,
            "errorCount": err_count,
            "callCount": call_count,
        })

    # --- Agent-to-agent edges ---
    agent_edges: list[dict[str, Any]] = []
    for (src, tgt), count in agent_edge_counts.items():
        agent_edges.append({
            "source": src,
            "target": tgt,
            "weight": count,
            "type": "agent_to_agent",
        })

    # --- Connect requests that share the same agent chain (peer links) ---
    # Group requests by their primary agent
    agent_to_requests: dict[str, list[str]] = defaultdict(list)
    for rn in request_nodes:
        agent_to_requests[rn["primaryAgent"]].append(rn["id"])

    peer_edges: list[dict[str, Any]] = []
    for agent_name, req_ids in agent_to_requests.items():
        # Connect sequential peers within the same agent cluster
        for j in range(len(req_ids) - 1):
            peer_edges.append({
                "source": req_ids[j],
                "target": req_ids[j + 1],
                "type": "peer",
            })

    # --- Metrics arrays for charts ---
    latency_by_agent = [
        {"agent": name, "avgLatencyMs": round(sum(v) / len(v), 2)}
        for name, v in sorted(agent_latency.items())
        if v
    ]
    tokens_by_agent = [
        {"agent": name, "totalTokens": sum(v)}
        for name, v in sorted(agent_tokens.items())
        if v
    ]
    errors_by_agent = [
        {"agent": name, "errors": agent_errors[name]}
        for name in sorted(all_agent_names)
        if name != "User"
    ]

    return {
        "nodes": agent_nodes,
        "edges": agent_edges,
        "requestNodes": request_nodes,
        "requestEdges": request_edges,
        "peerEdges": peer_edges,
        "metrics": {
            "latencyByAgent": latency_by_agent,
            "tokensByAgent": tokens_by_agent,
            "errorsByAgent": errors_by_agent,
            "timeline": timeline,
        },
    }


def build_constellation_data(
    results: list[AgentResult],
    sample_users: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Build multi-layout constellation data for frontend visualization.

    Returns pre-computed position hints for 4 layout modes:
    Galaxy (force-directed), Nebula (concentric), Department (grid), Time Spiral.
    """
    import math

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    max_tokens = max((r.tokens_used for r in results), default=1)

    # Build agent sets for nebula rings
    agent_set: set[str] = set()
    dept_groups: dict[str, list[int]] = defaultdict(list)

    for i, r in enumerate(results):
        chain = list(dict.fromkeys(_collect_agents_in_chain(r)))
        agent_set.update(chain)

        action = r.action or ""
        if "billing" in action.lower():
            category = "billing"
        elif "search" in action.lower():
            category = "search"
        elif "support" in action.lower():
            category = "support"
        else:
            category = "general"

        # Determine department
        dept = "Unknown"
        if sample_users and r.user_id:
            profile = next((u for u in sample_users if u["id"] == r.user_id), None)
            if profile:
                dept = profile["department"]

        dept_groups[dept].append(i)

        # Star size: 6-14px based on tokens
        size = round(6 + (r.tokens_used / max(max_tokens, 1)) * 8)

        # Time spiral coords (spiral from center)
        angle = (i / max(len(results), 1)) * math.pi * 6  # 3 full turns
        radius = 50 + i * 8
        spiral_x = round(400 + radius * math.cos(angle))
        spiral_y = round(400 + radius * math.sin(angle))

        nodes.append({
            "id": f"req_{i}",
            "type": "star",
            "category": category,
            "department": dept,
            "agent": r.agent,
            "latencyMs": round(r.latency_ms, 2),
            "tokens": r.tokens_used,
            "error": r.error,
            "size": size,
            "agentsInvolved": chain,
            "timestamp": r.timestamp,
            "spiralPos": {"x": spiral_x, "y": spiral_y},
        })

    # Add agent nebula nodes
    agent_list = sorted(agent_set)
    for j, agent_name in enumerate(agent_list):
        angle = (j / max(len(agent_list), 1)) * math.pi * 2
        nodes.append({
            "id": f"nebula_{agent_name}",
            "type": "nebula",
            "agent": agent_name,
            "size": 60,
            "nebulaPos": {
                "x": round(400 + 120 * math.cos(angle)),
                "y": round(400 + 120 * math.sin(angle)),
            },
        })

    # Edges: star → nebula (request to its agents)
    for i, r in enumerate(results):
        chain = list(dict.fromkeys(_collect_agents_in_chain(r)))
        for agent_name in chain:
            edges.append({
                "source": f"req_{i}",
                "target": f"nebula_{agent_name}",
                "type": "star_to_nebula",
            })

    # Department grid positions
    dept_positions: dict[str, dict[str, int]] = {}
    dept_list = sorted(dept_groups.keys())
    cols = max(len(dept_list), 1)
    col_width = 800 // cols
    for di, dept in enumerate(dept_list):
        dept_positions[dept] = {"x": di * col_width + col_width // 2, "y_start": 50}

    return {
        "nodes": nodes,
        "edges": edges,
        "agents": agent_list,
        "departments": dept_list,
        "departmentPositions": dept_positions,
        "departmentGroups": {k: v for k, v in dept_groups.items()},
    }
