// Inputs for Interview Preparation: practice questions for a role, then one
// evaluation of all the user's answers together. Shared by the server (reject bad API
// input with a 400) and the browser (form limits, validating restored data),
// so both enforce exactly the same rules and messages.
// Pure TypeScript with no runtime imports (safe in the browser bundle).

export const INTERVIEW_TYPES = ["Technical", "HR / Behavioral", "Mixed"] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

/** Optional. Seniority of the role being interviewed for (not general experience). */
export const INTERVIEW_LEVELS = [
  "Internship or student role",
  "Entry level or graduate",
  "Junior (1-2 years)",
  "Mid-level (3-5 years)",
  "Senior (5+ years)",
] as const;

/** Question categories the questions and the feedback request use. */
export const QUESTION_CATEGORIES = ["Technical", "Behavioral"] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const INTERVIEW_LIMITS = {
  role: 150,
  /** Optional topics or job details to focus the questions on. */
  focus: 1000,
  /** A question sent back for evaluation (generated questions are trimmed to this). */
  question: 500,
  answer: 3000,
  /** Shorter answers cannot get useful feedback (they are not sent). */
  minAnswer: 20,
  /** Questions generated per set (also the most answers evaluated together). */
  questionCount: 6,
  /** All answers of one evaluation together (keeps the single request small and fast). */
  totalAnswers: 12000,
} as const;

export interface InterviewSetup {
  role: string;
  /** "" = not specified. */
  experienceLevel: string;
  interviewType: InterviewType;
  /** Optional, "" when not given. */
  focus: string;
}

/** One answered question in an evaluation request. Unanswered questions are never sent. */
export interface EvaluationItem {
  /** The question id ("q1"...), used to match the feedback to the question. */
  id: string;
  question: string;
  /** "" when unknown. */
  category: QuestionCategory | "";
  answer: string;
}

/** Every answered question of one interview, evaluated together in one request. */
export interface EvaluationInput {
  role: string;
  experienceLevel: string;
  interviewType: InterviewType;
  items: EvaluationItem[];
}

export type InterviewValidation<T> = { ok: true; value: T } | { ok: false; error: string };

type Rec = Record<string, unknown>;
const asRecord = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
/** Trimmed text without control characters (line breaks and tabs are kept). */
const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "");
const isOneOf = <T extends string>(value: string, options: readonly T[]): value is T => (options as readonly string[]).includes(value);

function checkCommon(b: Rec): InterviewValidation<{ role: string; experienceLevel: string; interviewType: InterviewType }> {
  const L = INTERVIEW_LIMITS;
  const role = text(b.role);
  if (!role) return { ok: false, error: "Please enter the job role you are preparing for." };
  if (role.length > L.role) return { ok: false, error: `The job role must be ${L.role} characters or fewer.` };

  const experienceLevel = text(b.experienceLevel);
  if (experienceLevel && !isOneOf(experienceLevel, INTERVIEW_LEVELS)) {
    return { ok: false, error: "Please choose an experience level from the list, or leave it empty." };
  }

  const interviewType = text(b.interviewType);
  if (!isOneOf(interviewType, INTERVIEW_TYPES)) return { ok: false, error: "Please choose an interview type." };

  return { ok: true, value: { role, experienceLevel, interviewType } };
}

export function validateInterviewSetup(input: unknown): InterviewValidation<InterviewSetup> {
  const b = asRecord(input);
  const common = checkCommon(b);
  if (!common.ok) return common;
  const focus = text(b.focus);
  if (focus.length > INTERVIEW_LIMITS.focus) {
    return { ok: false, error: `Topics to focus on must be ${INTERVIEW_LIMITS.focus.toLocaleString("en-US")} characters or fewer.` };
  }
  return { ok: true, value: { ...common.value, focus } };
}

/** Problem with a (non-empty) answer, or null. Same rule in the browser and on the server. */
export function answerProblem(answer: string): string | null {
  const L = INTERVIEW_LIMITS;
  const a = text(answer);
  if (!a) return null;
  if (a.length < L.minAnswer) {
    return `Please write a little more (at least ${L.minAnswer} characters) so the feedback can be useful, or clear it to skip this question.`;
  }
  if (a.length > L.answer) return `Your answer must be ${L.answer.toLocaleString("en-US")} characters or fewer.`;
  return null;
}

export const EVALUATION_MESSAGES = {
  noAnswers: "Please answer at least one question before evaluating your interview.",
  tooMany: "Too many answers in one evaluation. Please generate questions again.",
  badQuestions: "The interview questions are invalid. Please generate questions again.",
  tooLong: `Your answers are too long together. Please keep them under ${INTERVIEW_LIMITS.totalAnswers.toLocaleString("en-US")} characters in total.`,
} as const;

const QUESTION_ID = /^q[1-9]\d?$/;

export function validateEvaluationInput(input: unknown): InterviewValidation<EvaluationInput> {
  const b = asRecord(input);
  const common = checkCommon(b);
  if (!common.ok) return common;
  const L = INTERVIEW_LIMITS;
  if (!Array.isArray(b.items) || b.items.length === 0) return { ok: false, error: EVALUATION_MESSAGES.noAnswers };
  if (b.items.length > L.questionCount) return { ok: false, error: EVALUATION_MESSAGES.tooMany };

  const items: EvaluationItem[] = [];
  const ids = new Set<string>();
  let total = 0;
  for (const raw of b.items) {
    const r = asRecord(raw);
    const id = text(r.id);
    const question = text(r.question);
    if (!QUESTION_ID.test(id) || ids.has(id) || !question || question.length > L.question) {
      return { ok: false, error: EVALUATION_MESSAGES.badQuestions };
    }
    ids.add(id);
    const rawCategory = text(r.category);
    const category = isOneOf(rawCategory, QUESTION_CATEGORIES) ? rawCategory : "";
    const answer = text(r.answer);
    // Unanswered questions are skipped by the page; an empty answer is never evaluated.
    if (!answer) return { ok: false, error: `Question ${id.slice(1)} has no answer. Unanswered questions are skipped, not evaluated.` };
    const problem = answerProblem(answer);
    if (problem) return { ok: false, error: `Question ${id.slice(1)}: ${problem}` };
    total += answer.length;
    items.push({ id, question, category, answer });
  }
  if (total > L.totalAnswers) return { ok: false, error: EVALUATION_MESSAGES.tooLong };
  return { ok: true, value: { ...common.value, items } };
}
