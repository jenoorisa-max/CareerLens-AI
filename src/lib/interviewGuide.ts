// Interview Preparation in the browser, Get Suggestions mode and the mode
// choice: which mode is open, the guide form draft and the generated guide.
// No React and no requests (App.tsx sends the single guide request through the
// shared request coordinator, so the global cooldown and duplicate protection apply).
//
// Stored in sessionStorage under its own key (per browser tab, cleared when the
// tab is closed), separate from Test Yourself (src/lib/interview.ts), so using
// one mode never changes the other's progress.
import {
  GUIDE_CATEGORIES,
  GUIDE_LEVELS,
  GUIDE_LIMITS,
  checkInterviewGuideShape,
  isUsableGuide,
  sanitizeInterviewGuide,
  validateGuideSetup,
  type GuideCategory,
  type GuideLevel,
  type GuideSetup,
  type InterviewGuide,
} from "../shared/interviewGuide";

/** "choose" is the mode selection screen. */
export type InterviewView = "choose" | "test" | "guide";
const VIEWS: readonly InterviewView[] = ["choose", "test", "guide"];

export type GuideDraft = GuideSetup;

export interface GuideResult {
  /** The details the guide was made for. */
  setup: GuideSetup;
  guide: InterviewGuide;
}

export interface GuideState {
  view: InterviewView;
  draft: GuideDraft;
  result: GuideResult | null;
}

export const EMPTY_GUIDE_DRAFT: GuideDraft = { role: "", experienceLevel: "Beginner", category: "Mixed", focus: "" };
export const INITIAL_GUIDE: GuideState = { view: "choose", draft: EMPTY_GUIDE_DRAFT, result: null };

/** Request coordinator key for Explore Interview Guide (one request per guide). */
export const INTERVIEW_GUIDE_KEY = "interview-guide";

export function guideRequest(setup: GuideSetup) {
  return { mode: "guide" as const, details: setup };
}

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** The form still describes the shown guide (otherwise a note says it is out of date). Same rule as Test Yourself. */
export function guideMatchesDraft(setup: GuideSetup, draft: GuideDraft): boolean {
  return norm(setup.role) === norm(draft.role) && setup.experienceLevel === draft.experienceLevel
    && setup.category === draft.category && norm(setup.focus) === norm(draft.focus);
}

export function guideStatus(state: GuideState): string | undefined {
  const r = state.result;
  return r ? `Interview guide ready: ${r.guide.questions.length} questions · ${r.guide.role}` : undefined;
}

// ---------------------------------------------------------------------------
// Persistence (sessionStorage, validated on restore)
// ---------------------------------------------------------------------------

export const GUIDE_STORAGE_KEY = "careerlens:interview-guide:v1";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  (typeof v === "string" && (options as readonly string[]).includes(v) ? (v as T) : fallback);

function parseDraft(v: unknown): GuideDraft {
  const d = isRec(v) ? v : {};
  return {
    role: str(d.role, GUIDE_LIMITS.role),
    experienceLevel: oneOf<GuideLevel>(d.experienceLevel, GUIDE_LEVELS, "Beginner"),
    category: oneOf<GuideCategory>(d.category, GUIDE_CATEGORIES, "Mixed"),
    focus: str(d.focus, GUIDE_LIMITS.focus),
  };
}

function parseResult(v: unknown): GuideResult | null {
  if (!isRec(v)) return null;
  const setup = validateGuideSetup(v.setup);
  if (!setup.ok || checkInterviewGuideShape(v.guide) !== null) return null;
  // Same cleaning as the server, so a tampered entry can never break the page.
  const guide = sanitizeInterviewGuide(v.guide, setup.value.role);
  return isUsableGuide(guide) ? { setup: setup.value, guide } : null;
}

/** Restores saved state; anything invalid is dropped (never trusted). */
export function parseGuideState(raw: unknown): GuideState | null {
  if (!isRec(raw) || raw.version !== 1) return null;
  if (!Number.isFinite(Number(raw.savedAt))) return null;
  return { view: oneOf<InterviewView>(raw.view, VIEWS, "choose"), draft: parseDraft(raw.draft), result: parseResult(raw.result) };
}

export function loadGuideState(): GuideState {
  try {
    const raw = sessionStorage.getItem(GUIDE_STORAGE_KEY);
    if (raw) {
      const parsed = parseGuideState(JSON.parse(raw));
      if (parsed) return parsed;
      sessionStorage.removeItem(GUIDE_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable or corrupt JSON: start fresh.
  }
  return INITIAL_GUIDE;
}

export function saveGuideState(state: GuideState, now: number = Date.now()): void {
  try {
    if (state.view === "choose" && !state.result && JSON.stringify(state.draft) === JSON.stringify(EMPTY_GUIDE_DRAFT)) {
      sessionStorage.removeItem(GUIDE_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(GUIDE_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: now, ...state }));
  } catch {
    // Storage unavailable (private mode, quota): the tool still works in memory.
  }
}
