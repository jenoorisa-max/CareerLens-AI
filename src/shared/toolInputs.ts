// Inputs for using the Skill Gap Analyzer and the Learning Roadmap on their
// own, without Career Finder ("direct" mode). Shared by the server (reject bad
// API input with a 400) and the browser (form limits, validating restored
// data), so both enforce exactly the same rules and messages.
// Pure TypeScript with no runtime imports (safe in the browser bundle).
import { PROFILE_LIMITS } from "./profile.ts";

export const TOOL_LIMITS = {
  targetRole: 150,
  background: 300,
  jobDescription: 5000,
  goal: 200,
  context: 2000,
  maxSkills: PROFILE_LIMITS.maxTags,
  skillLength: PROFILE_LIMITS.tagLength,
} as const;

/** Current level, used by both tools. */
export const EXPERIENCE_LEVELS = [
  "Complete beginner (no experience yet)",
  "Some basics (coursework or self-study)",
  "Some practical experience (projects or internships)",
  "Working in a related role (1+ years)",
] as const;

export const LEARNING_STYLES = [
  "No preference",
  "Video courses",
  "Reading and documentation",
  "Hands-on projects",
  "Interactive exercises",
] as const;

export const WEEKLY_TIME = [
  "Not sure yet",
  "Up to 5 hours a week",
  "5 to 10 hours a week",
  "10 to 20 hours a week",
  "More than 20 hours a week",
] as const;

export const TIMELINES = [
  "No fixed deadline",
  "Within 1 month",
  "Within 3 months",
  "Within 6 months",
  "Within 12 months",
] as const;

export interface SkillGapInput {
  targetRole: string;
  currentSkills: string[];
  experienceLevel: string;
  /** Optional: education or background. */
  background: string;
  /** Optional: job description or other context. */
  jobDescription: string;
}

export interface RoadmapInput {
  goal: string;
  currentLevel: string;
  /** Optional: may be empty for a complete beginner. */
  skills: string[];
  learningStyle: string;
  weeklyTime: string;
  timeline: string;
  /** Optional: anything else that should shape the plan. */
  context: string;
}

export type ToolValidation<T> = { ok: true; value: T } | { ok: false; error: string };

type Rec = Record<string, unknown>;
const asRecord = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => text(x)).filter(Boolean) : []);

function checkSkills(skills: string[], required: boolean): string | null {
  if (required && skills.length === 0) return "Please add at least one current skill.";
  if (skills.length > TOOL_LIMITS.maxSkills) return `Please add no more than ${TOOL_LIMITS.maxSkills} skills.`;
  if (skills.some((s) => s.length > TOOL_LIMITS.skillLength)) return `Each skill must be ${TOOL_LIMITS.skillLength} characters or fewer.`;
  return null;
}

/** An optional choice: empty or unknown values fall back to the first option. */
function choice(value: unknown, options: readonly string[]): string {
  const t = text(value);
  return options.includes(t) ? t : options[0];
}

export function validateSkillGapInput(input: unknown): ToolValidation<SkillGapInput> {
  const b = asRecord(input);
  const L = TOOL_LIMITS;
  const targetRole = text(b.targetRole);
  if (!targetRole) return { ok: false, error: "Please enter the career or job role you are aiming for." };
  if (targetRole.length > L.targetRole) return { ok: false, error: `The target role must be ${L.targetRole} characters or fewer.` };

  const currentSkills = list(b.currentSkills);
  const skillsProblem = checkSkills(currentSkills, true);
  if (skillsProblem) return { ok: false, error: skillsProblem };

  const experienceLevel = text(b.experienceLevel);
  if (!(EXPERIENCE_LEVELS as readonly string[]).includes(experienceLevel)) {
    return { ok: false, error: "Please choose your current experience level." };
  }

  const background = text(b.background);
  if (background.length > L.background) return { ok: false, error: `Education or background must be ${L.background} characters or fewer.` };
  const jobDescription = text(b.jobDescription);
  if (jobDescription.length > L.jobDescription) {
    return { ok: false, error: `The job description must be ${L.jobDescription.toLocaleString("en-US")} characters or fewer.` };
  }
  return { ok: true, value: { targetRole, currentSkills, experienceLevel, background, jobDescription } };
}

export function validateRoadmapInput(input: unknown): ToolValidation<RoadmapInput> {
  const b = asRecord(input);
  const L = TOOL_LIMITS;
  const goal = text(b.goal);
  if (!goal) return { ok: false, error: "Please enter the career or learning goal for your roadmap." };
  if (goal.length > L.goal) return { ok: false, error: `The goal must be ${L.goal} characters or fewer.` };

  const currentLevel = text(b.currentLevel);
  if (!(EXPERIENCE_LEVELS as readonly string[]).includes(currentLevel)) {
    return { ok: false, error: "Please choose your current level." };
  }

  const skills = list(b.skills);
  const skillsProblem = checkSkills(skills, false);
  if (skillsProblem) return { ok: false, error: skillsProblem };

  const context = text(b.context);
  if (context.length > L.context) return { ok: false, error: `Additional context must be ${L.context.toLocaleString("en-US")} characters or fewer.` };

  return {
    ok: true,
    value: {
      goal,
      currentLevel,
      skills,
      learningStyle: choice(b.learningStyle, LEARNING_STYLES),
      weeklyTime: choice(b.weeklyTime, WEEKLY_TIME),
      timeline: choice(b.timeline, TIMELINES),
      context,
    },
  };
}
