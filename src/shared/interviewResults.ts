// Interview Preparation results: response-shape checks and sanitizers.
// Shared by the server (reject or clean Gemini output before it reaches the
// browser) and the browser (validate data restored from sessionStorage).
// Pure TypeScript, no runtime dependencies (safe in the browser bundle).
import { INTERVIEW_LIMITS, QUESTION_CATEGORIES, type InterviewType, type QuestionCategory } from "./interviewInputs.ts";
import type {
  AnswerFeedback,
  InterviewEvaluation,
  InterviewQuestion,
  InterviewQuestionSet,
  QuestionEvaluation,
  RubricItem,
  RubricRating,
} from "../types/interview.ts";

/** The rubric every answer is rated on, in display order. */
export const RUBRIC_CRITERIA = [
  "Relevance to the question",
  "Depth and accuracy",
  "Structure and clarity",
  "Examples and evidence",
] as const;

export const RUBRIC_RATINGS: readonly RubricRating[] = ["Strong", "Developing", "Needs work"];

export const RESULT_LIMITS = {
  overview: 600,
  whatTheyAssess: 400,
  answerTip: 400,
  overallFeedback: 1200,
  communication: 800,
  listItem: 400,
  listItems: 6,
  rubricComment: 400,
  improvedAnswer: 4000,
  /** Overall summary of an evaluated interview. */
  summary: 1200,
  priorities: 4,
} as const;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const asRec = (v: unknown): Rec => (isRec(v) ? v : {});
const isStringList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ---------------------------------------------------------------------------
// Shape checks: null when usable, otherwise the path of the first problem (for
// logs). They cover every field the page renders, so malformed AI output
// cannot crash it. An empty question list counts as unusable.
// ---------------------------------------------------------------------------

export function checkInterviewQuestionsShape(data: unknown): string | null {
  if (!isRec(data)) return "data";
  if (typeof data.overview !== "string") return "data.overview";
  if (!Array.isArray(data.questions) || data.questions.length === 0) return "data.questions";
  for (let i = 0; i < data.questions.length; i++) {
    const q = data.questions[i];
    if (!isRec(q)) return `data.questions[${i}]`;
    for (const key of ["question", "category", "whatTheyAssess", "answerTip"]) {
      if (typeof q[key] !== "string") return `data.questions[${i}].${key}`;
    }
  }
  return null;
}

export function checkAnswerFeedbackShape(data: unknown): string | null {
  if (!isRec(data)) return "data";
  for (const key of ["overallFeedback", "communication", "improvedAnswer"]) {
    if (typeof data[key] !== "string") return `data.${key}`;
  }
  for (const key of ["strengths", "improvements", "missingPoints", "suggestions"]) {
    if (!isStringList(data[key])) return `data.${key}`;
  }
  if (!Array.isArray(data.rubric)) return "data.rubric";
  for (let i = 0; i < data.rubric.length; i++) {
    const r = data.rubric[i];
    if (!isRec(r) || typeof r.criterion !== "string" || typeof r.rating !== "string" || typeof r.comment !== "string") {
      return `data.rubric[${i}]`;
    }
  }
  return null;
}

/**
 * The whole-interview evaluation. With expectedIds (the server, which knows
 * what it asked for), every answered question must have an evaluation, so an
 * incomplete reply is retried once like any other malformed output.
 */
export function checkInterviewEvaluationShape(data: unknown, expectedIds?: readonly string[]): string | null {
  if (!isRec(data)) return "data";
  if (typeof data.summary !== "string") return "data.summary";
  if (!isStringList(data.priorities)) return "data.priorities";
  if (!Array.isArray(data.evaluations)) return "data.evaluations";
  for (let i = 0; i < data.evaluations.length; i++) {
    const e = data.evaluations[i];
    if (!isRec(e) || typeof e.questionId !== "string") return `data.evaluations[${i}].questionId`;
    const inner = checkAnswerFeedbackShape(e);
    if (inner) return inner.replace(/^data/, `data.evaluations[${i}]`);
  }
  if (expectedIds) {
    const got = new Set(data.evaluations.map((e) => String((e as Rec).questionId).trim()));
    const missing = expectedIds.filter((id) => !got.has(id));
    if (missing.length) return `data.evaluations (missing ${missing.join(", ")})`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Sanitizers: trim and limit every field, drop empty or unknown items. The
// role and interview type always come from the user's own request.
// ---------------------------------------------------------------------------

function cleanCategory(value: unknown, interviewType: InterviewType): QuestionCategory {
  const v = typeof value === "string" ? value.trim() : "";
  const known = QUESTION_CATEGORIES.find((c) => c.toLowerCase() === v.toLowerCase());
  if (known) return known;
  return interviewType === "Technical" ? "Technical" : "Behavioral";
}

/**
 * Cleans a question set: at most INTERVIEW_LIMITS.questionCount questions,
 * duplicates and empty questions removed, ids assigned in order ("q1"...).
 * Each question is cut to the length a feedback request accepts.
 */
export function sanitizeQuestionSet(data: unknown, role: string, interviewType: InterviewType): InterviewQuestionSet {
  const d = asRec(data);
  const seen = new Set<string>();
  const questions: InterviewQuestion[] = [];
  for (const raw of Array.isArray(d.questions) ? d.questions : []) {
    if (questions.length >= INTERVIEW_LIMITS.questionCount) break;
    const q = asRec(raw);
    const question = clip(q.question, INTERVIEW_LIMITS.question);
    const key = question.toLowerCase().replace(/\s+/g, " ");
    if (!question || seen.has(key)) continue;
    seen.add(key);
    questions.push({
      id: `q${questions.length + 1}`,
      question,
      category: cleanCategory(q.category, interviewType),
      whatTheyAssess: clip(q.whatTheyAssess, RESULT_LIMITS.whatTheyAssess),
      answerTip: clip(q.answerTip, RESULT_LIMITS.answerTip),
    });
  }
  return { role, interviewType, overview: clip(d.overview, RESULT_LIMITS.overview), questions };
}

const cleanList = (v: unknown) =>
  (Array.isArray(v) ? v : [])
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, RESULT_LIMITS.listItem))
    .filter(Boolean)
    .slice(0, RESULT_LIMITS.listItems);

/** Rubric items for the known criteria only, in the fixed order, one per criterion. */
function cleanRubric(v: unknown): RubricItem[] {
  const byCriterion = new Map<string, RubricItem>();
  for (const raw of Array.isArray(v) ? v : []) {
    const r = asRec(raw);
    const name = typeof r.criterion === "string" ? r.criterion.trim().toLowerCase() : "";
    const criterion = RUBRIC_CRITERIA.find((c) => c.toLowerCase() === name);
    const ratingText = typeof r.rating === "string" ? r.rating.trim().toLowerCase() : "";
    const rating = RUBRIC_RATINGS.find((x) => x.toLowerCase() === ratingText);
    if (!criterion || !rating || byCriterion.has(criterion)) continue;
    byCriterion.set(criterion, { criterion, rating, comment: clip(r.comment, RESULT_LIMITS.rubricComment) });
  }
  return RUBRIC_CRITERIA.filter((c) => byCriterion.has(c)).map((c) => byCriterion.get(c)!);
}

export function sanitizeAnswerFeedback(data: unknown): AnswerFeedback {
  const d = asRec(data);
  return {
    overallFeedback: clip(d.overallFeedback, RESULT_LIMITS.overallFeedback),
    strengths: cleanList(d.strengths),
    improvements: cleanList(d.improvements),
    missingPoints: cleanList(d.missingPoints),
    communication: clip(d.communication, RESULT_LIMITS.communication),
    suggestions: cleanList(d.suggestions),
    rubric: cleanRubric(d.rubric),
    improvedAnswer: clip(d.improvedAnswer, RESULT_LIMITS.improvedAnswer),
  };
}

/**
 * Cleans an interview evaluation: only evaluations for the questions that were
 * actually answered (allowedIds), one per question, in question order, and
 * only feedback that says something. Never invents feedback for a question.
 */
export function sanitizeInterviewEvaluation(data: unknown, allowedIds: readonly string[]): InterviewEvaluation {
  const d = asRec(data);
  const byId = new Map<string, QuestionEvaluation>();
  for (const raw of Array.isArray(d.evaluations) ? d.evaluations : []) {
    const e = asRec(raw);
    const questionId = typeof e.questionId === "string" ? e.questionId.trim() : "";
    if (!allowedIds.includes(questionId) || byId.has(questionId)) continue;
    const feedback = sanitizeAnswerFeedback(e);
    if (isUsableFeedback(feedback)) byId.set(questionId, { questionId, ...feedback });
  }
  return {
    summary: clip(d.summary, RESULT_LIMITS.summary),
    priorities: cleanList(d.priorities).slice(0, RESULT_LIMITS.priorities),
    evaluations: allowedIds.filter((id) => byId.has(id)).map((id) => byId.get(id)!),
  };
}

/** Usable feedback says something: an overall verdict and at least one point or sample. */
export function isUsableFeedback(f: AnswerFeedback): boolean {
  return Boolean(f.overallFeedback) && (f.improvements.length > 0 || f.suggestions.length > 0 || f.missingPoints.length > 0 || Boolean(f.improvedAnswer));
}
