// Career Finder form typed but not yet searched (including half-typed skill
// and interest text), kept in sessionStorage so a refresh, a page switch or a
// mobile tab reload does not lose it. Per browser tab, cleared when the tab is
// closed (no time limit). Removed after a successful search (the profile then
// lives in the saved assessment, src/lib/session.ts) and on New Assessment.
// Restoring it never sends a request: the user still presses the search button.
import { PROFILE_LIMITS } from "../shared/profile";
import type { StudentProfile } from "../types/career";

export const FINDER_DRAFT_KEY = "careerlens:finder-draft:v1";
const VERSION = 1;
/** Text typed in a tag box but not yet added (may be a comma-separated list). */
export const PENDING_TAG_TEXT_MAX = 1000;

export interface FinderDraft {
  name: string;
  educationLevel: string;
  fieldOfStudy: string;
  skills: string[];
  /** Skill text typed but not yet added as a tag. */
  skillInput: string;
  interests: string[];
  /** Interest text typed but not yet added as a tag. */
  interestInput: string;
  careerGoals: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const tags = (v: unknown) =>
  Array.isArray(v)
    ? v
        .filter((t): t is string => typeof t === "string" && t.trim() !== "")
        .map((t) => t.slice(0, PROFILE_LIMITS.tagLength))
        .slice(0, PROFILE_LIMITS.maxTags)
    : [];

/**
 * Validates a saved draft. Wrong version or not an object: null. Fields are
 * clipped to the form's limits; a missing or invalid field becomes empty.
 * The search still validates everything before any request is sent.
 */
export function parseFinderDraft(raw: unknown): FinderDraft | null {
  if (!isRecord(raw) || raw.version !== VERSION || !isRecord(raw.draft)) return null;
  const d = raw.draft;
  return {
    name: text(d.name, PROFILE_LIMITS.name),
    educationLevel: text(d.educationLevel, PROFILE_LIMITS.educationLevel),
    fieldOfStudy: text(d.fieldOfStudy, PROFILE_LIMITS.fieldOfStudy),
    skills: tags(d.skills),
    skillInput: text(d.skillInput, PENDING_TAG_TEXT_MAX),
    interests: tags(d.interests),
    interestInput: text(d.interestInput, PENDING_TAG_TEXT_MAX),
    careerGoals: text(d.careerGoals, PROFILE_LIMITS.careerGoals),
  };
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/**
 * True when the saved draft is exactly the profile that was searched (the
 * search trims text and adds half-typed tag text before sending). False when
 * the user changed anything after submitting, so those newer edits are kept.
 */
export function draftMatchesProfile(draft: FinderDraft | null, profile: StudentProfile): boolean {
  if (!draft) return false;
  return (
    draft.name.trim() === profile.name &&
    draft.educationLevel === profile.educationLevel &&
    draft.fieldOfStudy.trim() === profile.fieldOfStudy &&
    sameList(draft.skills, profile.skills) &&
    sameList(draft.interests, profile.interests) &&
    draft.careerGoals.trim() === profile.careerGoals &&
    draft.skillInput.trim() === "" &&
    draft.interestInput.trim() === ""
  );
}

/** After a successful search: drop the draft only if it is what was searched. */
export function clearFinderDraftIfSearched(profile: StudentProfile): void {
  if (draftMatchesProfile(loadFinderDraft(), profile)) clearFinderDraft();
}

export function loadFinderDraft(): FinderDraft | null {
  try {
    const stored = sessionStorage.getItem(FINDER_DRAFT_KEY);
    if (!stored) return null;
    const draft = parseFinderDraft(JSON.parse(stored));
    if (!draft) clearFinderDraft(); // invalid data or another version
    return draft;
  } catch {
    return null; // corrupt JSON or storage unavailable
  }
}

export function saveFinderDraft(draft: FinderDraft): void {
  try {
    sessionStorage.setItem(FINDER_DRAFT_KEY, JSON.stringify({ version: VERSION, draft }));
  } catch {
    // Storage full or unavailable: the form keeps working without persistence.
  }
}

export function clearFinderDraft(): void {
  try {
    sessionStorage.removeItem(FINDER_DRAFT_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
