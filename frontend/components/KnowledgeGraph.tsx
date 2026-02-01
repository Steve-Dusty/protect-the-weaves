"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import cytoscape from "cytoscape";
import type { GraphData, GraphNode, RequestNode } from "@/types";

interface Props {
  data: GraphData | null;
  onSelectNode: (node: GraphNode | null) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  support: "#38bdf8",
  billing: "#f472b6",
  search: "#fbbf24",
  general: "#71717a",
};

const getCatColor = (cat: string) => CATEGORY_COLORS[cat] || "#52525b";

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  node: RequestNode | null;
}

export default function KnowledgeGraph({ data, onSelectNode }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    node: null,
  });
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const stableOnSelectNode = useCallback(
    (node: GraphNode | null) => onSelectNode(node),
    [onSelectNode]
  );

  useEffect(() => {
    if (!containerRef.current) return;
    if (cyRef.current) cyRef.current.destroy();

    const requestNodes = data?.requestNodes || [];
    const requestEdges = data?.requestEdges || [];
    const peerEdges = data?.peerEdges || [];

    if (!data || requestNodes.length === 0) return;

    const cy = cytoscape({
      container: containerRef.current,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(color)",
            "background-opacity": 0.85,
            width: "data(size)",
            height: "data(size)",
            "border-width": 0,
            "overlay-opacity": 0,
            label: "data(label)",
            "font-size": 8,
            "color": "#a1a1aa",
            "text-valign": "bottom",
            "text-margin-y": 4,
            "text-outline-width": 1,
            "text-outline-color": "#09090b",
            "transition-property": "background-opacity, width, height, border-width, border-color",
            "transition-duration": 120,
          },
        },
        {
          selector: "node.has-error",
          style: {
            "background-color": "#f87171",
            "background-opacity": 1,
            "border-width": 1.5,
            "border-color": "#fca5a5",
          },
        },
        {
          selector: "edge",
          style: {
            width: 0.4,
            "line-color": "#27272a",
            "line-opacity": 0.1,
            "curve-style": "unbundled-bezier",
            "target-arrow-shape": "none",
            "overlay-opacity": 0,
            "transition-property": "line-opacity, line-color, width",
            "transition-duration": 120,
          },
        },
        {
          selector: "edge.peer",
          style: {
            "line-opacity": 0.06,
            width: 0.3,
          },
        },
        /* Hover / highlight states */
        {
          selector: "node.hovered",
          style: {
            "background-opacity": 1,
            "border-width": 2,
            "border-color": "#fafafa",
            width: 16,
            height: 16,
          },
        },
        {
          selector: "node.neighbor",
          style: {
            "background-opacity": 1,
            width: 10,
            height: 10,
          },
        },
        {
          selector: "edge.neighbor-edge",
          style: {
            "line-opacity": 0.35,
            "line-color": "#52525b",
            width: 0.8,
          },
        },
        {
          selector: ".dimmed",
          style: {
            opacity: 0.06,
          },
        },
        /* Category highlight */
        {
          selector: "node.cat-active",
          style: {
            "background-opacity": 1,
          },
        },
        {
          selector: "node.cat-inactive",
          style: {
            opacity: 0.08,
          },
        },
        {
          selector: "edge.cat-inactive",
          style: {
            opacity: 0.02,
          },
        },
      ],
      layout: { name: "preset" },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      selectionType: "single",
      minZoom: 0.3,
      maxZoom: 5,
      wheelSensitivity: 0.3,
    });

    cyRef.current = cy;

    // ── Add ONLY request nodes — no agent hubs ──
    const maxTokens = Math.max(...requestNodes.map((r) => r.tokens), 1);

    requestNodes.forEach((rn) => {
      const color = rn.error ? "#f87171" : getCatColor(rn.category);
      // Size: 6-14 based on tokens
      const size = Math.round(6 + (rn.tokens / maxTokens) * 8);

      cy.add({
        data: {
          id: rn.id,
          label: `#${rn.label} ${rn.category}`,
          color,
          size,
          category: rn.category,
          primaryAgent: rn.primaryAgent,
        },
        classes: rn.error ? "has-error" : "",
      });
    });

    // ── Edges: request → shared agent connections ──
    // Instead of connecting to hub nodes, connect requests that share agents
    // Group requests by each agent they touched
    const agentGroups: Record<string, string[]> = {};
    requestNodes.forEach((rn) => {
      rn.agentsInvolved.forEach((agent) => {
        if (!agentGroups[agent]) agentGroups[agent] = [];
        agentGroups[agent].push(rn.id);
      });
    });

    // Connect nodes within each agent group (web pattern)
    let edgeIdx = 0;
    Object.entries(agentGroups).forEach(([, reqIds]) => {
      // Connect each to a few others in the group (not all-to-all)
      for (let i = 0; i < reqIds.length; i++) {
        // Connect to next 1-2 neighbors
        for (let offset = 1; offset <= Math.min(2, reqIds.length - 1); offset++) {
          const j = (i + offset) % reqIds.length;
          if (i < j || (i > j && offset > 1)) {
            const srcId = reqIds[i];
            const tgtId = reqIds[j];
            if (cy.getElementById(`e_${srcId}_${tgtId}`).length === 0 &&
                cy.getElementById(`e_${tgtId}_${srcId}`).length === 0) {
              cy.add({
                data: {
                  id: `e_${srcId}_${tgtId}`,
                  source: srcId,
                  target: tgtId,
                },
              });
              edgeIdx++;
            }
          }
        }
      }
    });

    // Peer edges for extra web density
    peerEdges.forEach((e, i) => {
      const eid = `pe_${i}`;
      if (cy.getElementById(eid).length === 0) {
        cy.add({
          data: { id: eid, source: e.source, target: e.target },
          classes: "peer",
        });
      }
    });

    // ── Layout: cose to cluster by connections ──
    cy.layout({
      name: "cose",
      animate: true,
      animationDuration: 1200,
      animationEasing: "ease-out-cubic" as cytoscape.Css.TransitionTimingFunction,
      nodeRepulsion: () => 2000,
      idealEdgeLength: () => 40,
      gravity: 1.2,
      gravityRange: 4.0,
      nestingFactor: 0.5,
      numIter: 1000,
      padding: 50,
      nodeDimensionsIncludeLabels: false,
      randomize: true,
    } as cytoscape.CoseLayoutOptions).run();

    // ── Hover: show tooltip + highlight neighborhood ──
    cy.on("mouseover", "node", (evt) => {
      const node = evt.target;
      const neighborhood = node.closedNeighborhood();

      cy.elements().not(neighborhood).addClass("dimmed");
      node.addClass("hovered");
      neighborhood.nodes().not(node).addClass("neighbor");
      neighborhood.edges().addClass("neighbor-edge");

      // Show tooltip
      const rn = requestNodes.find((r) => r.id === node.id());
      if (rn) {
        const pos = node.renderedPosition();
        setTooltip({
          visible: true,
          x: pos.x,
          y: pos.y,
          node: rn,
        });
      }

      containerRef.current!.style.cursor = "pointer";
    });

    cy.on("mouseout", "node", () => {
      cy.elements()
        .removeClass("dimmed")
        .removeClass("hovered")
        .removeClass("neighbor")
        .removeClass("neighbor-edge");
      setTooltip({ visible: false, x: 0, y: 0, node: null });
      containerRef.current!.style.cursor = "default";
    });

    cy.on("tap", (evt) => {
      if (evt.target === cy) stableOnSelectNode(null);
    });

    // Store cy ref for category filter
    cyRef.current = cy;

    return () => {
      cy.destroy();
    };
  }, [data, stableOnSelectNode]);

  // ── Category filter effect ──
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !data?.requestNodes) return;

    if (activeCategory === null) {
      cy.elements().removeClass("cat-active").removeClass("cat-inactive");
    } else {
      cy.nodes().forEach((n) => {
        if (n.data("category") === activeCategory) {
          n.removeClass("cat-inactive").addClass("cat-active");
        } else {
          n.removeClass("cat-active").addClass("cat-inactive");
        }
      });
      cy.edges().forEach((e) => {
        const src = e.source();
        const tgt = e.target();
        if (
          src.data("category") === activeCategory &&
          tgt.data("category") === activeCategory
        ) {
          e.removeClass("cat-inactive");
        } else {
          e.addClass("cat-inactive");
        }
      });
    }
  }, [activeCategory, data]);

  // ── Empty state ──
  if (!data || !data.requestNodes || data.requestNodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-3">
          <div className="mx-auto w-10 h-10 rounded-full border border-line flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-text-ghost">
              <circle cx="12" cy="12" r="2" fill="currentColor" />
              <circle cx="5" cy="6" r="1.5" fill="currentColor" opacity="0.5" />
              <circle cx="19" cy="6" r="1.5" fill="currentColor" opacity="0.5" />
              <circle cx="5" cy="18" r="1.5" fill="currentColor" opacity="0.4" />
              <circle cx="19" cy="18" r="1.5" fill="currentColor" opacity="0.4" />
              <circle cx="3" cy="12" r="1" fill="currentColor" opacity="0.3" />
              <circle cx="21" cy="12" r="1" fill="currentColor" opacity="0.3" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-text-tertiary">No topology data</p>
            <p className="text-2xs text-text-ghost mt-1">
              Run a simulation to map request flows
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Count categories
  const catCounts: Record<string, number> = {};
  data.requestNodes.forEach((rn) => {
    catCounts[rn.category] = (catCounts[rn.category] || 0) + 1;
  });
  const errorCount = data.requestNodes.filter((r) => r.error).length;

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* ── Tooltip ── */}
      {tooltip.visible && tooltip.node && (
        <div
          className="absolute z-20 pointer-events-none animate-fade-in"
          style={{
            left: tooltip.x + 16,
            top: tooltip.y - 12,
          }}
        >
          <div className="bg-bg-raised border border-line rounded-lg px-3 py-2 shadow-xl shadow-black/40 max-w-[220px]">
            <div className="flex items-center gap-2 mb-1.5">
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: getCatColor(tooltip.node.category) }}
              />
              <span className="text-2xs font-medium text-text-primary truncate">
                Request {tooltip.node.label}
              </span>
              {tooltip.node.error && (
                <span className="text-2xs text-status-error font-mono">ERR</span>
              )}
            </div>
            <div className="space-y-0.5 text-2xs font-mono">
              <div className="flex justify-between gap-4">
                <span className="text-text-ghost">Category</span>
                <span className="text-text-secondary">{tooltip.node.category}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-ghost">Agent</span>
                <span className="text-text-secondary">{tooltip.node.primaryAgent.replace("Agent", "")}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-ghost">Latency</span>
                <span className="text-text-secondary">{tooltip.node.latencyMs.toFixed(0)}ms</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-text-ghost">Tokens</span>
                <span className="text-text-secondary">{tooltip.node.tokens}</span>
              </div>
              {tooltip.node.agentsInvolved.length > 1 && (
                <div className="flex justify-between gap-4">
                  <span className="text-text-ghost">Chain</span>
                  <span className="text-text-secondary truncate">
                    {tooltip.node.agentsInvolved.map((a) => a.replace("Agent", "")).join(" → ")}
                  </span>
                </div>
              )}
              {tooltip.node.error && (
                <div className="mt-1 pt-1 border-t border-line-subtle text-status-error truncate">
                  {tooltip.node.error}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Category filter chips ── */}
      <div className="absolute bottom-4 left-4 flex items-center gap-1.5">
        <button
          onClick={() => setActiveCategory(null)}
          className={`px-2 py-1 rounded text-2xs font-mono transition-all ${
            activeCategory === null
              ? "bg-bg-surface text-text-primary border border-line"
              : "text-text-ghost hover:text-text-tertiary"
          }`}
        >
          All ({data.requestNodes.length})
        </button>
        {Object.entries(catCounts).map(([cat, count]) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(activeCategory === cat ? null : cat)}
            onMouseEnter={() => setActiveCategory(cat)}
            onMouseLeave={() => setActiveCategory(null)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-2xs font-mono transition-all ${
              activeCategory === cat
                ? "bg-bg-surface text-text-primary border border-line"
                : "text-text-ghost hover:text-text-tertiary"
            }`}
          >
            <div
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: getCatColor(cat) }}
            />
            {cat} ({count})
          </button>
        ))}
        {errorCount > 0 && (
          <span className="flex items-center gap-1 text-2xs font-mono text-status-error ml-1">
            <div className="w-1.5 h-1.5 rounded-full bg-status-error" />
            {errorCount} errors
          </span>
        )}
      </div>

      {/* ── Count ── */}
      <div className="absolute top-4 right-4">
        <span className="text-2xs text-text-ghost font-mono">
          {data.requestNodes.length} requests · hover to inspect
        </span>
      </div>
    </div>
  );
}
