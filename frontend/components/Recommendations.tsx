"use client";

interface Props {
  items: string[];
  onClose: () => void;
}

export default function Recommendations({ items, onClose }: Props) {
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-line-subtle">
        <div className="flex items-center gap-2">
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" className="text-accent">
            <path
              d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="text-xs font-medium text-text-secondary">
            Analysis
          </span>
          <span className="text-2xs font-mono text-text-ghost">
            {items.length}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-text-ghost hover:text-text-secondary text-sm transition-colors w-5 h-5 flex items-center justify-center rounded hover:bg-bg-hover"
        >
          &times;
        </button>
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {items.map((rec, i) => (
          <div
            key={i}
            className="animate-fade-up rounded-lg border border-line-subtle bg-bg p-3"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex gap-2.5">
              <span className="shrink-0 w-5 h-5 rounded-md bg-accent-muted text-accent text-2xs font-mono font-medium flex items-center justify-center mt-px">
                {i + 1}
              </span>
              <p className="text-xs text-text-secondary leading-relaxed">
                {typeof rec === "string"
                  ? rec
                  : typeof rec === "object" && rec !== null
                  ? Object.values(rec as Record<string, unknown>).join(" — ")
                  : String(rec)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
