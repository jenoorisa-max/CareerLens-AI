import React from "react";
import { Compass, PencilLine } from "lucide-react";
import type { ToolMode } from "../lib/tools";

const OPTIONS: Array<{ mode: ToolMode; label: string; icon: typeof Compass }> = [
  { mode: "direct", label: "Your own details", icon: PencilLine },
  { mode: "matches", label: "Career Finder matches", icon: Compass },
];

/**
 * Chooses how a tool starts: from details typed into the tool itself, or from
 * the Career Finder matches. Only shown when both are available. Switching
 * follows the same rules as switching tabs: the matches view loads its
 * selected career only if that was never attempted (cached results are reused).
 * Always available, even while a request runs: switching never cancels or
 * repeats a request (results still arrive and are kept for their own view).
 */
export default function ModeSwitch({ id, mode, onChange }: { id: string; mode: ToolMode; onChange: (mode: ToolMode) => void }) {
  return (
    <div className="mt-6">
      <p id={`${id}-label`} className="text-xs font-semibold text-ink-muted">Start from</p>
      <div role="group" aria-labelledby={`${id}-label`}
        className="mt-2 inline-flex w-full flex-wrap gap-1.5 rounded-control border border-line bg-canvas p-1.5 sm:w-auto">
        {OPTIONS.map(({ mode: m, label, icon: Icon }) => {
          const selected = m === mode;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(m)}
              className={`cl-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[0.625rem] px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:shadow-focus sm:flex-none ${
                selected ? "bg-primary text-white shadow-card" : "text-ink-muted hover:bg-surface hover:text-primary-deep"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
