// Interview Preparation in the browser: the form draft, the generated
// questions, the user's answers and the feedback on them, request bodies and
// persistence. No React and no requests (App.tsx sends them through the shared
// request coordinator, so the global cooldown and duplicate protection apply).
//
// Stored in sessionStorage under its own key (per browser tab, cleared when
// the tab is closed), never sent to a server except as the user's own request.
import {
  INTERVIEW_LEVELS,
  INTERVIEW_LIMITS,
  INTERVIEW_TYPES,
  validateInterviewSetup,
  type InterviewSetup,
  type InterviewType,
} from "../shared/interviewInputs";
import {
  checkAnswerFeedbackShape,
  checkInterviewQuestionsShape,
  isUsableFeedback,
  sanitizeAnswerFeedback,
  sanitizeQuestionSet,
} from "../shared/interviewResults";
import type { AnswerFeedback, InterviewQuestion, InterviewQuestionSet } from "../types/interview";

export interface InterviewDraft extends InterviewSetup {
  /** Where the role was prefilled from (shown as a note), or null. */
  source: string | null;
}

/** Feedback together with the exact answer it was given for. */
export interface ReviewedAnswer {
  answer: string;
  feedback: AnswerFeedback;
}

export interface InterviewSession {
  setup: InterviewSetup;
  result: InterviewQuestionSet;
  /** The user's current answer text per question id. */
  answers: Record<string, string>;
  /** The latest feedback per question id. */
  reviews: Record<string, ReviewedAnswer>;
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
/** One answer review at a time (each one uses the free AI quota). */
export const INTERVIEW_FEEDBACK_KEY = "interview-feedback";

export function questionsRequest(setup: InterviewSetup) {
  return { mode: "questions" as const, details: setup };
}

export function feedbackRequest(setup: InterviewSetup, question: InterviewQuestion, answer: string) {
  return {
    mode: "feedback" as const,
    details: {
      role: setup.role,
      experienceLevel: setup.experienceLevel,
      interviewType: setup.interviewType,
      question: question.question,
      category: question.category,
      answer,
    },
  };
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

/** The answer has changed since its feedback was given. */
export function reviewIsOutdated(session: InterviewSession, id: string): boolean {
  const review = session.reviews[id];
  return Boolean(review) && review.answer.trim() !== (session.answers[id] ?? "").trim();
}

export function withAnswer(session: InterviewSession, id: string, text: string): InterviewSession {
  return { ...session, answers: { ...session.answers, [id]: text.slice(0, INTERVIEW_LIMITS.answer) } };
}

export function withReview(session: InterviewSession, id: string, answer: string, feedback: AnswerFeedback): InterviewSession {
  return { ...session, reviews: { ...session.reviews, [id]: { answer, feedback } } };
}

/** A new question set replaces the old one, with its answers and feedback. */
export function newSession(setup: InterviewSetup, result: InterviewQuestionSet): InterviewSession {
  return { setup, result, answers: {}, reviews: {} };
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
  const reviewed = s.result.questions.filter((q) => s.reviews[q.id]).length;
  return reviewed > 0
    ? `${reviewed}/${total} answers reviewed · ${s.result.role}`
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
  const reviews: Record<string, ReviewedAnswer> = {};
  if (isRec(v.reviews)) {
    for (const [id, r] of Object.entries(v.reviews)) {
      if (!ids.has(id) || !isRec(r) || typeof r.answer !== "string" || checkAnswerFeedbackShape(r.feedback) !== null) continue;
      const feedback = sanitizeAnswerFeedback(r.feedback);
      if (isUsableFeedback(feedback)) reviews[id] = { answer: r.answer.slice(0, INTERVIEW_LIMITS.answer), feedback };
    }
  }
  return { setup: setup.value, result, answers, reviews };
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
