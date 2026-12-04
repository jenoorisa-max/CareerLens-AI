import React, { useRef, useState } from "react";
import { FileSearch, Wand2 } from "lucide-react";
import CvAnalyzer from "./CvAnalyzer";
import CvImprover from "./CvImprover";
import { useCvWorkspaceState, type RunShared } from "./workspaceState";

type CvTab = "analyze" | "improve";

const TABS: Array<{ id: CvTab; label: string; hint: string; icon: typeof FileSearch }> = [
  { id: "analyze", label: "Analyze", hint: "Score and feedback", icon: FileSearch },
  { id: "improve", label: "Improve", hint: "Better wording", icon: Wand2 },
];

/**
 * CV workspace: the Analyze and Improve tabs share one uploaded CV and its
 * analysis, so the student uploads once. Both tabs stay mounted (the inactive
 * one hidden) so work in progress survives switching. Memory only.
 */
export default function CvWorkspace({ runShared, cooldownSeconds }: { runShared: RunShared; cooldownSeconds: number }) {
  const workspace = useCvWorkspaceState();
  const [tab, setTab] = useState<CvTab>("analyze");
  const [improveOpened, setImproveOpened] = useState(false);
  const tabRefs = useRef<Record<CvTab, HTMLButtonElement | null>>({ analyze: null, improve: null });

  function open(next: CvTab, focus = false) {
    setTab(next);
    if (next === "improve") setImproveOpened(true);
    if (focus) tabRefs.current[next]?.focus();
    else window.scrollTo({ top: 0 });
  }

  // Arrow keys / Home / End move between tabs (WAI-ARIA tabs pattern).
  function onKeyDown(e: React.KeyboardEvent) {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? TABS[(i + 1) % TABS.length] : e.key === "ArrowLeft" ? TABS[(i - 1 + TABS.length) % TABS.length]
      : e.key === "Home" ? TABS[0] : e.key === "End" ? TABS[TABS.length - 1] : null;
    if (!next) return;
    e.preventDefault();
    open(next.id, true);
  }

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="CV tools" onKeyDown={onKeyDown}
        className="inline-flex w-full gap-1 rounded-card border border-line bg-surface p-1 sm:w-auto">
        {TABS.map((t) => {
          const selected = tab === t.id;
          const Icon = t.icon;
          return (
            <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} type="button" role="tab" id={`cv-tab-${t.id}`}
              aria-selected={selected} aria-controls={`cv-panel-${t.id}`} tabIndex={selected ? 0 : -1}
              onClick={() => open(t.id)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-2 rounded-control px-4 py-2.5 text-sm font-semibold transition-colors duration-200 sm:flex-none ${
                selected ? "bg-primary text-white shadow-sm" : "text-ink-muted hover:bg-lavender-soft hover:text-ink"
              }`}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.label}</span>
              <span className={`hidden text-xs font-medium sm:inline ${selected ? "text-white/85" : "text-ink-muted"}`}>· {t.hint}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="cv-panel-analyze" aria-labelledby="cv-tab-analyze" hidden={tab !== "analyze"}>
        <CvAnalyzer runShared={runShared} cooldownSeconds={cooldownSeconds} workspace={workspace} onImprove={() => open("improve")} />
      </div>
      <div role="tabpanel" id="cv-panel-improve" aria-labelledby="cv-tab-improve" hidden={tab !== "improve"}>
        {/* Mounted on first visit, then kept so work in progress survives switching tabs. */}
        {(improveOpened || tab === "improve") && (
          <CvImprover runShared={runShared} cooldownSeconds={cooldownSeconds} workspace={workspace} onAnalyze={() => open("analyze")} />
        )}
      </div>
    </div>
  );
}
