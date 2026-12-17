// Interview Preparation in the browser: the form draft, the generated
// questions, the user's answers and the report that evaluates them all at
// once, request bodies and persistence. No React and no requests (App.tsx sends them through the shared
// request coordinator, so the global cooldown and duplicate protection apply).
//
// Stored in sessionStorage under its own key (per browser tab, cleared when
// the tab is closed), never sent to a server except as the user's own request.
import {
  EVALUATION_MESSAGES,
  INTERVIEW_LEVELS,
  INTERVIEW_LIMITS,
  INTERVIEW_TYPES,
  answerProblem,
  validateInterviewSetup,
  type EvaluationItem,
  type InterviewSetup,
  type InterviewType,
} from "../shared/interviewInputs";
import {
  checkAnswerFeedbackShape,
  checkInterviewQuestionsShape,
  isUsableFeedback,
  sanitizeAnswerFeedback,
  sanitizeInterviewEvaluation,
  sanitizeQuestionSet,
} from "../shared/interviewResults";
import type { AnswerFeedback, InterviewEvaluation, InterviewQuestionSet } from "../types/interview";

export interface InterviewDraft extends InterviewSetup {
  /** Where the role was prefilled from (shown as a note), or null. */
  source: string | null;
}

/** One evaluation of the whole interview, with the exact answers it evaluated. */
export interface InterviewReport {
  /** Every question's answer when it was evaluated ("" = not answered, so skipped). */
  answers: Record<string, string>;
  summary: string;
  priorities: string[];
  /** Feedback per question id, only for answers that were evaluated. */
  feedback: Record<string, AnswerFeedback>;
}

export interface InterviewSession {
  setup: InterviewSetup;
  result: InterviewQuestionSet;
  /** The user's current answer text per question id. */
  answers: Record<string, string>;
  /** The latest evaluation of the interview, or null before the first one. */
  report: InterviewReport | null;
}

export interface InterviewState {
  draft: InterviewDraft;
  session: InterviewSession | null;
}

export const EMPTY_INTERVIEW_DRAFT: InterviewDraft = {
  role: "", experienceLevel: "", interviewType: "Mixed", focus: "", source: null,
};

export const INITIAL_INTERVIEW: InterviewState = { draft: EMPTY_INTERVIEW_DRAFT, session: null };

// ---------------------------------------------------------------------------
// Requests (one key each for the shared coordinator)
// ---------------------------------------------------------------------------

export const INTERVIEW_QUESTIONS_KEY = "interview-questions";
/** The whole interview is evaluated in one request. */
export const INTERVIEW_EVALUATE_KEY = "interview-evaluate";

export function questionsRequest(setup: InterviewSetup) {
  return { mode: "questions" as const, details: setup };
}

/** The answered questions, in order. Unanswered (empty) ones are skipped, never sent. */
export function answeredItems(session: InterviewSession): EvaluationItem[] {
  return session.result.questions
    .map((q) => ({ id: q.id, question: q.question, category: q.category, answer: (session.answers[q.id] ?? "").trim() }))
    .filter((item) => item.answer);
}

/** One request for the whole interview: every answered question with its answer. */
export function evaluationRequest(session: InterviewSession) {
  const { role, experienceLevel, interviewType } = session.setup;
  return { mode: "evaluate" as const, details: { role, experienceLevel, interviewType, items: answeredItems(session) } };
}

export type AnswersCheck =
  | { ok: true; items: EvaluationItem[] }
  | { ok: false; error: string; questionErrors: Record<string, string> };

/**
 * The same rules the server applies, checked before anything is sent: at least
 * one answer, each answer long enough to be useful, and a total size limit.
 */
export function checkAnswersForEvaluation(session: InterviewSession): AnswersCheck {
  const items = answeredItems(session);
  if (items.length === 0) return { ok: false, error: EVALUATION_MESSAGES.noAnswers, questionErrors: {} };
  const questionErrors: Record<string, string> = {};
  for (const item of items) {
    const problem = answerProblem(item.answer);
    if (problem) questionErrors[item.id] = problem;
  }
  if (Object.keys(questionErrors).length) {
    return { ok: false, error: "Some answers need a little more detail. Add more, or clear them to skip those questions.", questionErrors };
  }
  const total = items.reduce((n, item) => n + item.answer.length, 0);
  if (total > INTERVIEW_LIMITS.totalAnswers) return { ok: false, error: EVALUATION_MESSAGES.tooLong, questionErrors: {} };
  return { ok: true, items };
}

// ---------------------------------------------------------------------------
// State helpers (pure)
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Do the questions shown still match the form? (labels never claim they do after edits) */
export function setupMatchesDraft(setup: InterviewSetup, draft: InterviewDraft): boolean {
  return norm(setup.role) === norm(draft.role) && setup.experienceLevel === draft.experienceLevel &&
    setup.interviewType === draft.interviewType && norm(setup.focus) === norm(draft.focus);
}

/** The answer differs from the one the report evaluated (or skipped). */
export function answerChangedSinceReport(session: InterviewSession, id: string): boolean {
  const report = session.report;
  return Boolean(report) && (report!.answers[id] ?? "").trim() !== (session.answers[id] ?? "").trim();
}

/** Answered when the report was made, but the reply had no usable feedback for it. */
export function answerNotEvaluated(session: InterviewSession, id: string): boolean {
  const report = session.report;
  return Boolean(report) && Boolean((report!.answers[id] ?? "").trim()) && !report!.feedback[id];
}

/**
 * Should Evaluate be offered? Before the first report, and after any answer
 * changed or was left unevaluated. An up-to-date report is never re-requested.
 */
export function needsEvaluation(session: InterviewSession): boolean {
  if (!session.report) return true;
  return session.result.questions.some((q) => answerChangedSinceReport(session, q.id) || answerNotEvaluated(session, q.id));
}

export const answeredCount = (session: InterviewSession) =>
  session.result.questions.filter((q) => (session.answers[q.id] ?? "").trim()).length;

export const evaluatedCount = (session: InterviewSession) =>
  session.report ? session.result.questions.filter((q) => session.report!.feedback[q.id]).length : 0;

export function withAnswer(session: InterviewSession, id: string, text: string): InterviewSession {
  return { ...session, answers: { ...session.answers, [id]: text.slice(0, INTERVIEW_LIMITS.answer) } };
}

/**
 * Stores an evaluation with the answers it was requested for (snapshot taken
 * when Evaluate was selected). Feedback is kept only for questions that were
 * answered in that snapshot.
 */
export function withReport(session: InterviewSession, snapshot: Record<string, string>, evaluation: InterviewEvaluation): InterviewSession {
  const answers: Record<string, string> = {};
  for (const q of session.result.questions) answers[q.id] = (snapshot[q.id] ?? "").slice(0, INTERVIEW_LIMITS.answer);
  const answered = session.result.questions.map((q) => q.id).filter((id) => answers[id].trim());
  const clean = sanitizeInterviewEvaluation(evaluation, answered);
  const feedback: Record<string, AnswerFeedback> = {};
  for (const { questionId, ...rest } of clean.evaluations) feedback[questionId] = rest;
  return { ...session, report: { answers, summary: clean.summary, priorities: clean.priorities, feedback } };
}

/** A new question set replaces the old one, with its answers and report. */
export function newSession(setup: InterviewSetup, result: InterviewQuestionSet): InterviewSession {
  return { setup, result, answers: {}, report: null };
}

/** Role from another tool (Career Finder match); the user reviews it before generating. */
export function draftWithRole(draft: InterviewDraft, role: string, source: string): InterviewDraft {
  return { ...draft, role: role.trim().slice(0, INTERVIEW_LIMITS.role), source };
}

/** Short status for the Dashboard tool card (real results only). */
export function interviewStatus(state: InterviewState): string | undefined {
  const s = state.session;
  if (!s) return undefined;
  const total = s.result.questions.length;
  return s.report
    ? `Report ready: ${evaluatedCount(s)}/${total} answers evaluated · ${s.result.role}`
    : `${total} questions ready · ${s.result.role}`;
}

// ---------------------------------------------------------------------------
// Persistence (sessionStorage, validated on restore)
// ---------------------------------------------------------------------------

export const INTERVIEW_STORAGE_KEY = "careerlens:interview:v1";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  (typeof v === "string" && (options as readonly string[]).includes(v) ? (v as T) : fallback);

function parseDraft(v: unknown): InterviewDraft {
  const d = isRec(v) ? v : {};
  return {
    role: str(d.role, INTERVIEW_LIMITS.role),
    experienceLevel: typeof d.experienceLevel === "string" && (INTERVIEW_LEVELS as readonly string[]).includes(d.experienceLevel) ? d.experienceLevel : "",
    interviewType: oneOf<InterviewType>(d.interviewType, INTERVIEW_TYPES, "Mixed"),
    focus: str(d.focus, INTERVIEW_LIMITS.focus),
    source: typeof d.source === "string" ? d.source.slice(0, 300) : null,
  };
}

function parseSession(v: unknown): InterviewSession | null {
  if (!isRec(v)) return null;
  const setup = validateInterviewSetup(v.setup);
  if (!setup.ok || checkInterviewQuestionsShape(v.result) !== null) return null;
  // Same cleaning as the server, so a tampered entry can never break the page.
  const result = sanitizeQuestionSet(v.result, setup.value.role, setup.value.interviewType);
  if (result.questions.length === 0) return null;
  const ids = new Set(result.questions.map((q) => q.id));
  const answers: Record<string, string> = {};
  if (isRec(v.answers)) {
    for (const [id, text] of Object.entries(v.answers)) {
      if (ids.has(id) && typeof text === "string") answers[id] = text.slice(0, INTERVIEW_LIMITS.answer);
    }
  }
  return { setup: setup.value, result, answers, report: parseReport(v.report, result) };
}

/** A saved report, re-checked like server output. Without any usable feedback it is dropped. */
function parseReport(v: unknown, result: InterviewQuestionSet): InterviewReport | null {
  if (!isRec(v) || !isRec(v.answers) || !isRec(v.feedback)) return null;
  const answers: Record<string, string> = {};
  for (const q of result.questions) answers[q.id] = str(v.answers[q.id], INTERVIEW_LIMITS.answer);
  const feedback: Record<string, AnswerFeedback> = {};
  for (const q of result.questions) {
    const raw = v.feedback[q.id];
    if (!answers[q.id].trim() || checkAnswerFeedbackShape(raw) !== null) continue;
    const clean = sanitizeAnswerFeedback(raw);
    if (isUsableFeedback(clean)) feedback[q.id] = clean;
  }
  if (Object.keys(feedback).length === 0) return null;
  const overall = sanitizeInterviewEvaluation({ summary: v.summary, priorities: v.priorities, evaluations: [] }, []);
  return { answers, summary: overall.summary, priorities: overall.priorities, feedback };
}

/** Restores saved state; anything invalid is dropped (never trusted). */
export function parseInterview(raw: unknown): InterviewState | null {
  if (!isRec(raw) || raw.version !== 1) return null;
  if (!Number.isFinite(Number(raw.savedAt))) return null;
  return { draft: parseDraft(raw.draft), session: parseSession(raw.session) };
}

export function loadInterview(): InterviewState {
  try {
    const raw = sessionStorage.getItem(INTERVIEW_STORAGE_KEY);
    if (raw) {
      const parsed = parseInterview(JSON.parse(raw));
      if (parsed) return parsed;
      sessionStorage.removeItem(INTERVIEW_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable or corrupt JSON: start fresh.
  }
  return INITIAL_INTERVIEW;
}

export function saveInterview(state: InterviewState, now: number = Date.now()): void {
  try {
    if (!state.session && JSON.stringify(state.draft) === JSON.stringify(EMPTY_INTERVIEW_DRAFT)) {
      sessionStorage.removeItem(INTERVIEW_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(INTERVIEW_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: now, ...state }));
  } catch {
    // Storage unavailable (private mode, quota): the tool still works in memory.
  }
}
