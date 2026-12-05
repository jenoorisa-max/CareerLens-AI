import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, FileSearch, ShieldCheck, Trash2, Wand2 } from "lucide-react";
import CvAnalyzer from "./CvAnalyzer";
import CvImprover from "./CvImprover";
import { useCvWorkspaceState, type RunShared } from "./workspaceState";
import { CV_KEPT_IN_TAB_TEXT, type CvTab } from "./cvSession";

const TABS: Array<{ id: CvTab; label: string; hint: string; icon: typeof FileSearch }> = [
  { id: "analyze", label: "Analyze", hint: "Score and feedback", icon: FileSearch },
  { id: "improve", label: "Improve", hint: "Better wording", icon: Wand2 },
];

const CLEAR_WAIT_TEXT = "You can clear your CV data when the current request finishes.";

const SAVE_PROBLEM_TEXT = {
  "too-large": "Your CV work is too large to keep in this browser tab, so it won't come back after a refresh. You can keep working as normal.",
  failed: "This browser isn't letting CareerLens keep your CV work in this tab (storage is full or blocked), so it won't come back after a refresh. You can keep working as normal.",
} as const;

/**
 * CV workspace: the Analyze and Improve tabs share one uploaded CV and its
 * analysis, so the student uploads once. Both tabs stay mounted (the inactive
 * one hidden) so work in progress survives switching. Text-based work is kept
 * in this browser tab (src/features/cv/cvSession.ts); the file never is.
 */
export default function CvWorkspace({ runShared, cooldownSeconds, pageOpen = true }: { runShared: RunShared; cooldownSeconds: number; pageOpen?: boolean }) {
  const workspace = useCvWorkspaceState({ persist: true });
  const [tab, setTab] = useState<CvTab>(() => workspace.restored?.tab ?? "analyze");
  const [improveOpened, setImproveOpened] = useState(() => workspace.restored?.improveOpened ?? false);
  // Changing this key re-opens both tabs from scratch (Clear CV data).
  const [resetKey, setResetKey] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedNote, setClearedNote] = useState("");
  const tabRefs = useRef<Record<CvTab, HTMLButtonElement | null>>({ analyze: null, improve: null });
  const clearButton = useRef<HTMLButtonElement>(null);

  const { reportUi } = workspace;
  useEffect(() => { reportUi?.({ tab, improveOpened, pageOpen }); }, [reportUi, tab, improveOpened, pageOpen]);

  function open(next: CvTab, focus = false) {
    setTab(next);
    if (next === "improve") setImproveOpened(true);
    if (focus) tabRefs.current[next]?.focus();
    else window.scrollTo({ top: 0 });
  }

  // Clearing waits for a running CV request (or a file still being read) to end.
  const clearBlocked = workspace.cv.processing || workspace.requestBusy === true;

  function clearCvData() {
    if (clearBlocked) return;
    workspace.clearAll?.();
    setConfirmClear(false);
    setTab("analyze");
    setImproveOpened(false);
    setResetKey((k) => k + 1);
    setClearedNote("Your CV data was cleared from this browser tab.");
    tabRefs.current.analyze?.focus();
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
      <div className="flex flex-wrap items-center justify-between gap-3">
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
        {!confirmClear && (
          <div className="flex items-center gap-2">
            {clearBlocked && <span id="cv-clear-wait" className="text-xs text-ink-muted" data-testid="cv-clear-wait">{CLEAR_WAIT_TEXT}</span>}
            <button ref={clearButton} type="button" className="cl-btn cl-btn-ghost text-sm" data-testid="cv-clear-data"
              disabled={clearBlocked} aria-describedby={clearBlocked ? "cv-clear-wait" : undefined}
              onClick={() => { setConfirmClear(true); setClearedNote(""); }}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear CV data
            </button>
          </div>
        )}
      </div>

      {confirmClear && (
        <div role="group" aria-labelledby="cv-clear-confirm-text" data-testid="cv-clear-confirm"
          className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <p id="cv-clear-confirm-text" className="text-sm text-ink">
            <span className="font-semibold">Clear your CV data from this tab?</span> This removes your CV's text, analysis, suggestions,
            decisions, job description and contact details. Career Finder, Skill Gap and Roadmap work aren't affected.
            {clearBlocked && <span className="mt-1 block text-ink-muted" id="cv-clear-confirm-wait">{CLEAR_WAIT_TEXT}</span>}
          </p>
          <div className="flex shrink-0 gap-2">
            <button type="button" className="cl-btn cl-btn-primary" onClick={clearCvData} disabled={clearBlocked}
              aria-describedby={clearBlocked ? "cv-clear-confirm-wait" : undefined}>Yes, clear CV data</button>
            <button type="button" className="cl-btn cl-btn-secondary" autoFocus
              onClick={() => { setConfirmClear(false); setTimeout(() => clearButton.current?.focus(), 0); }}>Cancel</button>
          </div>
        </div>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-muted" data-testid="cv-kept-note">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>{CV_KEPT_IN_TAB_TEXT}</span>
      </p>

      {workspace.saveProblem && (
        <p role="status" data-testid="cv-save-problem"
          className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{SAVE_PROBLEM_TEXT[workspace.saveProblem]}</span>
        </p>
      )}
      <p className="sr-only" aria-live="polite">{clearedNote}</p>

      <div role="tabpanel" id="cv-panel-analyze" aria-labelledby="cv-tab-analyze" hidden={tab !== "analyze"}>
        <CvAnalyzer key={`a${resetKey}`} runShared={runShared} cooldownSeconds={cooldownSeconds} workspace={workspace} onImprove={() => open("improve")} />
      </div>
      <div role="tabpanel" id="cv-panel-improve" aria-labelledby="cv-tab-improve" hidden={tab !== "improve"}>
        {/* Mounted on first visit, then kept so work in progress survives switching tabs. */}
        {(improveOpened || tab === "improve") && (
          <CvImprover key={`i${resetKey}`} runShared={runShared} cooldownSeconds={cooldownSeconds} workspace={workspace} onAnalyze={() => open("analyze")} />
        )}
      </div>
    </div>
  );
}
