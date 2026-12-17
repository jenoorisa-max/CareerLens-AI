import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Info,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import InterviewFeedback from "./InterviewFeedback";
import {
  INTERVIEW_LEVELS,
  INTERVIEW_LIMITS,
  INTERVIEW_TYPES,
  validateInterviewSetup,
  type InterviewSetup,
  type InterviewType,
} from "../shared/interviewInputs";
import {
  answerChangedSinceReport,
  answerNotEvaluated,
  answeredCount,
  checkAnswersForEvaluation,
  evaluatedCount,
  needsEvaluation,
  setupMatchesDraft,
  type InterviewDraft,
  type InterviewState,
} from "../lib/interview";
import type { ToolError } from "../lib/tools";
import type { CareerRecommendation } from "../types/career";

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
  /** Typing only updates the answer in this tab: it never sends a request. */
  onAnswerChange: (questionId: string, text: string) => void;
  /** All answers are being evaluated (one request). */
  isEvaluating: boolean;
  evaluateError: ToolError | null;
  /** Evaluates every answered question in one request (answers already checked here). */
  onEvaluate: () => void;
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
 * answers, and one report that evaluates all of them together. Works on its
 * own; a Career Finder match can optionally fill in the role. AI requests are
 * sent only by Generate questions and Evaluate My Interview: two requests for a
 * complete interview.
 */
export default function InterviewPrep({
  state, onDraftChange, isGenerating, generateError, cooldownSeconds, onGenerate, onClear, careers, onUseCareer,
  onAnswerChange, isEvaluating, evaluateError, onEvaluate,
}: InterviewPrepProps) {
  const { draft, session } = state;
  const [formError, setFormError] = useState<string | null>(null);
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});
  const [evaluateCheck, setEvaluateCheck] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);

  const busy = isGenerating || isEvaluating;
  const coolingDown = cooldownSeconds > 0;
  // The free daily quota is shared: after it runs out, both AI buttons say so.
  const dailyLimit = Boolean(generateError?.daily || evaluateError?.daily);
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
    setEvaluateCheck(null);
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
    setEvaluateCheck(null);
    onGenerate(checked.value);
  }

  function evaluate() {
    if (!session) return;
    // Same rules as the server: nothing that cannot get useful feedback is sent.
    const checked = checkAnswersForEvaluation(session);
    if (!checked.ok) {
      setAnswerErrors(checked.questionErrors);
      setEvaluateCheck(checked.error);
      const first = session.result.questions.find((q) => checked.questionErrors[q.id]) ?? (answeredCount(session) === 0 ? session.result.questions[0] : undefined);
      document.getElementById(first ? `iv-answer-${first.id}` : "iv-evaluate-btn")?.focus();
      return;
    }
    setAnswerErrors({});
    setEvaluateCheck(null);
    onEvaluate();
  }

  const fieldError = (id: string) => errorField === id && formError ? (
    <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formError}
    </p>
  ) : null;

  const total = session ? session.result.questions.length : 0;
  const answered = session ? answeredCount(session) : 0;
  const evaluated = session ? evaluatedCount(session) : 0;
  const report = session?.report ?? null;
  const canEvaluate = Boolean(session) && needsEvaluation(session!);
  const announcement = cleared
    ? "Interview preparation cleared."
    : isGenerating || isEvaluating
    ? ""
    : report
    ? `Your interview report is ready: ${evaluated} of ${total} answers evaluated.`
    : session
    ? `${total} interview questions for ${session.result.role} are ready.`
    : "";

  return (
    <div className="space-y-6 animate-enter">
      <section className="cl-card cl-card-hero p-6 sm:p-8">
        <div className="max-w-2xl">
          <p className="cl-eyebrow">Interview Preparation</p>
          <h1 className="mt-2 text-heading font-bold text-ink">Practice Interviews with AI Feedback</h1>
          <p className="mt-2 text-ink-muted">
            Choose a role and interview type to get realistic practice questions. Write your own answers, then get one
            interview report with constructive feedback and a stronger sample answer for each. Works on its own: no other tool is needed.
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
                  Generating new questions replaces the current questions, your answers and your report.
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <button type="button" onClick={clear} disabled={busy || !hasData} className="cl-btn cl-btn-ghost"
                aria-describedby="iv-clear-help" data-testid="iv-clear">
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear all
              </button>
              <span id="iv-clear-help" className="sr-only">Removes the details you entered, the questions, your answers and your report from this browser tab.</span>
              <button type="submit" disabled={busy || coolingDown} className="cl-btn cl-btn-primary shrink-0 px-6 py-3"
                aria-describedby={session ? "iv-replace-note" : undefined}>
                {isGenerating ? (
                  <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Generating...</>
                ) : coolingDown && dailyLimit ? (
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
                {answered} of {total} answered
              </p>
            </div>
            {session.result.overview && (
              <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-ink">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{session.result.overview}</span>
              </p>
            )}
            <p className="mt-3 text-xs text-ink-muted">
              Answer as you would in the interview, then select Evaluate My Interview below. All your answers are evaluated
              together; questions you leave empty are skipped.
            </p>
          </div>

          <ol className="space-y-4">
            {session.result.questions.map((q, index) => {
              const answer = session.answers[q.id] ?? "";
              const answerError = answerErrors[q.id];
              const evaluatedNow = Boolean(report?.feedback[q.id]) && !answerChangedSinceReport(session, q.id);
              const changed = Boolean(report) && answerChangedSinceReport(session, q.id);
              const describedBy = [`iv-count-${q.id}`, answerError ? `iv-answer-error-${q.id}` : ""].filter(Boolean).join(" ");
              return (
                <li key={q.id}>
                  <article className="cl-card p-5 sm:p-6" aria-labelledby={`iv-q-${q.id}`} data-question={q.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-muted">Question {index + 1}</span>
                      <span className={`cl-badge ${q.category === "Technical" ? "" : "bg-canvas text-ink"}`}>{q.category}</span>
                      {evaluatedNow && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700" data-testid={`iv-evaluated-${q.id}`}>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Evaluated
                        </span>
                      )}
                      {changed && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800" data-testid={`iv-changed-${q.id}`}>
                          <Info className="h-3.5 w-3.5" aria-hidden="true" /> Changed since your report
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
                      <textarea id={`iv-answer-${q.id}`} rows={5} value={answer} maxLength={INTERVIEW_LIMITS.answer} disabled={isEvaluating}
                        onChange={(e) => {
                          if (answerError) setAnswerErrors((m) => { const { [q.id]: _r, ...rest } = m; return rest; });
                          if (evaluateCheck) setEvaluateCheck(null);
                          onAnswerChange(q.id, e.target.value);
                        }}
                        placeholder="Write your answer here, as you would say it in the interview. Leave it empty to skip this question."
                        aria-invalid={Boolean(answerError)} aria-describedby={describedBy} className={`${INPUT} mt-2 resize-y`} />
                      {answerError && (
                        <p id={`iv-answer-error-${q.id}`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{answerError}
                        </p>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>

          <section className="cl-card p-5 sm:p-6" aria-labelledby="iv-evaluate-title" data-testid="iv-evaluate-panel">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 id="iv-evaluate-title" className="font-display text-base font-bold text-ink">Evaluate your interview</h3>
                <p id="iv-evaluate-help" className="mt-1 text-sm text-ink-muted">
                  {isEvaluating
                    ? "Your answers can't be edited until the evaluation finishes."
                    : report && !canEvaluate
                    ? "Your report below is up to date. Edit an answer to evaluate your interview again."
                    : report
                    ? "You changed answers since your report. Evaluate again to update it."
                    : `${answered} of ${total} questions answered. All answers are evaluated together; unanswered questions are skipped.`}
                </p>
              </div>
              <button id="iv-evaluate-btn" type="button" onClick={evaluate} aria-describedby="iv-evaluate-help"
                disabled={isEvaluating || isGenerating || coolingDown || !canEvaluate}
                className="cl-btn cl-btn-primary shrink-0 px-6 py-3" data-testid="iv-evaluate">
                {isEvaluating ? (
                  <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Evaluating...</>
                ) : coolingDown && dailyLimit ? (
                  <span>Daily AI limit reached</span>
                ) : coolingDown ? (
                  <span>Try again in {cooldownSeconds}s</span>
                ) : (
                  <><ClipboardCheck className="h-4 w-4" aria-hidden="true" /><span>{report ? "Re-evaluate My Interview" : "Evaluate My Interview"}</span></>
                )}
              </button>
            </div>

            {evaluateCheck && !isEvaluating && (
              <p role="alert" className="mt-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700" data-testid="iv-evaluate-check">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{evaluateCheck}
              </p>
            )}

            {isEvaluating && (
              <div role="status" className="mt-4 rounded-control border border-line bg-canvas p-4" aria-busy="true">
                <p className="text-sm font-semibold text-ink">Evaluating your interview ({answered} {answered === 1 ? "answer" : "answers"})...</p>
                <p className="text-xs text-ink-muted">Checking each answer for relevance, depth, structure and examples. This usually takes 10 to 30 seconds.</p>
                <div className="cl-loading-bar mt-3" aria-hidden="true" />
              </div>
            )}

            {!isEvaluating && evaluateError && (
              <div role="alert" className="mt-4 flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" data-testid="iv-evaluate-error">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>
                  <span className="font-semibold">Your interview wasn&apos;t evaluated. </span>
                  {evaluateError.message}{" "}
                  {evaluateError.daily
                    ? "Your answers are kept, so you can evaluate them as soon as the daily limit resets."
                    : `Your answers are kept. You can try again${coolingDown ? ` in ${cooldownSeconds}s` : ""}.`}
                </span>
              </div>
            )}
          </section>
        </section>
      )}

      {!isGenerating && session && report && (
        <section className="space-y-4" aria-labelledby="iv-report-title" data-testid="iv-report">
          <div className="cl-card cl-card-hero p-6 sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="cl-eyebrow">Interview report</p>
                <h2 id="iv-report-title" tabIndex={-1} className="mt-1 font-display text-lg font-bold text-ink focus:outline-none">
                  Your interview report: {session.result.role}
                </h2>
              </div>
              <p className="shrink-0 text-sm font-semibold text-ink-muted" data-testid="iv-report-count">
                {evaluated} of {total} answers evaluated
              </p>
            </div>

            {canEvaluate && !isEvaluating && (
              <p className="mt-4 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-ink" data-testid="iv-report-outdated">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>Some answers changed or were not evaluated after this report. Select Re-evaluate My Interview to update it.</span>
              </p>
            )}

            {report.summary && <p className="mt-4 leading-relaxed text-ink" data-testid="iv-report-summary">{report.summary}</p>}

            {report.priorities.length > 0 && (
              <div className="mt-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Target className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> Focus on next
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink">
                  {report.priorities.map((item, i) => (
                    <li key={`${i}-${item}`} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-pill bg-lavender" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <ol className="space-y-4">
            {session.result.questions.map((q, index) => {
              const feedback = report.feedback[q.id];
              const evaluatedAnswer = report.answers[q.id] ?? "";
              const changed = answerChangedSinceReport(session, q.id);
              return (
                <li key={q.id}>
                  <article className="cl-card p-5 sm:p-6" aria-labelledby={`iv-r-${q.id}`} data-report-question={q.id}>
                    <p className="text-xs font-semibold text-ink-muted">Question {index + 1} · {q.category}</p>
                    <h3 id={`iv-r-${q.id}`} className="mt-1 font-display text-base font-bold leading-snug text-ink">{q.question}</h3>

                    {feedback ? (
                      <>
                        {changed && (
                          <p className="mt-3 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-ink" data-testid={`iv-outdated-${q.id}`}>
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                            <span>You edited this answer after it was evaluated. This feedback is for the earlier version.</span>
                          </p>
                        )}
                        <details className="mt-3 rounded-control border border-line bg-canvas px-4 py-3 text-sm">
                          <summary className="cursor-pointer font-semibold text-primary-deep">Your answer, as evaluated</summary>
                          <p className="mt-2 whitespace-pre-line leading-relaxed text-ink">{evaluatedAnswer}</p>
                        </details>
                        <div className="mt-4">
                          <InterviewFeedback feedback={feedback} idPrefix={`iv-fb-${q.id}`} />
                        </div>
                      </>
                    ) : answerNotEvaluated(session, q.id) ? (
                      <p className="mt-3 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-ink" data-testid={`iv-not-evaluated-${q.id}`}>
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>This answer could not be evaluated this time. Your answer is kept; select Re-evaluate My Interview to try again.</span>
                      </p>
                    ) : changed ? (
                      <p className="mt-3 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-ink" data-testid={`iv-new-answer-${q.id}`}>
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                        <span>You answered this after the report was made. Select Re-evaluate My Interview to include it.</span>
                      </p>
                    ) : (
                      <p className="mt-3 text-sm text-ink-muted" data-testid={`iv-skipped-${q.id}`}>
                        Not answered, so it was skipped. No feedback is given for questions without an answer.
                      </p>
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
