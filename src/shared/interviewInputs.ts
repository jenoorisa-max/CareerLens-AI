// Inputs for Interview Preparation: practice questions for a role, then
// feedback on the user's own answers. Shared by the server (reject bad API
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
  /** A question sent back for feedback (generated questions are trimmed to this). */
  question: 500,
  answer: 3000,
  /** Shorter answers cannot get useful feedback (saves a request). */
  minAnswer: 20,
  /** Questions generated per set. */
  questionCount: 6,
} as const;

export interface InterviewSetup {
  role: string;
  /** "" = not specified. */
  experienceLevel: string;
  interviewType: InterviewType;
  /** Optional, "" when not given. */
  focus: string;
}

export interface AnswerInput {
  role: string;
  experienceLevel: string;
  interviewType: InterviewType;
  question: string;
  /** "" when unknown. */
  category: QuestionCategory | "";
  answer: string;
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

export function validateAnswerInput(input: unknown): InterviewValidation<AnswerInput> {
  const b = asRecord(input);
  const common = checkCommon(b);
  if (!common.ok) return common;
  const L = INTERVIEW_LIMITS;

  const question = text(b.question);
  if (!question) return { ok: false, error: "The interview question is missing. Please generate questions again." };
  if (question.length > L.question) return { ok: false, error: `The interview question must be ${L.question} characters or fewer.` };

  const rawCategory = text(b.category);
  const category = isOneOf(rawCategory, QUESTION_CATEGORIES) ? rawCategory : "";

  const answer = text(b.answer);
  if (!answer) return { ok: false, error: "Please write your answer before asking for feedback." };
  if (answer.length < L.minAnswer) {
    return { ok: false, error: `Please write a little more (at least ${L.minAnswer} characters) so the feedback can be useful.` };
  }
  if (answer.length > L.answer) {
    return { ok: false, error: `Your answer must be ${L.answer.toLocaleString("en-US")} characters or fewer.` };
  }
  return { ok: true, value: { ...common.value, question, category, answer } };
}
