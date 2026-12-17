import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Info,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
  Trash2,
} from "lucide-react";
import InterviewFeedback from "./InterviewFeedback";
import {
  INTERVIEW_LEVELS,
  INTERVIEW_LIMITS,
  INTERVIEW_TYPES,
  validateAnswerInput,
  validateInterviewSetup,
  type InterviewSetup,
  type InterviewType,
} from "../shared/interviewInputs";
import { reviewIsOutdated, setupMatchesDraft, type InterviewDraft, type InterviewState } from "../lib/interview";
import type { ToolError } from "../lib/tools";
import type { CareerRecommendation } from "../types/career";
import type { InterviewQuestion } from "../types/interview";

interface InterviewPrepProps {
  state: InterviewState;
  onDraftChange: (draft: InterviewDraft) => void;
  /** Questions are being generated. */
  isGenerating: boolean;
  generateError: ToolError | null;
  cooldownSeconds: number;
  onGenerate: (setup: InterviewSetup) => void;
  /** Empties the form, questions, answers and feedback (also removed from session storage). */
  onClear: () => void;
  /** Optional prefill: Career Finder matches (empty when there are none). */
  careers: CareerRecommendation[];
  onUseCareer: (career: CareerRecommendation) => void;
  onAnswerChange: (questionId: string, text: string) => void;
  onRequestFeedback: (question: InterviewQuestion) => void;
  /** The question whose answer is being reviewed (one at a time), or null. */
  reviewingId: string | null;
  feedbackErrors: Record<string, ToolError>;
}

const INPUT = "cl-input aria-[invalid=true]:border-red-500";

const TYPE_HINTS: Record<InterviewType, string> = {
  Technical: "Role knowledge, tools and problem-solving",
  "HR / Behavioral": "Teamwork, motivation and real situations",
  Mixed: "A balance of both, like most real interviews",
};

/** Which field a validation message is about (for focus and aria-invalid). */
function fieldFor(message: string | null): string | null {
  if (!message) return null;
  if (/job role/i.test(message)) return "iv-role";
  if (/experience level/i.test(message)) return "iv-level";
  if (/interview type/i.test(message)) return "iv-type-Mixed";
  if (/focus/i.test(message)) return "iv-focus";
  return null;
}

/**
 * Interview Preparation: practice questions for a role, the user's own
 * answers, and structured feedback on each answer. Works on its own; a Career
 * Finder match can optionally fill in the role. AI requests are sent only by
 * the Generate and Get feedback buttons.
 */
export default function InterviewPrep({
  state, onDraftChange, isGenerating, generateError, cooldownSeconds, onGenerate, onClear, careers, onUseCareer,
  onAnswerChange, onRequestFeedback, reviewingId, feedbackErrors,
}: InterviewPrepProps) {
  const { draft, session } = state;
  const [formError, setFormError] = useState<string | null>(null);
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});
  const [cleared, setCleared] = useState(false);

  const busy = isGenerating || reviewingId !== null;
  const coolingDown = cooldownSeconds > 0;
  const stale = Boolean(session) && !setupMatchesDraft(session!.setup, draft);
  const hasData = Boolean(session) || Boolean(draft.role || draft.experienceLevel || draft.focus || draft.source) || draft.interviewType !== "Mixed";
  const errorField = fieldFor(formError);

  const set = (patch: Partial<InterviewDraft>) => {
    setFormError(null);
    setCleared(false);
    onDraftChange({ ...draft, ...patch });
  };

  function clear() {
    setFormError(null);
    setAnswerErrors({});
    onClear();
    setCleared(true);
    document.getElementById("iv-role")?.focus();
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const checked = validateInterviewSetup(draft);
    if (!checked.ok) {
      setFormError(checked.error);
      const id = fieldFor(checked.error);
      if (id) document.getElementById(id)?.focus();
      return;
    }
    setFormError(null);
    setAnswerErrors({});
    onGenerate(checked.value);
  }

  function requestFeedback(question: InterviewQuestion) {
    if (!session) return;
    const answer = session.answers[question.id] ?? "";
    // Same rules as the server: an answer that cannot get useful feedback is never sent.
    const checked = validateAnswerInput({ ...session.setup, question: question.question, category: question.category, answer });
    if (!checked.ok) {
      setAnswerErrors((m) => ({ ...m, [question.id]: checked.error }));
      document.getElementById(`iv-answer-${question.id}`)?.focus();
      return;
    }
    setAnswerErrors((m) => {
      const { [question.id]: _removed, ...rest } = m;
      return rest;
    });
    onRequestFeedback(question);
  }

  const fieldError = (id: string) => errorField === id && formError ? (
    <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formError}
    </p>
  ) : null;

  const reviewedCount = session ? session.result.questions.filter((q) => session.reviews[q.id]).length : 0;
  const announcement = cleared
    ? "Interview preparation cleared."
    : reviewingId
    ? ""
    : !isGenerating && session
    ? `${session.result.questions.length} interview questions for ${session.result.role} are ready. ${reviewedCount} reviewed.`
    : "";

  return (
    <div className="space-y-6 animate-enter">
      <section className="cl-card cl-card-hero p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="cl-eyebrow">Interview Preparation</p>
          <h1 className="mt-2 text-heading font-bold text-ink">Practice Interviews with AI Feedback</h1>
          <p className="mt-2 text-ink-muted">
            Choose a role and interview type to get realistic practice questions. Write your own answers and get
            constructive feedback on each one, with a stronger sample answer to learn from. Works on its own: no other tool is needed.
          </p>
        </div>
      </section>

      <section className="cl-card p-6 sm:p-8" aria-labelledby="iv-form-title">
        <h2 id="iv-form-title" className="font-display text-lg font-bold text-ink">Your interview</h2>
        <p className="mt-1 text-sm text-ink-muted">The job role and interview type are required; the rest is optional.</p>

        {careers.length > 0 && (
          <div className="mt-5 rounded-control border border-line bg-canvas p-4" data-testid="iv-prefill">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
              Optional: practice for a Career Finder match
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">Fills in the job role. You can edit everything before generating questions.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {careers.map((c, i) => (
                <button key={`${i}-${c.title}`} type="button" disabled={busy} onClick={() => { setFormError(null); onUseCareer(c); }}
                  className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-lavender hover:text-primary-deep">
                  Use “{c.title}”
                </button>
              ))}
            </div>
          </div>
        )}
        {draft.source && (
          <p className="mt-4 flex items-start gap-2 rounded-control border border-lavender bg-lavender-soft/50 px-3.5 py-3 text-sm text-ink" data-testid="iv-prefill-note">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Prefilled from {draft.source}. Review and edit the details before generating questions.</span>
          </p>
        )}

        <form onSubmit={submit} noValidate className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="iv-role" className="cl-label">Job role</label>
              <input id="iv-role" type="text" value={draft.role} maxLength={INTERVIEW_LIMITS.role} disabled={busy}
                onChange={(e) => set({ role: e.target.value, source: null })} placeholder="e.g., Junior Data Analyst, Frontend Developer"
                aria-invalid={errorField === "iv-role"} aria-describedby={errorField === "iv-role" ? "iv-role-error" : undefined}
                className={INPUT} />
              {fieldError("iv-role")}
            </div>
            <div>
              <label htmlFor="iv-level" className="cl-label">Experience level <span className="font-normal text-ink-muted">(optional)</span></label>
              <select id="iv-level" value={draft.experienceLevel} disabled={busy} onChange={(e) => set({ experienceLevel: e.target.value })}
                aria-invalid={errorField === "iv-level"} aria-describedby={errorField === "iv-level" ? "iv-level-error" : undefined} className={INPUT}>
                <option value="">Not specified</option>
                {INTERVIEW_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              {fieldError("iv-level")}
            </div>
          </div>

          <fieldset aria-describedby={errorField === "iv-type-Mixed" ? "iv-type-Mixed-error" : undefined}>
            <legend className="cl-label">Interview type</legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {INTERVIEW_TYPES.map((t) => {
                const selected = draft.interviewType === t;
                return (
                  <label key={t} htmlFor={`iv-type-${t === "HR / Behavioral" ? "HR" : t}`}
                    className={`cl-press flex cursor-pointer items-start gap-3 rounded-control border p-3.5 ${
                      selected ? "border-primary bg-lavender-soft/60" : "border-line bg-surface hover:border-lavender"
                    } ${busy ? "cursor-not-allowed opacity-70" : ""}`}>
                    <input id={`iv-type-${t === "HR / Behavioral" ? "HR" : t}`} type="radio" name="iv-type" value={t} checked={selected} disabled={busy}
                      onChange={() => set({ interviewType: t })} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-primary)]" />
                    <span>
                      <span className="block text-sm font-semibold text-ink">{t}</span>
                      <span className="block text-xs text-ink-muted">{TYPE_HINTS[t]}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {fieldError("iv-type-Mixed")}
          </fieldset>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="iv-focus" className="cl-label mb-0">Topics or job details to focus on <span className="font-normal text-ink-muted">(optional)</span></label>
              <span id="iv-focus-count" className="text-xs tabular-nums text-ink-muted">
                {draft.focus.length.toLocaleString()}/{INTERVIEW_LIMITS.focus.toLocaleString()}
              </span>
            </div>
            <textarea id="iv-focus" rows={3} value={draft.focus} maxLength={INTERVIEW_LIMITS.focus} disabled={busy}
              onChange={(e) => set({ focus: e.target.value })} placeholder="e.g., SQL and dashboards, or paste key requirements from a job advert."
              aria-invalid={errorField === "iv-focus"} aria-describedby={errorField === "iv-focus" ? "iv-focus-count iv-focus-error" : "iv-focus-count"}
              className={`${INPUT} mt-2 resize-y`} />
            {fieldError("iv-focus")}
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
                Your details and answers are reviewed by Google Gemini. They are not saved to an account; they stay in this browser tab until you clear them or close the tab.
              </p>
              <p className="flex items-start gap-2" data-testid="iv-privacy-note">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                Avoid personal details such as your full name, contact details or confidential employer information.
              </p>
              {session && (
                <p className="flex items-start gap-2" id="iv-replace-note">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  Generating new questions replaces the current questions, your answers and their feedback.
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <button type="button" onClick={clear} disabled={busy || !hasData} className="cl-btn cl-btn-ghost"
                aria-describedby="iv-clear-help" data-testid="iv-clear">
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear all
              </button>
              <span id="iv-clear-help" className="sr-only">Removes the details you entered, the questions, your answers and their feedback from this browser tab.</span>
              <button type="submit" disabled={busy || coolingDown} className="cl-btn cl-btn-primary shrink-0 px-6 py-3"
                aria-describedby={session ? "iv-replace-note" : undefined}>
                {isGenerating ? (
                  <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Generating...</>
                ) : coolingDown && generateError?.daily ? (
                  <span>Daily AI limit reached</span>
                ) : coolingDown ? (
                  <span>Try again in {cooldownSeconds}s</span>
                ) : (
                  <><span>{session ? "Generate new questions" : "Generate questions"}</span><ArrowRight className="h-4 w-4" aria-hidden="true" /></>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      {isGenerating && (
        <section className="space-y-4" aria-busy="true">
          <div role="status" className="cl-card p-5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Preparing interview questions for {draft.role.trim() || "your role"}...</p>
                <p className="text-xs text-ink-muted">Choosing realistic, role-specific questions with tips for each one.</p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
        </section>
      )}

      {!isGenerating && generateError && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5" data-testid="iv-generate-error">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">The questions weren&apos;t generated</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{generateError.message}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {generateError.daily
                ? "Your details are kept, so you can generate questions as soon as the daily limit resets."
                : `Your details are kept. You can try again${coolingDown ? ` in ${cooldownSeconds}s` : ""}.`}
            </p>
          </div>
        </section>
      )}

      {!isGenerating && !session && !generateError && (
        <section className="cl-card p-6 text-center" data-testid="iv-empty">
          <MessageSquareText className="mx-auto h-8 w-8 text-lavender" aria-hidden="true" />
          <p className="mt-2 text-sm text-ink-muted">
            Your practice questions will appear here after you enter a job role and select Generate questions.
          </p>
        </section>
      )}

      {!isGenerating && session && stale && (
        <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink" data-testid="iv-stale-note">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            These questions are for <strong>{session.result.role}</strong> ({session.setup.interviewType}), made before you changed the details above.
            Select Generate new questions to update them.
          </span>
        </p>
      )}

      {!isGenerating && session && (
        <section className="space-y-4" aria-labelledby="iv-questions-title" data-testid="iv-questions">
          <div className="cl-card cl-card-accent p-6 sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 id="iv-questions-title" className="font-display text-lg font-bold text-ink">Your practice questions</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Interview details">
                  <li className="cl-badge">{session.result.role}</li>
                  <li className="cl-badge">{session.setup.interviewType}</li>
                  {session.setup.experienceLevel && <li className="cl-badge">{session.setup.experienceLevel}</li>}
                </ul>
              </div>
              <p className="shrink-0 text-sm font-semibold text-ink-muted" data-testid="iv-progress">
                {reviewedCount} of {session.result.questions.length} answers reviewed
              </p>
            </div>
            {session.result.overview && (
              <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-ink">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{session.result.overview}</span>
              </p>
            )}
            <p className="mt-3 text-xs text-ink-muted">Answer as you would in the interview, then select Get feedback. Answers are reviewed one at a time.</p>
          </div>

          <ol className="space-y-4">
            {session.result.questions.map((q, index) => {
              const answer = session.answers[q.id] ?? "";
              const review = session.reviews[q.id];
              const outdated = reviewIsOutdated(session, q.id);
              const reviewing = reviewingId === q.id;
              const otherReviewing = reviewingId !== null && !reviewing;
              const upToDate = Boolean(review) && !outdated;
              const error = feedbackErrors[q.id];
              const answerError = answerErrors[q.id];
              const describedBy = [`iv-count-${q.id}`, answerError ? `iv-answer-error-${q.id}` : "", otherReviewing || upToDate ? `iv-feedback-help-${q.id}` : ""]
                .filter(Boolean).join(" ");
              return (
                <li key={q.id}>
                  <article className="cl-card p-5 sm:p-6" aria-labelledby={`iv-q-${q.id}`} data-question={q.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-muted">Question {index + 1}</span>
                      <span className={`cl-badge ${q.category === "Technical" ? "" : "bg-canvas text-ink"}`}>{q.category}</span>
                      {review && !outdated && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Reviewed
                        </span>
                      )}
                    </div>
                    <h3 id={`iv-q-${q.id}`} className="mt-2 font-display text-base font-bold leading-snug text-ink">{q.question}</h3>

                    {(q.whatTheyAssess || q.answerTip) && (
                      <details className="mt-3 rounded-control border border-line bg-canvas px-4 py-3 text-sm">
                        <summary className="cursor-pointer font-semibold text-primary-deep">What they&apos;re assessing and a tip</summary>
                        {q.whatTheyAssess && <p className="mt-2 leading-relaxed text-ink"><span className="font-semibold">Assessing: </span>{q.whatTheyAssess}</p>}
                        {q.answerTip && <p className="mt-1.5 leading-relaxed text-ink"><span className="font-semibold">Tip: </span>{q.answerTip}</p>}
                      </details>
                    )}

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <label htmlFor={`iv-answer-${q.id}`} className="cl-label mb-0">Your answer</label>
                        <span id={`iv-count-${q.id}`} className="text-xs tabular-nums text-ink-muted">
                          {answer.length.toLocaleString()}/{INTERVIEW_LIMITS.answer.toLocaleString()}
                        </span>
                      </div>
                      <textarea id={`iv-answer-${q.id}`} rows={5} value={answer} maxLength={INTERVIEW_LIMITS.answer} disabled={reviewing}
                        onChange={(e) => {
                          if (answerError) setAnswerErrors((m) => { const { [q.id]: _r, ...rest } = m; return rest; });
                          onAnswerChange(q.id, e.target.value);
                        }}
                        placeholder="Write your answer here, as you would say it in the interview."
                        aria-invalid={Boolean(answerError)} aria-describedby={describedBy} className={`${INPUT} mt-2 resize-y`} />
                      {answerError && (
                        <p id={`iv-answer-error-${q.id}`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{answerError}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p id={`iv-feedback-help-${q.id}`} className="text-xs text-ink-muted">
                        {otherReviewing
                          ? "Another answer is being reviewed. Answers are reviewed one at a time."
                          : upToDate
                          ? "Feedback below is for this answer. Edit your answer to get new feedback."
                          : ""}
                      </p>
                      <button type="button" onClick={() => requestFeedback(q)}
                        disabled={reviewing || otherReviewing || isGenerating || coolingDown || upToDate}
                        className="cl-btn cl-btn-secondary shrink-0 self-start sm:self-auto" data-testid={`iv-feedback-${q.id}`}>
                        {reviewing ? (
                          <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Reviewing your answer...</>
                        ) : coolingDown && error?.daily ? (
                          <span>Daily AI limit reached</span>
                        ) : coolingDown ? (
                          <span>Try again in {cooldownSeconds}s</span>
                        ) : (
                          <><MessageSquareText className="h-4 w-4 text-primary" aria-hidden="true" /><span>{review ? "Get new feedback" : "Get feedback"}</span></>
                        )}
                      </button>
                    </div>

                    {reviewing && (
                      <div role="status" className="mt-4 rounded-control border border-line bg-canvas p-4">
                        <p className="text-sm font-semibold text-ink">Reviewing your answer...</p>
                        <p className="text-xs text-ink-muted">Checking relevance, depth, structure and examples.</p>
                        <div className="cl-loading-bar mt-3" aria-hidden="true" />
                      </div>
                    )}

                    {!reviewing && error && (
                      <div role="alert" className="mt-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" data-testid={`iv-feedback-error-${q.id}`}>
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                        <span>
                          {error.message}{" "}
                          {error.daily
                            ? "Your answer is kept, so you can ask for feedback as soon as the daily limit resets."
                            : `Your answer is kept. You can try again${coolingDown ? ` in ${cooldownSeconds}s` : ""}.`}
                        </span>
                      </div>
                    )}

                    {!reviewing && review && (
                      <section className="mt-5 border-t border-line pt-5" aria-labelledby={`iv-fb-title-${q.id}`}>
                        <h4 id={`iv-fb-title-${q.id}`} className="font-display text-base font-bold text-ink">Feedback on your answer</h4>
                        {outdated && (
                          <p className="mt-2 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-ink" data-testid={`iv-outdated-${q.id}`}>
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                            <span>This feedback is for an earlier version of your answer. Select Get new feedback to review your changes.</span>
                          </p>
                        )}
                        <div className="mt-3">
                          <InterviewFeedback feedback={review.feedback} idPrefix={`iv-fb-${q.id}`} />
                        </div>
                      </section>
                    )}
                  </article>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
  );
}
