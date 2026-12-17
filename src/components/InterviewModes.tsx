import React, { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, BookOpenCheck, CheckCircle2, ClipboardCheck, Lightbulb, MessagesSquare } from "lucide-react";
import type { InterviewView } from "../lib/interviewGuide";

type Mode = Exclude<InterviewView, "choose">;

interface ModeInfo {
  id: Mode;
  title: string;
  description: string;
  cta: string;
  tabHint: string;
  points: string[];
  icon: typeof ClipboardCheck;
}

export const INTERVIEW_MODES: ModeInfo[] = [
  {
    id: "test",
    title: "Test Yourself",
    description: "Practice a real interview, answer AI-generated questions and receive personalized feedback to improve your performance.",
    cta: "Start Mock Interview",
    tabHint: "Mock interview",
    points: ["Role-specific practice questions", "Write answers in your own words", "One report with feedback on every answer"],
    icon: ClipboardCheck,
  },
  {
    id: "guide",
    title: "Get Suggestions",
    description: "Explore role-specific interview questions, professionally suggested answers and expert tips to prepare with confidence.",
    cta: "Explore Interview Guide",
    tabHint: "Interview guide",
    points: ["5-6 questions with suggested answers", "Why each answer works, plus a pro tip", "Interview success tips from start to finish"],
    icon: BookOpenCheck,
  },
];

interface InterviewModesProps {
  view: InterviewView;
  onViewChange: (view: InterviewView) => void;
  /** Progress kept in this tab for each mode (shown on the selection cards), or undefined. */
  status: Partial<Record<Mode, string>>;
  /** The two modes' pages. Both stay mounted (the inactive one hidden), so switching never loses work in progress. */
  test: React.ReactNode;
  guide: React.ReactNode;
}

/**
 * Interview Preparation: a mode selection screen (Test Yourself or Get
 * Suggestions), then the chosen mode with tabs to switch between the two and a
 * way back to the selection screen. Choosing or switching modes only changes
 * what is shown: it never sends a request or clears either mode's progress.
 */
export default function InterviewModes({ view, onViewChange, status, test, guide }: InterviewModesProps) {
  // Where keyboard focus goes after the user changes the view (never on first load).
  const pendingFocus = useRef<string | null>(null);

  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    pendingFocus.current = null;
    document.getElementById(id)?.focus();
  }, [view]);

  function go(next: InterviewView, focusId: string) {
    pendingFocus.current = focusId;
    onViewChange(next);
    window.scrollTo({ top: 0 });
  }

  // Arrow keys / Home / End move between the mode tabs (WAI-ARIA tabs pattern).
  function onKeyDown(e: React.KeyboardEvent) {
    const ids = INTERVIEW_MODES.map((m) => m.id);
    const i = ids.indexOf(view as Mode);
    const next = e.key === "ArrowRight" ? ids[(i + 1) % ids.length] : e.key === "ArrowLeft" ? ids[(i - 1 + ids.length) % ids.length]
      : e.key === "Home" ? ids[0] : e.key === "End" ? ids[ids.length - 1] : null;
    if (!next) return;
    e.preventDefault();
    pendingFocus.current = `iv-tab-${next}`;
    onViewChange(next);
  }

  return (
    <div className="space-y-6">
      {view === "choose" ? (
        <div className="space-y-6 animate-enter" data-testid="iv-modes">
          <section className="cl-card cl-card-hero p-6 sm:p-8">
            <div className="max-w-2xl">
              <p className="cl-eyebrow">Interview Preparation</p>
              <h1 id="iv-modes-title" tabIndex={-1} className="mt-2 text-heading font-bold text-ink focus:outline-none">How would you like to prepare?</h1>
              <p className="mt-2 text-ink-muted">
                Test yourself with a mock interview, or explore suggested answers and practical tips first. You can switch between
                the two at any time; your progress in each one is kept in this browser tab.
              </p>
            </div>
          </section>

          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 cl-stagger" aria-label="Interview preparation modes">
            {INTERVIEW_MODES.map((m) => {
              const Icon = m.icon;
              const progress = status[m.id];
              return (
                <li key={m.id} className="cl-card cl-card-accent flex flex-col p-6 transition-shadow duration-200 hover:shadow-lg sm:p-7" data-testid={`iv-mode-card-${m.id}`}>
                  <span className="cl-icon-tile-solid flex h-12 w-12 items-center justify-center rounded-control">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 font-display text-xl font-bold text-ink">{m.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{m.description}</p>
                  <ul className="mt-4 space-y-2 text-sm text-ink">
                    {m.points.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-6">
                    {progress && (
                      <p className="mb-3 flex items-start gap-2 rounded-control bg-lavender-soft/60 px-3 py-2 text-xs font-medium text-primary-deep" data-testid={`iv-mode-status-${m.id}`}>
                        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{progress}</span>
                      </p>
                    )}
                    <button type="button" id={`iv-mode-${m.id}`} onClick={() => go(m.id, `iv-tab-${m.id}`)}
                      className="cl-btn cl-btn-primary cl-press w-full justify-center px-6 py-3 sm:w-auto">
                      <span>{progress ? `Continue: ${m.cta}` : m.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3" data-testid="iv-mode-bar">
          <button type="button" className="cl-btn cl-btn-ghost text-sm" data-testid="iv-back-to-modes"
            onClick={() => go("choose", `iv-mode-${view}`)}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All interview modes
          </button>
          <div role="tablist" aria-label="Interview modes" onKeyDown={onKeyDown}
            className="inline-flex w-full gap-1 rounded-card border border-line bg-surface p-1 sm:w-auto">
            {INTERVIEW_MODES.map((m) => {
              const selected = view === m.id;
              const Icon = m.id === "test" ? MessagesSquare : Lightbulb;
              return (
                <button key={m.id} type="button" role="tab" id={`iv-tab-${m.id}`}
                  aria-selected={selected} aria-controls={`iv-panel-${m.id}`} tabIndex={selected ? 0 : -1}
                  onClick={() => { if (!selected) go(m.id, `iv-tab-${m.id}`); }}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-2 rounded-control px-4 py-2.5 text-sm font-semibold transition-colors duration-200 sm:flex-none ${
                    selected ? "bg-primary text-white shadow-sm" : "text-ink-muted hover:bg-lavender-soft hover:text-ink"
                  }`}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{m.title}</span>
                  <span className={`hidden text-xs font-medium md:inline ${selected ? "text-white/85" : "text-ink-muted"}`}>· {m.tabHint}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div role="tabpanel" id="iv-panel-test" aria-labelledby="iv-tab-test" hidden={view !== "test"}>{test}</div>
      <div role="tabpanel" id="iv-panel-guide" aria-labelledby="iv-tab-guide" hidden={view !== "guide"}>{guide}</div>
    </div>
  );
}
