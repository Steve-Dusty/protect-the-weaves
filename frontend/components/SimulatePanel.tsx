"use client";

import { useState } from "react";

interface Props {
  onSimulate: (count: number) => void;
  onAnalyze: () => void;
  loading: boolean;
  recLoading: boolean;
  hasData: boolean;
}

export default function SimulatePanel({
  onSimulate,
  onAnalyze,
  loading,
  recLoading,
  hasData,
}: Props) {
  const [count, setCount] = useState(12);

  return (
    <div className="p-4 space-y-3">
      {/* Section label */}
      <div className="flex items-center gap-2">
        <span className="w-1 h-1 rounded-full bg-accent" />
        <span className="text-2xs font-medium uppercase tracking-widest text-text-tertiary">
          Workload
        </span>
      </div>

      {/* Input + Run */}
      <div className="flex gap-1.5">
        <input
          type="number"
          min={1}
          max={50}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="
            w-16 bg-bg border border-line rounded-md px-2.5 py-1.5
            text-xs font-mono text-text-primary
            focus:outline-none focus:border-accent/50
            transition-colors
          "
        />
        <button
          onClick={() => onSimulate(count)}
          disabled={loading}
          className="
            flex-1 flex items-center justify-center gap-1.5
            px-3 py-1.5 rounded-md text-xs font-medium
            bg-text-primary text-bg
            hover:bg-text-secondary
            transition-colors
            disabled:opacity-40 disabled:cursor-not-allowed
          "
        >
          {loading ? (
            <>
              <Spinner />
              <span>Running...</span>
            </>
          ) : (
            "Simulate"
          )}
        </button>
      </div>

      <p className="text-2xs text-text-ghost leading-relaxed">
        Routes {count} requests through the multi-agent pipeline
      </p>

      {/* Analyze button */}
      {hasData && (
        <button
          onClick={onAnalyze}
          disabled={recLoading}
          className="
            w-full flex items-center justify-center gap-1.5
            px-3 py-2 rounded-md text-xs font-medium
            border border-line text-text-secondary
            hover:border-accent/30 hover:text-accent
            transition-all
            disabled:opacity-40 disabled:cursor-not-allowed
          "
        >
          {recLoading ? (
            <>
              <Spinner />
              <span>Analyzing...</span>
            </>
          ) : (
            <>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <path
                  d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
              <span>Analyze System</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin-slow h-3 w-3" viewBox="0 0 24 24" fill="none">
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="2.5"
        className="opacity-20"
      />
      <path
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
        fill="currentColor"
        className="opacity-80"
      />
    </svg>
  );
}
