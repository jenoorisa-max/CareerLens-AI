// Independent ("direct") use of the Skill Gap Analyzer and the Learning
// Roadmap: form drafts, results, optional prefills from other tools, and
// persistence. No React and no requests (App.tsx sends them through the shared
// request coordinator, so the global cooldown and duplicate protection apply).
//
// Stored in sessionStorage under its own key, separate from the Career Finder
// assessment (src/lib/session.ts): per browser tab, cleared when the tab is
// closed (no time limit), never sent to a server except as the user's own request.
import {
  EXPERIENCE_LEVELS,
  LEARNING_STYLES,
  TIMELINES,
  TOOL_LIMITS,
  WEEKLY_TIME,
  validateRoadmapInput,
  validateSkillGapInput,
  type RoadmapInput,
  type SkillGapInput,
} from "../shared/toolInputs";
import { checkRoadmapShape, checkSkillGapShape } from "../shared/responseShape";
import type {
  CareerRecommendation,
  LearningRoadmapData,
  SkillGapAnalysis,
  StudentProfile,
} from "../types/career";

/** "direct" = the tool's own form; "matches" = the Career Finder matches view. */
export type ToolMode = "direct" | "matches";

export interface SkillGapDraft extends SkillGapInput {
  /** Where the draft was prefilled from (shown as a note), or null. */
  source: string | null;
}

export interface RoadmapDraft extends RoadmapInput {
  /** Optional skill gap analysis sent along as context. */
  skillGap: SkillGapAnalysis | null;
  source: string | null;
}

export interface DirectSkillGap {
  input: SkillGapInput;
  result: SkillGapAnalysis;
}

export interface DirectRoadmap {
  input: RoadmapInput;
  result: LearningRoadmapData;
  /** Title of the skill gap analysis used as context, if any. */
  basedOnSkillGap: string | null;
  /** Completed stage numbers. */
  completed: Record<number, true>;
}

/** A failed request, as the forms show it. */
export interface ToolError {
  message: string;
  /** The free daily AI quota is used up: retrying soon will not help. */
  daily: boolean;
}

export interface ToolsState {
  skillGapMode: ToolMode;
  roadmapMode: ToolMode;
  skillGapDraft: SkillGapDraft;
  roadmapDraft: RoadmapDraft;
  skillGap: DirectSkillGap | null;
  roadmap: DirectRoadmap | null;
  /** Skill text typed in each form but not yet added as a tag. */
  pendingSkills: PendingSkills;
}

export interface PendingSkills {
  skillGap: string;
  roadmap: string;
}

export const EMPTY_PENDING_SKILLS: PendingSkills = { skillGap: "", roadmap: "" };
/** Half-typed skill text kept on restore (it may be a comma-separated list). */
export const PENDING_SKILL_TEXT_MAX = 1000;

export const EMPTY_SKILL_GAP_DRAFT: SkillGapDraft = {
  targetRole: "", currentSkills: [], experienceLevel: "", background: "", jobDescription: "", source: null,
};

export const EMPTY_ROADMAP_DRAFT: RoadmapDraft = {
  goal: "", currentLevel: "", skills: [], learningStyle: LEARNING_STYLES[0], weeklyTime: WEEKLY_TIME[0], timeline: TIMELINES[0],
  context: "", skillGap: null, source: null,
};

/** With an existing Career Finder assessment the matches view opens first (unchanged behaviour). */
export function initialTools(hasAssessment: boolean): ToolsState {
  const mode: ToolMode = hasAssessment ? "matches" : "direct";
  return {
    skillGapMode: mode, roadmapMode: mode,
    skillGapDraft: EMPTY_SKILL_GAP_DRAFT, roadmapDraft: EMPTY_ROADMAP_DRAFT,
    skillGap: null, roadmap: null,
    pendingSkills: EMPTY_PENDING_SKILLS,
  };
}

/** The view a tool shows: the matches view needs an assessment. */
export function effectiveMode(mode: ToolMode, hasAssessment: boolean): ToolMode {
  return hasAssessment ? mode : "direct";
}

// ---------------------------------------------------------------------------
// Requests (bodies for the existing endpoints in direct mode)
// ---------------------------------------------------------------------------

export const SKILL_GAP_DIRECT_KEY = "skill-gap-direct";
export const ROADMAP_DIRECT_KEY = "roadmap-direct";

export function skillGapRequest(input: SkillGapInput) {
  return { mode: "direct" as const, details: input };
}

export function roadmapRequest(input: RoadmapInput, skillGap: SkillGapAnalysis | null) {
  return { mode: "direct" as const, details: input, ...(skillGap ? { skillGap } : {}) };
}

/** Empties one tool: its form (including any pasted job description) and its result. */
export function clearSkillGapTool(state: ToolsState): ToolsState {
  return { ...state, skillGapDraft: EMPTY_SKILL_GAP_DRAFT, skillGap: null, pendingSkills: { ...state.pendingSkills, skillGap: "" } };
}

export function clearRoadmapTool(state: ToolsState): ToolsState {
  return { ...state, roadmapDraft: EMPTY_ROADMAP_DRAFT, roadmap: null, pendingSkills: { ...state.pendingSkills, roadmap: "" } };
}

// ---------------------------------------------------------------------------
// Does a saved result still match the form? (labels never claim it does when
// the details have changed since it was generated)
// ---------------------------------------------------------------------------

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => norm(x) === norm(b[i]));

export function skillGapMatchesDraft(input: SkillGapInput, draft: SkillGapDraft): boolean {
  return norm(input.targetRole) === norm(draft.targetRole) && sameList(input.currentSkills, draft.currentSkills) &&
    input.experienceLevel === draft.experienceLevel && norm(input.background) === norm(draft.background) &&
    norm(input.jobDescription) === norm(draft.jobDescription);
}

export function roadmapMatchesDraft(saved: DirectRoadmap, draft: RoadmapDraft): boolean {
  const i = saved.input;
  return norm(i.goal) === norm(draft.goal) && i.currentLevel === draft.currentLevel && sameList(i.skills, draft.skills) &&
    i.learningStyle === draft.learningStyle && i.weeklyTime === draft.weeklyTime && i.timeline === draft.timeline &&
    norm(i.context) === norm(draft.context) && (saved.basedOnSkillGap ?? null) === (draft.skillGap?.careerTitle || null);
}

// ---------------------------------------------------------------------------
// Optional prefills from other tools (the user reviews and edits them)
// ---------------------------------------------------------------------------

const clip = (s: string, max: number) => s.trim().slice(0, max);
const clipSkills = (skills: string[]) => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of skills) {
    const s = clip(raw, TOOL_LIMITS.skillLength);
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out.slice(0, TOOL_LIMITS.maxSkills);
};
const backgroundOf = (profile: StudentProfile | null) =>
  profile ? clip([profile.educationLevel, profile.fieldOfStudy].filter(Boolean).join(", "), TOOL_LIMITS.background) : "";

/** Career Finder match -> Skill Gap form. Fields the profile does not cover keep their current value. */
export function skillGapDraftFromCareer(career: CareerRecommendation, profile: StudentProfile | null, current: SkillGapDraft): SkillGapDraft {
  return {
    ...current,
    targetRole: clip(career.title, TOOL_LIMITS.targetRole),
    currentSkills: profile ? clipSkills(profile.skills) : current.currentSkills,
    background: profile ? backgroundOf(profile) : current.background,
    source: `Career Finder match "${career.title}"`,
  };
}

/**
 * Adds the profile background to the user's own context instead of replacing
 * it. A "Background: ..." line from an earlier prefill is replaced (not
 * repeated); everything else the user wrote is kept. If both do not fit the
 * limit, the user's text wins and the background is left out.
 */
export function contextWithBackground(context: string, background: string): string {
  if (!background) return context;
  const line = `Background: ${background}.`;
  const own = context.split("\n").filter((l) => !/^Background: /.test(l.trim())).join("\n").trim();
  const combined = own ? `${own}\n\n${line}` : line;
  return combined.length <= TOOL_LIMITS.context ? combined : context;
}

/** Career Finder match -> Roadmap form. Detaches a skill gap that belongs to another goal. */
export function roadmapDraftFromCareer(career: CareerRecommendation, profile: StudentProfile | null, current: RoadmapDraft): RoadmapDraft {
  const goal = clip(career.title, TOOL_LIMITS.goal);
  return {
    ...current,
    goal,
    skills: profile ? clipSkills(profile.skills) : current.skills,
    context: profile ? contextWithBackground(current.context, backgroundOf(profile)) : current.context,
    skillGap: current.skillGap && current.skillGap.careerTitle === career.title ? current.skillGap : null,
    source: `Career Finder match "${career.title}"`,
  };
}

/**
 * Skill gap result -> Roadmap form: the goal, the skills already in place and
 * (from a direct analysis) the level, with the analysis attached as context.
 */
export function roadmapDraftFromSkillGap(gap: SkillGapAnalysis, input: SkillGapInput | null, current: RoadmapDraft): RoadmapDraft {
  const have = gap.skillsYouHave.map((s) => s.skill);
  return {
    ...current,
    goal: clip(gap.careerTitle || input?.targetRole || current.goal, TOOL_LIMITS.goal),
    currentLevel: input?.experienceLevel ?? current.currentLevel,
    skills: clipSkills(have.length ? have : input?.currentSkills ?? current.skills),
    skillGap: gap,
    source: `your skill gap analysis for "${gap.careerTitle || input?.targetRole || "your target role"}"`,
  };
}

// ---------------------------------------------------------------------------
// Persistence (sessionStorage, validated on restore)
// ---------------------------------------------------------------------------

export const TOOLS_STORAGE_KEY = "careerlens:tools:v1";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const strList = (v: unknown) => (Array.isArray(v) ? clipSkills(v.filter((x): x is string => typeof x === "string")) : []);
const mode = (v: unknown, fallback: ToolMode): ToolMode => (v === "direct" || v === "matches" ? v : fallback);
const oneOf = (v: unknown, options: readonly string[], fallback: string) => (typeof v === "string" && options.includes(v) ? v : fallback);
const gapOrNull = (v: unknown) => (v !== undefined && v !== null && checkSkillGapShape(v) === null ? (v as SkillGapAnalysis) : null);

function parseSkillGapDraft(v: unknown): SkillGapDraft {
  const d = isRec(v) ? v : {};
  return {
    targetRole: str(d.targetRole, TOOL_LIMITS.targetRole),
    currentSkills: strList(d.currentSkills),
    experienceLevel: oneOf(d.experienceLevel, EXPERIENCE_LEVELS, ""),
    background: str(d.background, TOOL_LIMITS.background),
    jobDescription: str(d.jobDescription, TOOL_LIMITS.jobDescription),
    source: typeof d.source === "string" ? d.source.slice(0, 300) : null,
  };
}

function parseRoadmapDraft(v: unknown): RoadmapDraft {
  const d = isRec(v) ? v : {};
  return {
    goal: str(d.goal, TOOL_LIMITS.goal),
    currentLevel: oneOf(d.currentLevel, EXPERIENCE_LEVELS, ""),
    skills: strList(d.skills),
    learningStyle: oneOf(d.learningStyle, LEARNING_STYLES, LEARNING_STYLES[0]),
    weeklyTime: oneOf(d.weeklyTime, WEEKLY_TIME, WEEKLY_TIME[0]),
    timeline: oneOf(d.timeline, TIMELINES, TIMELINES[0]),
    context: str(d.context, TOOL_LIMITS.context),
    skillGap: gapOrNull(d.skillGap),
    source: typeof d.source === "string" ? d.source.slice(0, 300) : null,
  };
}

function parseDirectSkillGap(v: unknown): DirectSkillGap | null {
  if (!isRec(v)) return null;
  const input = validateSkillGapInput(v.input);
  if (!input.ok || checkSkillGapShape(v.result) !== null) return null;
  return { input: input.value, result: v.result as SkillGapAnalysis };
}

function parseDirectRoadmap(v: unknown): DirectRoadmap | null {
  if (!isRec(v)) return null;
  const input = validateRoadmapInput(v.input);
  if (!input.ok || checkRoadmapShape(v.result) !== null) return null;
  const result = v.result as LearningRoadmapData;
  const stages = new Set(result.stages.map((s) => s.stageNumber));
  const completed: Record<number, true> = {};
  if (isRec(v.completed)) {
    for (const [k, on] of Object.entries(v.completed)) {
      const n = Number(k);
      if (on === true && Number.isInteger(n) && stages.has(n)) completed[n] = true;
    }
  }
  return { input: input.value, result, basedOnSkillGap: typeof v.basedOnSkillGap === "string" ? v.basedOnSkillGap.slice(0, 150) : null, completed };
}

/** Restores saved tool state; anything invalid is dropped (never trusted). */
export function parseTools(raw: unknown, hasAssessment: boolean): ToolsState | null {
  if (!isRec(raw) || raw.version !== 1) return null;
  // Format check only (the app always writes it): saved data never expires.
  if (!Number.isFinite(Number(raw.savedAt))) return null;
  const fallback = initialTools(hasAssessment);
  return {
    skillGapMode: mode(raw.skillGapMode, fallback.skillGapMode),
    roadmapMode: mode(raw.roadmapMode, fallback.roadmapMode),
    skillGapDraft: parseSkillGapDraft(raw.skillGapDraft),
    roadmapDraft: parseRoadmapDraft(raw.roadmapDraft),
    skillGap: parseDirectSkillGap(raw.skillGap),
    roadmap: parseDirectRoadmap(raw.roadmap),
    // Optional: data saved before this field existed restores with empty text.
    pendingSkills: {
      skillGap: str(isRec(raw.pendingSkills) ? raw.pendingSkills.skillGap : "", PENDING_SKILL_TEXT_MAX),
      roadmap: str(isRec(raw.pendingSkills) ? raw.pendingSkills.roadmap : "", PENDING_SKILL_TEXT_MAX),
    },
  };
}

export function loadTools(hasAssessment: boolean): ToolsState {
  try {
    const raw = sessionStorage.getItem(TOOLS_STORAGE_KEY);
    if (raw) {
      const parsed = parseTools(JSON.parse(raw), hasAssessment);
      if (parsed) return parsed;
      sessionStorage.removeItem(TOOLS_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable or corrupt JSON: start fresh.
  }
  return initialTools(hasAssessment);
}

export function saveTools(state: ToolsState, now: number = Date.now()): void {
  try {
    sessionStorage.setItem(TOOLS_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: now, ...state }));
  } catch {
    // Storage unavailable (private mode, quota): the tools still work in memory.
  }
}
