import React, { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CalendarCheck,
  Compass,
  Info,
  Lightbulb,
  Loader2,
  MailCheck,
  MessageSquareQuote,
  Mic,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import {
  GUIDE_CATEGORIES,
  GUIDE_LEVELS,
  GUIDE_LIMITS,
  GUIDE_MESSAGES,
  validateGuideSetup,
  type GuideCategory,
  type GuideLevel,
  type GuideSetup,
  type GuideTipSection,
} from "../shared/interviewGuide";
import { guideMatchesDraft, type GuideDraft, type GuideState } from "../lib/interviewGuide";
import type { ToolError } from "../lib/tools";
import type { CareerRecommendation } from "../types/career";

interface InterviewGuideProps {
  state: GuideState;
  onDraftChange: (draft: GuideDraft) => void;
  /** The guide is being prepared (one request). */
  isLoading: boolean;
  error: ToolError | null;
  cooldownSeconds: number;
  /** Sends the one guide request (details already checked here). */
  onGenerate: (setup: GuideSetup) => void;
  /** Empties the form and the guide (also removed from session storage). Test Yourself is not affected. */
  onClear: () => void;
  /** Optional prefill: Career Finder matches (empty when there are none). */
  careers: CareerRecommendation[];
}

const INPUT = "cl-input aria-[invalid=true]:border-red-500";

const LEVEL_HINTS: Record<GuideLevel, string> = {
  Beginner: "Student, intern or graduate",
  Intermediate: "Some work experience",
  Advanced: "Experienced professional",
};

const CATEGORY_HINTS: Record<GuideCategory, string> = {
  Technical: "Role knowledge and tools",
  HR: "Introduction, motivation, goals",
  Behavioral: "Real situations (STAR)",
  Mixed: "A blend, like most interviews",
};

const TIP_SECTIONS: Array<{ id: GuideTipSection; title: string; icon: typeof CalendarCheck; tone: string }> = [
  { id: "before", title: "Before the Interview", icon: CalendarCheck, tone: "cl-icon-tile" },
  { id: "during", title: "During the Interview", icon: Mic, tone: "cl-icon-tile" },
  { id: "after", title: "After the Interview", icon: MailCheck, tone: "cl-icon-tile" },
  { id: "mistakes", title: "Common Interview Mistakes to Avoid", icon: AlertTriangle, tone: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200" },
];

/** Which field a validation message is about (for focus and aria-invalid). */
function fieldFor(message: string | null): string | null {
  if (!message) return null;
  if (message === GUIDE_MESSAGES.role || message === GUIDE_MESSAGES.roleLong) return "ig-role";
  if (message === GUIDE_MESSAGES.level) return "ig-level-Beginner";
  if (message === GUIDE_MESSAGES.category) return "ig-category-Mixed";
  if (message === GUIDE_MESSAGES.focusLong) return "ig-focus";
  return null;
}

/** Suggested-answer text with [placeholders] highlighted, so it is clear what to personalise. */
function withPlaceholders(text: string): React.ReactNode[] {
  return text.split(/(\[[^\]\n]{1,80}\])/g).map((part, i) =>
    /^\[[^\]\n]{1,80}\]$/.test(part)
      ? <mark key={i} className="rounded bg-lavender-soft px-1 font-medium text-primary-deep">{part}</mark>
      : <React.Fragment key={i}>{part}</React.Fragment>);
}

/**
 * Interview Preparation, Get Suggestions mode: an interview guide for a role,
 * with suggested answers, why each one works, a pro tip per question and
 * practical interview tips. The whole guide is one AI request, sent only by the
 * Explore Interview Guide button: typing and choosing options never send one.
 */
export default function InterviewGuide({ state, onDraftChange, isLoading, error, cooldownSeconds, onGenerate, onClear, careers }: InterviewGuideProps) {
  const { draft, result } = state;
  const [formError, setFormError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const coolingDown = cooldownSeconds > 0;
  const stale = Boolean(result) && !guideMatchesDraft(result!.setup, draft);
  const hasData = Boolean(result) || Boolean(draft.role || draft.focus) || draft.experienceLevel !== "Beginner" || draft.category !== "Mixed";
  const errorField = fieldFor(formError);

  const set = (patch: Partial<GuideDraft>) => {
    setFormError(null);
    setCleared(false);
    onDraftChange({ ...draft, ...patch });
  };

  function clear() {
    setFormError(null);
    onClear();
    setCleared(true);
    document.getElementById("ig-role")?.focus();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    const checked = validateGuideSetup(draft);
    if (!checked.ok) {
      setFormError(checked.error);
      const id = fieldFor(checked.error);
      if (id) document.getElementById(id)?.focus();
      return;
    }
    setFormError(null);
    onGenerate(checked.value);
  }

  const fieldError = (id: string) => errorField === id && formError ? (
    <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formError}
    </p>
  ) : null;

  const announcement = cleared
    ? "Interview guide cleared."
    : isLoading
    ? ""
    : result
    ? `Your interview guide for ${result.guide.role} is ready: ${result.guide.questions.length} questions with suggested answers.`
    : "";

  const choice = <T extends string>(name: string, value: T, options: readonly T[], hints: Record<T, string>, onPick: (v: T) => void, columns: string) => (
    <div className={`grid grid-cols-1 gap-3 ${columns}`}>
      {options.map((o) => {
        const selected = value === o;
        return (
          <label key={o} htmlFor={`${name}-${o}`}
            className={`cl-press flex cursor-pointer items-start gap-3 rounded-control border p-3.5 ${
              selected ? "border-primary bg-lavender-soft/60" : "border-line bg-surface hover:border-lavender"
            } ${isLoading ? "cursor-not-allowed opacity-70" : ""}`}>
            <input id={`${name}-${o}`} type="radio" name={name} value={o} checked={selected} disabled={isLoading}
              onChange={() => onPick(o)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-primary)]" />
            <span>
              <span className="block text-sm font-semibold text-ink">{o}</span>
              <span className="block text-xs text-ink-muted">{hints[o]}</span>
            </span>
          </label>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6 animate-enter">
      <section className="cl-card cl-card-hero p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="cl-eyebrow">Interview Preparation · Get Suggestions</p>
          <h1 className="mt-2 text-heading font-bold text-ink">Interview Guide with Suggested Answers</h1>
          <p className="mt-2 text-ink-muted">
            Choose a role, your experience level and a question category to get likely interview questions with suggested answers,
            why each answer works, a pro tip for each one, and practical tips for the whole interview.
          </p>
        </div>
      </section>

      <section className="cl-card p-6 sm:p-8" aria-labelledby="ig-form-title">
        <h2 id="ig-form-title" className="font-display text-lg font-bold text-ink">Your interview guide</h2>
        <p className="mt-1 text-sm text-ink-muted">The job role is required; the focus area is optional.</p>

        {careers.length > 0 && (
          <div className="mt-5 rounded-control border border-line bg-canvas p-4" data-testid="ig-prefill">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
              Optional: prepare for a Career Finder match
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {careers.map((c, i) => (
                <button key={`${i}-${c.title}`} type="button" disabled={isLoading} onClick={() => set({ role: c.title.slice(0, GUIDE_LIMITS.role) })}
                  className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-lavender hover:text-primary-deep">
                  Use “{c.title}”
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={submit} noValidate className="mt-6 space-y-6">
          <div>
            <label htmlFor="ig-role" className="cl-label">Job role</label>
            <input id="ig-role" type="text" value={draft.role} maxLength={GUIDE_LIMITS.role} disabled={isLoading}
              onChange={(e) => set({ role: e.target.value })} placeholder="e.g., Junior Web Developer, Marketing Assistant"
              aria-invalid={errorField === "ig-role"} aria-describedby={errorField === "ig-role" ? "ig-role-error" : undefined}
              className={INPUT} />
            {fieldError("ig-role")}
          </div>

          <fieldset aria-describedby={errorField === "ig-level-Beginner" ? "ig-level-Beginner-error" : undefined}>
            <legend className="cl-label">Experience level</legend>
            {choice("ig-level", draft.experienceLevel, GUIDE_LEVELS, LEVEL_HINTS, (v) => set({ experienceLevel: v }), "sm:grid-cols-3")}
            {fieldError("ig-level-Beginner")}
          </fieldset>

          <fieldset aria-describedby={errorField === "ig-category-Mixed" ? "ig-category-Mixed-error" : undefined}>
            <legend className="cl-label">Question category</legend>
            {choice("ig-category", draft.category, GUIDE_CATEGORIES, CATEGORY_HINTS, (v) => set({ category: v }), "sm:grid-cols-2 lg:grid-cols-4")}
            {fieldError("ig-category-Mixed")}
          </fieldset>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="ig-focus" className="cl-label mb-0">Focus area <span className="font-normal text-ink-muted">(optional)</span></label>
              <span id="ig-focus-count" className="text-xs tabular-nums text-ink-muted">
                {draft.focus.length.toLocaleString()}/{GUIDE_LIMITS.focus.toLocaleString()}
              </span>
            </div>
            <textarea id="ig-focus" rows={2} value={draft.focus} maxLength={GUIDE_LIMITS.focus} disabled={isLoading}
              onChange={(e) => set({ focus: e.target.value })} placeholder="e.g., React and APIs, customer service, or key requirements from a job advert."
              aria-invalid={errorField === "ig-focus"} aria-describedby={errorField === "ig-focus" ? "ig-focus-count ig-focus-error" : "ig-focus-count"}
              className={`${INPUT} mt-2 resize-y`} />
            {fieldError("ig-focus")}
          </div>

          {formError && !errorField && (
            <p role="alert" className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{formError}
            </p>
          )}

          <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 text-xs text-ink-muted">
              <p className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                Your details are sent to Google Gemini to prepare the guide. They are not saved to an account; they stay in this browser tab until you clear them or close the tab.
              </p>
              {result && (
                <p className="flex items-start gap-2" id="ig-replace-note">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Preparing a new guide replaces the current one. Your mock interview is not affected.
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <button type="button" onClick={clear} disabled={isLoading || !hasData} className="cl-btn cl-btn-ghost" data-testid="ig-clear"
                aria-describedby="ig-clear-help">
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear guide
              </button>
              <span id="ig-clear-help" className="sr-only">Removes the details you entered and the guide from this browser tab. Your mock interview is not affected.</span>
              <button type="submit" id="ig-generate" disabled={isLoading || coolingDown} className="cl-btn cl-btn-primary shrink-0 px-6 py-3"
                aria-describedby={result ? "ig-replace-note" : undefined}>
                {isLoading ? (
                  <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Preparing guide...</>
                ) : coolingDown && error?.daily ? (
                  <span>Daily AI limit reached</span>
                ) : coolingDown ? (
                  <span>Try again in {cooldownSeconds}s</span>
                ) : (
                  <><span>{result ? "Prepare a new guide" : "Explore Interview Guide"}</span><ArrowRight className="h-4 w-4" aria-hidden="true" /></>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      {isLoading && (
        <section aria-busy="true" data-testid="ig-loading">
          <div role="status" className="cl-card p-5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Preparing your interview guide for {draft.role.trim() || "your role"}...</p>
                <p className="text-xs text-ink-muted">Writing questions, suggested answers, pro tips and interview tips.</p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
        </section>
      )}

      {!isLoading && error && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5" data-testid="ig-error">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">The interview guide wasn&apos;t prepared</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{error.message}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {error.daily
                ? "Your details are kept, so you can prepare the guide as soon as the daily limit resets."
                : `Your details are kept. You can try again${coolingDown ? ` in ${cooldownSeconds}s` : ""}.`}
              {result ? " Your previous guide is still shown below." : ""}
            </p>
          </div>
        </section>
      )}

      {!isLoading && !result && !error && (
        <section className="cl-card p-6 text-center" data-testid="ig-empty">
          <BookOpenCheck className="mx-auto h-8 w-8 text-lavender" aria-hidden="true" />
          <p className="mt-2 text-sm text-ink-muted">
            Your interview guide will appear here after you enter a job role and select Explore Interview Guide.
          </p>
        </section>
      )}

      {!isLoading && result && stale && (
        <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink" data-testid="ig-stale-note">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            This guide is for <strong>{result.guide.role}</strong> ({result.setup.experienceLevel}, {result.setup.category}), made before you
            changed the details above. Select Prepare a new guide to update it.
          </span>
        </p>
      )}

      {!isLoading && result && (
        <div className="space-y-6" data-testid="ig-result">
          <section className="cl-card cl-card-accent p-6 sm:p-8" aria-labelledby="ig-result-title">
            <h2 id="ig-result-title" tabIndex={-1} className="font-display text-lg font-bold text-ink focus:outline-none">
              Suggested answers for {result.guide.role}
            </h2>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Guide details">
              <li className="cl-badge">{result.setup.experienceLevel}</li>
              <li className="cl-badge">{result.setup.category}</li>
              <li className="cl-badge" data-testid="ig-count">{result.guide.questions.length} questions</li>
            </ul>
            {result.guide.overview && (
              <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-ink">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{result.guide.overview}</span>
              </p>
            )}
            <p className="mt-3 text-xs text-ink-muted">
              Use the suggested answers as a model, not a script: replace the <mark className="rounded bg-lavender-soft px-1 font-medium text-primary-deep">[highlighted placeholders]</mark> with
              your own real experience and say it in your own words. Ready to try? Switch to Test Yourself for a mock interview with feedback.
            </p>
          </section>

          <ol className="space-y-4 cl-stagger" aria-label="Interview questions with suggested answers">
            {result.guide.questions.map((q, index) => (
              <li key={q.id} className="cl-card p-5 sm:p-6" data-testid={`ig-question-${q.id}`}>
                <div className="flex items-start gap-3">
                  <span className="cl-icon-tile flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-sm font-bold" aria-hidden="true">{index + 1}</span>
                  <h3 className="pt-1 text-base font-semibold leading-snug text-ink">
                    <span className="sr-only">Question {index + 1}: </span>{q.question}
                  </h3>
                </div>
                <div className="mt-4 space-y-3 sm:pl-11">
                  <div className="rounded-control border border-line bg-canvas p-4">
                    <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary-deep">
                      <MessageSquareQuote className="h-4 w-4" aria-hidden="true" /> Suggested answer
                    </h4>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink" data-testid={`ig-answer-${q.id}`}>{withPlaceholders(q.suggestedAnswer)}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-control bg-lavender-soft/50 p-4">
                      <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary-deep">
                        <Target className="h-4 w-4" aria-hidden="true" /> Why this answer works
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink" data-testid={`ig-why-${q.id}`}>{q.whyItWorks}</p>
                    </div>
                    <div className="rounded-control border border-amber-200 bg-amber-50/70 p-4">
                      <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800">
                        <Lightbulb className="h-4 w-4" aria-hidden="true" /> Pro tip
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink" data-testid={`ig-tip-${q.id}`}>{q.proTip}</p>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <section className="cl-card p-6 sm:p-8" aria-labelledby="ig-tips-title" data-testid="ig-tips">
            <h2 id="ig-tips-title" className="font-display text-lg font-bold text-ink">Interview Success Tips</h2>
            <p className="mt-1 text-sm text-ink-muted">Practical steps for before, during and after your interview.</p>
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {TIP_SECTIONS.map((s) => {
                const Icon = s.icon;
                return (
                  <section key={s.id} className="rounded-control border border-line bg-surface p-5" aria-labelledby={`ig-tips-${s.id}-title`} data-testid={`ig-tips-${s.id}`}>
                    <h3 id={`ig-tips-${s.id}-title`} className="flex items-center gap-3 text-sm font-bold text-ink">
                      <span className={`${s.tone} flex h-9 w-9 shrink-0 items-center justify-center rounded-control`}>
                        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      {s.title}
                    </h3>
                    <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink">
                      {result.guide.tips[s.id].map((tip, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${s.id === "mistakes" ? "bg-amber-500" : "bg-primary"}`} aria-hidden="true" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
  );
}
