// Interview Preparation, Get Suggestions mode: an interview guide for a role
// (suggested answers, why they work, pro tips and practical interview tips),
// generated in ONE request. Inputs, the result type, response-shape check and
// sanitizer live here, shared by the server (reject bad input with a 400, clean
// Gemini output) and the browser (form limits, validating restored data).
// Pure TypeScript with no runtime imports (safe in the browser bundle).

export const GUIDE_LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
export type GuideLevel = (typeof GUIDE_LEVELS)[number];

export const GUIDE_CATEGORIES = ["Technical", "HR", "Behavioral", "Mixed"] as const;
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

export const GUIDE_LIMITS = {
  role: 150,
  focus: 1000,
  /** Questions in a guide: Gemini is asked for 6, and fewer than 5 is retried once. */
  minQuestions: 5,
  maxQuestions: 6,
} as const;

export interface GuideSetup {
  role: string;
  experienceLevel: GuideLevel;
  category: GuideCategory;
  /** Optional, "" when not given. */
  focus: string;
}

export interface GuideQuestion {
  /** "g1"..."g6", assigned after sanitizing. */
  id: string;
  question: string;
  suggestedAnswer: string;
  whyItWorks: string;
  proTip: string;
}

export const GUIDE_TIP_SECTIONS = ["before", "during", "after", "mistakes"] as const;
export type GuideTipSection = (typeof GUIDE_TIP_SECTIONS)[number];

export interface InterviewGuide {
  role: string;
  overview: string;
  questions: GuideQuestion[];
  tips: Record<GuideTipSection, string[]>;
}

export type GuideValidation<T> = { ok: true; value: T } | { ok: false; error: string };

export const GUIDE_MESSAGES = {
  role: "Please enter the job role you are preparing for.",
  roleLong: `The job role must be ${GUIDE_LIMITS.role} characters or fewer.`,
  level: "Please choose an experience level: Beginner, Intermediate or Advanced.",
  category: "Please choose a question category: Technical, HR, Behavioral or Mixed.",
  focusLong: `The focus area must be ${GUIDE_LIMITS.focus.toLocaleString("en-US")} characters or fewer.`,
} as const;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
/** Trimmed text without control characters (line breaks and tabs are kept). */
const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "");
const isOneOf = <T extends string>(value: string, options: readonly T[]): value is T => (options as readonly string[]).includes(value);

export function validateGuideSetup(input: unknown): GuideValidation<GuideSetup> {
  const b = isRec(input) ? input : {};
  const role = text(b.role);
  if (!role) return { ok: false, error: GUIDE_MESSAGES.role };
  if (role.length > GUIDE_LIMITS.role) return { ok: false, error: GUIDE_MESSAGES.roleLong };
  const experienceLevel = text(b.experienceLevel);
  if (!isOneOf(experienceLevel, GUIDE_LEVELS)) return { ok: false, error: GUIDE_MESSAGES.level };
  const category = text(b.category);
  if (!isOneOf(category, GUIDE_CATEGORIES)) return { ok: false, error: GUIDE_MESSAGES.category };
  const focus = text(b.focus);
  if (focus.length > GUIDE_LIMITS.focus) return { ok: false, error: GUIDE_MESSAGES.focusLong };
  return { ok: true, value: { role, experienceLevel, category, focus } };
}

// ---------------------------------------------------------------------------
// Result: shape check (null when usable, else the path of the first problem)
// and sanitizer (trims, caps lengths and counts, drops empty items).
// ---------------------------------------------------------------------------

export const GUIDE_RESULT_LIMITS = {
  overview: 600,
  question: 500,
  suggestedAnswer: 2500,
  whyItWorks: 700,
  proTip: 500,
  tip: 400,
  /** Tips kept per section. */
  tipsPerSection: 8,
} as const;

const QUESTION_FIELDS = ["question", "suggestedAnswer", "whyItWorks", "proTip"] as const;
const filled = (v: unknown) => typeof v === "string" && v.trim().length > 0;

export function checkInterviewGuideShape(data: unknown): string | null {
  if (!isRec(data)) return "data";
  if (typeof data.overview !== "string") return "data.overview";
  if (!Array.isArray(data.questions)) return "data.questions";
  let usable = 0;
  for (let i = 0; i < data.questions.length; i++) {
    const q = data.questions[i];
    if (!isRec(q)) return `data.questions[${i}]`;
    for (const key of QUESTION_FIELDS) if (typeof q[key] !== "string") return `data.questions[${i}].${key}`;
    if (QUESTION_FIELDS.every((key) => filled(q[key]))) usable++;
  }
  if (usable < GUIDE_LIMITS.minQuestions) return "data.questions.length";
  if (!isRec(data.tips)) return "data.tips";
  for (const section of GUIDE_TIP_SECTIONS) {
    const list = data.tips[section];
    if (!Array.isArray(list) || !list.every((t) => typeof t === "string") || !list.some(filled)) return `data.tips.${section}`;
  }
  return null;
}

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Cleans a guide that passed checkInterviewGuideShape (or anything else: it never throws). */
export function sanitizeInterviewGuide(data: unknown, role: string): InterviewGuide {
  const L = GUIDE_RESULT_LIMITS;
  const d = isRec(data) ? data : {};
  const questions: GuideQuestion[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(d.questions) ? d.questions : []) {
    if (questions.length >= GUIDE_LIMITS.maxQuestions) break;
    if (!isRec(raw)) continue;
    const q = {
      question: clip(raw.question, L.question),
      suggestedAnswer: clip(raw.suggestedAnswer, L.suggestedAnswer),
      whyItWorks: clip(raw.whyItWorks, L.whyItWorks),
      proTip: clip(raw.proTip, L.proTip),
    };
    const key = q.question.toLowerCase();
    if (!q.question || !q.suggestedAnswer || !q.whyItWorks || !q.proTip || seen.has(key)) continue;
    seen.add(key);
    questions.push({ id: `g${questions.length + 1}`, ...q });
  }
  const rawTips = isRec(d.tips) ? d.tips : {};
  const tips = {} as Record<GuideTipSection, string[]>;
  for (const section of GUIDE_TIP_SECTIONS) {
    const list = Array.isArray(rawTips[section]) ? (rawTips[section] as unknown[]) : [];
    tips[section] = list.map((t) => clip(t, L.tip)).filter(Boolean).slice(0, L.tipsPerSection);
  }
  return { role: clip(role, GUIDE_LIMITS.role), overview: clip(d.overview, L.overview), questions, tips };
}

/** A sanitized guide the page can show: at least the minimum questions and every tip section. */
export function isUsableGuide(guide: InterviewGuide): boolean {
  return guide.questions.length >= GUIDE_LIMITS.minQuestions && GUIDE_TIP_SECTIONS.every((s) => guide.tips[s].length > 0);
}
