"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import cytoscape from "cytoscape";
import type { ConstellationData, ConstellationNode } from "@/types";
import { fetchConstellation } from "@/lib/api";

type LayoutMode = "galaxy" | "nebula" | "department" | "spiral";

const CATEGORY_COLORS: Record<string, string> = {
  support: "#38bdf8",
  billing: "#f472b6",
  search: "#fbbf24",
  general: "#71717a",
};

const DEPT_COLORS: Record<string, string> = {
  Platform: "#0ea5e9",
  Product: "#a78bfa",
  Design: "#f472b6",
  Backend: "#34d399",
  ML: "#fbbf24",
  Infra: "#f87171",
  Frontend: "#38bdf8",
  Ops: "#fb923c",
};

interface Props {
  hasData: boolean;
}

export default function ConstellationGraph({ hasData }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [mode, setMode] = useState<LayoutMode>("galaxy");
  const [data, setData] = useState<ConstellationData | null>(null);

  useEffect(() => {
    if (hasData) {
      fetchConstellation().then(setData).catch(() => {});
    }
  }, [hasData]);

  const buildGraph = useCallback(() => {
    if (!containerRef.current || !data || data.nodes.length === 0) return;
    if (cyRef.current) cyRef.current.destroy();

    const cy = cytoscape({
      container: containerRef.current,
      style: [
        {
          selector: "node.star",
          style: {
            "background-color": "data(color)",
            "background-opacity": 0.85,
            width: "data(size)",
            height: "data(size)",
            "border-width": 0,
            "overlay-opacity": 0,
            label: "data(label)",
            "font-size": 7,
            "color": "#a1a1aa",
            "text-valign": "bottom",
            "text-margin-y": 3,
            "text-outline-width": 1,
            "text-outline-color": "#09090b",
            "transition-property": "background-opacity, width, height",
            "transition-duration": 150,
          },
        },
        {
          selector: "node.nebula",
          style: {
            "background-color": "data(color)",
            "background-opacity": 0.12,
            width: "data(size)",
            height: "data(size)",
            "border-width": 1,
            "border-color": "data(color)",
            "border-opacity": 0.3,
            label: "data(label)",
            "font-size": 8,
            color: "#a1a1aa",
            "text-valign": "center",
            "text-halign": "center",
            "overlay-opacity": 0,
          },
        },
        {
          selector: "node.error",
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
            width: 0.3,
            "line-color": "#27272a",
            "line-opacity": 0.08,
            "curve-style": "unbundled-bezier",
            "target-arrow-shape": "none",
            "overlay-opacity": 0,
          },
        },
        {
          selector: "node.hovered",
          style: {
            "background-opacity": 1,
            "border-width": 2,
            "border-color": "#fafafa",
          },
        },
        {
          selector: ".dimmed",
          style: { opacity: 0.06 },
        },
      ],
      layout: { name: "preset" },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      minZoom: 0.3,
      maxZoom: 5,
      wheelSensitivity: 0.3,
    });

    cyRef.current = cy;

    // Add nodes
    data.nodes.forEach((n) => {
      if (n.type === "star") {
        const color = n.error
          ? "#f87171"
          : CATEGORY_COLORS[n.category || "general"] || "#71717a";

        // Extract request number from id like "req_5" -> "#5"
        const reqNum = n.id.replace("req_", "#");
        const label = `${reqNum} ${n.category || ""}`;

        cy.add({
          data: {
            id: n.id,
            label,
            color,
            size: n.size,
            category: n.category,
            department: n.department,
          },
          classes: `star${n.error ? " error" : ""}`,
        });
      } else if (n.type === "nebula") {
        const color = "#0ea5e9";
        cy.add({
          data: {
            id: n.id,
            color,
            size: n.size || 60,
            label: n.agent?.replace("Agent", "") || "",
          },
          classes: "nebula",
        });
      }
    });

    // Add edges
    data.edges.forEach((e, i) => {
      const srcExists = cy.getElementById(e.source).length > 0;
      const tgtExists = cy.getElementById(e.target).length > 0;
      if (srcExists && tgtExists) {
        cy.add({
          data: { id: `ce_${i}`, source: e.source, target: e.target },
        });
      }
    });

    // Run layout based on mode
    runLayout(cy, mode, data);

    // Hover interaction
    cy.on("mouseover", "node.star", (evt) => {
      const node = evt.target;
      const neighborhood = node.closedNeighborhood();
      cy.elements().not(neighborhood).addClass("dimmed");
      node.addClass("hovered");
      containerRef.current!.style.cursor = "pointer";
    });

    cy.on("mouseout", "node.star", () => {
      cy.elements().removeClass("dimmed").removeClass("hovered");
      containerRef.current!.style.cursor = "default";
    });

  }, [data, mode]);

  useEffect(() => {
    buildGraph();
    return () => { cyRef.current?.destroy(); };
  }, [buildGraph]);

  if (!data || data.nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center space-y-2">
          <div className="text-2xl">✦</div>
          <p className="text-xs text-text-ghost">Run a simulation to view the constellation</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Mode selector */}
      <div className="absolute top-4 left-4 flex items-center gap-1.5 bg-bg-raised/90 backdrop-blur-sm border border-line-subtle rounded-lg p-1">
        {(["galaxy", "nebula", "department", "spiral"] as LayoutMode[]).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`px-2.5 py-1 rounded text-2xs font-mono transition-colors ${
              mode === m
                ? "bg-bg-surface text-text-primary"
                : "text-text-ghost hover:text-text-tertiary"
            }`}
          >
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>

      {/* Legend */}
      <div className="absolute bottom-4 left-4 flex items-center gap-3">
        {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
          <div key={cat} className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-2xs text-text-ghost">{cat}</span>
          </div>
        ))}
        <div className="flex items-center gap-1">
          <div className="w-2 h-2 rounded-full bg-red-400" />
          <span className="text-2xs text-text-ghost">error</span>
        </div>
      </div>

      <div className="absolute top-4 right-4">
        <span className="text-2xs text-text-ghost font-mono">
          {data.nodes.filter((n) => n.type === "star").length} stars ·{" "}
          {data.nodes.filter((n) => n.type === "nebula").length} nebulae
        </span>
      </div>
    </div>
  );
}

function runLayout(
  cy: cytoscape.Core,
  mode: LayoutMode,
  data: ConstellationData
) {
  switch (mode) {
    case "galaxy":
      cy.layout({
        name: "cose",
        animate: true,
        animationDuration: 1200,
        animationEasing: "ease-out-cubic" as cytoscape.Css.TransitionTimingFunction,
        nodeRepulsion: () => 2500,
        idealEdgeLength: () => 50,
        gravity: 1.0,
        gravityRange: 4.0,
        numIter: 800,
        padding: 50,
        randomize: true,
      } as cytoscape.CoseLayoutOptions).run();
      break;

    case "nebula":
      cy.layout({
        name: "concentric",
        animate: true,
        animationDuration: 800,
        concentric: (node: cytoscape.NodeSingular) =>
          node.hasClass("nebula") ? 10 : 1,
        levelWidth: () => 2,
        padding: 40,
        minNodeSpacing: 10,
      } as cytoscape.ConcentricLayoutOptions).run();
      break;

    case "department": {
      // Manual grid layout by department
      const positions: Record<string, { x: number; y: number }> = {};
      const depts = data.departments;
      const colWidth = 200;

      data.nodes.forEach((n, idx) => {
        if (n.type === "nebula") {
          positions[n.id] = {
            x: 400,
            y: 50 + (data.agents?.indexOf(n.agent || "") ?? 0) * 80,
          };
        } else if (n.type === "star") {
          const deptIdx = depts.indexOf(n.department || "Unknown");
          const col = deptIdx >= 0 ? deptIdx : 0;
          const groupNodes = data.nodes.filter(
            (x) => x.type === "star" && x.department === n.department
          );
          const row = groupNodes.indexOf(n);
          positions[n.id] = {
            x: 50 + col * colWidth,
            y: 100 + row * 30,
          };
        }
      });

      cy.nodes().forEach((node) => {
        const pos = positions[node.id()];
        if (pos) {
          node.animate({
            position: pos,
            duration: 800,
            easing: "ease-out-cubic" as cytoscape.Css.TransitionTimingFunction,
          });
        }
      });
      break;
    }

    case "spiral": {
      // Use pre-computed spiral positions
      const positions: Record<string, { x: number; y: number }> = {};
      data.nodes.forEach((n) => {
        if (n.type === "star" && n.spiralPos) {
          positions[n.id] = n.spiralPos;
        } else if (n.type === "nebula" && n.nebulaPos) {
          positions[n.id] = { x: n.nebulaPos.x, y: n.nebulaPos.y };
        }
      });

      cy.nodes().forEach((node) => {
        const pos = positions[node.id()];
        if (pos) {
          node.animate({
            position: pos,
            duration: 800,
            easing: "ease-out-cubic" as cytoscape.Css.TransitionTimingFunction,
          });
        }
      });
      break;
    }
  }
}
