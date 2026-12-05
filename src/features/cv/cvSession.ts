// CV Workspace persistence (Stage 1, Step 4). The ONLY CV code that touches
// browser storage.
//
// - sessionStorage only (this browser tab), never localStorage or IndexedDB:
//   the browser deletes it when the tab is closed. No automatic expiry.
// - Text-based work only: analysis results, the CV content as read and edited,
//   suggestions, decisions, the target role, the job description, contact
//   details typed for the PDF and which tab/step was open.
// - NEVER saved: the original file (PDF data, page images, DOCX text),
//   consent ticks, the "I've checked this content" tick, loading/error states,
//   PDF previews and the daily-limit lock.
// - Restoring never sends anything: it only fills the screen again.
import { CV_DOCUMENT_LIMITS, CV_SECTION_KINDS } from "../../shared/cvDocument";
import { CONTACT_LIMITS, EMPTY_CONTACT, type CvContact } from "./lib/pdf";
import type { Decision, Decisions } from "./lib/improve";
import type { CvAnalysis } from "../../types/cv";
import type { CvDocument, CvEntry, CvImprovementResult, CvLine, CvLineImprovement, CvSection, CvSectionKind, FactViolation } from "../../types/cvDocument";

import { CV_SESSION_KEY } from "./cvPage";

export { CV_SESSION_KEY };
const VERSION = 1;
/** Size guard (characters of saved JSON, about 1.5 MB): larger CV work is not kept. */
export const CV_SESSION_MAX_CHARS = 1_500_000;
const MAX_TEXT = 100_000;

export type CvTab = "analyze" | "improve";

/** The privacy explanation shown on the CV page and in both consent notices. */
export const CV_KEPT_IN_TAB_TEXT =
  "Your CV's text, results and edits are kept in this browser tab so a refresh or interruption doesn't lose your work. They are removed when you close the tab or use Clear CV data. Your original file is never saved.";

/** The file that was in use: a description only, never its contents. */
export interface SavedSource {
  /** Random id linking results to this upload. */
  id: string;
  kind: "pdf" | "docx" | "images";
  /** e.g. "my-cv.pdf" or "3 page images". */
  name: string;
}

export interface SavedExtraction {
  document: CvDocument;
  unverified: string[];
  verified: boolean;
  removedContactDetails: number;
  sourceId: string | null;
  sourceName: string;
}

export interface SavedSuggestions {
  document: CvDocument;
  result: CvImprovementResult;
  usedAnalysis: boolean;
}

export interface SavedImprover {
  extraction: SavedExtraction | null;
  targetRole: string;
  useAnalysis: boolean;
  suggestions: SavedSuggestions | null;
  decisions: Decisions;
  /** Suggestion edits still open (line id -> text being typed). */
  edits: Record<string, string>;
  contact: CvContact;
  finalView: "updated" | "compare";
}

export interface SavedCv {
  tab: CvTab;
  improveOpened: boolean;
  /** The CV page was the open page (used to reopen it after a refresh). */
  pageOpen: boolean;
  jobDescription: string;
  source: SavedSource | null;
  analysis: { result: CvAnalysis; uploadId: string | null } | null;
  improver: SavedImprover | null;
}

export type SaveOutcome = "saved" | "cleared" | "too-large" | "failed";

// ------------------------------------------------------------ upload ids

const ids = new WeakMap<object, string>();

/** A random id, e.g. "u-3f9c…" (not derived from the file). */
export function randomUploadId(): string {
  const bytes = new Uint8Array(12);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return "u-" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The random id of an uploaded CV object: the same object always has the same id; a new or changed upload gets a new one. */
export function uploadIdOf(upload: object): string {
  let id = ids.get(upload);
  if (!id) ids.set(upload, (id = randomUploadId()));
  return id;
}

// ------------------------------------------------------------ validation

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown, max: number = MAX_TEXT) => (typeof v === "string" ? v.slice(0, max) : "");
const strs = (v: unknown, max = 600, items = 200) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, items).map((x) => x.slice(0, max)) : []);
const recs = (v: unknown, items = 100) => (Array.isArray(v) ? v.filter(isRec).slice(0, items) : []);
const id = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length <= 64 ? v : null);
function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : fallback;
}

/** The document as the student last left it (text kept exactly, clipped to the editor's limits). */
export function parseDocument(v: unknown): CvDocument | null {
  if (!isRec(v) || !Array.isArray(v.sections)) return null;
  const L = CV_DOCUMENT_LIMITS;
  const sections: CvSection[] = [];
  for (const s of v.sections.slice(0, L.maxSections)) {
    if (!isRec(s) || !id(s.id) || !Array.isArray(s.entries)) return null;
    const entries: CvEntry[] = [];
    for (const e of s.entries.slice(0, L.maxEntriesPerSection)) {
      if (!isRec(e) || !id(e.id) || !Array.isArray(e.lines)) return null;
      const lines: CvLine[] = [];
      for (const l of e.lines.slice(0, L.maxLinesPerEntry)) {
        if (!isRec(l) || !id(l.id) || typeof l.text !== "string") return null;
        lines.push({ id: l.id as string, text: l.text.slice(0, L.maxLineChars) });
      }
      entries.push({ id: e.id as string, title: str(e.title, L.maxFieldChars), organization: str(e.organization, L.maxFieldChars),
        dates: str(e.dates, L.maxFieldChars), location: str(e.location, L.maxFieldChars), lines });
    }
    sections.push({ id: s.id as string, kind: oneOf<CvSectionKind>(s.kind, CV_SECTION_KINDS, "other"), heading: str(s.heading, L.maxHeadingChars), entries });
  }
  return { sections };
}

const VIOLATIONS: readonly FactViolation["type"][] = ["number", "date", "link", "name", "technology", "claim", "responsibility"];

function parseResult(v: unknown): CvImprovementResult | null {
  if (!isRec(v) || !Array.isArray(v.items) || !isRec(v.counts)) return null;
  const items: CvLineImprovement[] = [];
  for (const i of v.items.slice(0, 500)) {
    if (!isRec(i) || !id(i.id) || typeof i.original !== "string") return null;
    const status = oneOf(i.status, ["improved", "unchanged", "blocked"] as const, "unchanged");
    const item: CvLineImprovement = { id: i.id as string, original: str(i.original, 2000), reason: str(i.reason, 2000), status, placeholders: strs(i.placeholders, 200, 20) };
    if (typeof i.improved === "string" && status === "improved") item.improved = str(i.improved, 2000);
    if (Array.isArray(i.violations)) item.violations = recs(i.violations, 20).map((x) => ({ type: oneOf(x.type, VIOLATIONS, "claim"), token: str(x.token, 200) }));
    items.push(item);
  }
  const c = v.counts;
  if (!isNum(c.improved) || !isNum(c.unchanged) || !isNum(c.blocked)) return null;
  return { items, counts: { improved: c.improved, unchanged: c.unchanged, blocked: c.blocked } };
}

function parseDecision(v: unknown): Decision | null {
  if (!isRec(v)) return null;
  if (v.choice === "edited") return typeof v.text === "string" && v.text.trim() ? { choice: "edited", text: v.text.slice(0, CV_DOCUMENT_LIMITS.maxLineChars) } : null;
  return v.choice === "accepted" || v.choice === "original" || v.choice === "removed" ? { choice: v.choice } : null;
}

const SCORE = (v: unknown) => isRec(v) && isNum(v.score) ? { score: v.score, explanation: str(v.explanation, 2000) } : null;

/** A saved analysis, or null when anything the results page needs is missing. */
export function parseAnalysis(v: unknown): CvAnalysis | null {
  if (!isRec(v) || !isNum(v.overallScore) || !isRec(v.categoryScores) || !isRec(v.ats) || !isRec(v.keywords)) return null;
  const cs = v.categoryScores;
  const cats = [SCORE(cs.contentQuality), SCORE(cs.completeness), SCORE(cs.careerRelevance), SCORE(cs.professionalPresentation)];
  if (cats.some((c) => !c) || !isNum(v.ats.estimatedScore)) return null;
  const [contentQuality, completeness, careerRelevance, professionalPresentation] = cats as Array<{ score: number; explanation: string }>;
  const result: CvAnalysis = {
    candidateStage: oneOf(v.candidateStage, ["Student", "Fresh graduate", "Early career", "Experienced"] as const, "Student"),
    overallScore: v.overallScore,
    overallSummary: str(v.overallSummary, 2000),
    categoryScores: { contentQuality, completeness, careerRelevance, professionalPresentation },
    strengths: strs(v.strengths),
    weaknesses: strs(v.weaknesses),
    missingSections: recs(v.missingSections).map((m) => ({ section: str(m.section, 600), importance: oneOf(m.importance, ["Essential", "Recommended", "Optional"] as const, "Recommended"), suggestion: str(m.suggestion, 2000) })),
    languageIssues: recs(v.languageIssues).map((m) => ({ type: oneOf(m.type, ["Grammar", "Spelling", "Punctuation", "Style"] as const, "Style"), excerpt: str(m.excerpt, 2000), issue: str(m.issue, 2000), suggestion: str(m.suggestion, 2000) })),
    weakDescriptions: recs(v.weakDescriptions).map((m) => ({ excerpt: str(m.excerpt, 2000), problem: str(m.problem, 2000), suggestion: str(m.suggestion, 2000) })),
    formattingIssues: recs(v.formattingIssues).map((m) => ({ issue: str(m.issue, 2000), suggestion: str(m.suggestion, 2000) })),
    ats: { estimatedScore: v.ats.estimatedScore, summary: str(v.ats.summary, 2000), parsingRisks: strs(v.ats.parsingRisks) },
    keywords: { present: strs(v.keywords.present), missing: strs(v.keywords.missing) },
    improvements: recs(v.improvements).map((m) => ({ priority: oneOf(m.priority, ["High", "Medium", "Low"] as const, "Medium"), action: str(m.action, 2000), reason: str(m.reason, 2000) })),
  };
  const j = v.jobMatch;
  if (isRec(j) && isNum(j.matchScore)) {
    result.jobMatch = { matchScore: j.matchScore, summary: str(j.summary, 2000), matchedRequirements: strs(j.matchedRequirements), gaps: strs(j.gaps) };
  }
  return result;
}

function parseContact(v: unknown): CvContact {
  const c = isRec(v) ? v : {};
  const out = { ...EMPTY_CONTACT };
  for (const k of Object.keys(EMPTY_CONTACT) as Array<keyof CvContact>) out[k] = str(c[k], CONTACT_LIMITS[k]);
  return out;
}

function parseImprover(v: unknown): SavedImprover | null {
  if (!isRec(v)) return null;
  let extraction: SavedExtraction | null = null;
  if (isRec(v.extraction)) {
    const x = v.extraction;
    const document = parseDocument(x.document);
    if (document) {
      extraction = {
        document,
        unverified: strs(x.unverified, 64, 2000),
        verified: x.verified === true,
        removedContactDetails: isNum(x.removedContactDetails) && x.removedContactDetails > 0 ? Math.floor(x.removedContactDetails) : 0,
        sourceId: id(x.sourceId),
        sourceName: str(x.sourceName, 300) || "your CV",
      };
    }
  }
  let suggestions: SavedSuggestions | null = null;
  if (extraction && isRec(v.suggestions)) {
    const document = parseDocument(v.suggestions.document);
    const result = parseResult(v.suggestions.result);
    if (document && result) suggestions = { document, result, usedAnalysis: v.suggestions.usedAnalysis === true };
  }
  const decisions: Decisions = {};
  const edits: Record<string, string> = {};
  if (suggestions) {
    const known = new Set(suggestions.result.items.map((i) => i.id));
    for (const [k, d] of Object.entries(isRec(v.decisions) ? v.decisions : {})) {
      const parsed = parseDecision(d);
      if (known.has(k) && parsed) decisions[k] = parsed;
    }
    for (const [k, t] of Object.entries(isRec(v.edits) ? v.edits : {})) {
      if (known.has(k) && typeof t === "string") edits[k] = t.slice(0, CV_DOCUMENT_LIMITS.maxLineChars);
    }
  }
  return {
    extraction,
    targetRole: str(v.targetRole, CV_DOCUMENT_LIMITS.maxTargetRoleChars),
    useAnalysis: v.useAnalysis !== false,
    suggestions,
    decisions,
    edits,
    contact: parseContact(v.contact),
    finalView: v.finalView === "compare" ? "compare" : "updated",
  };
}

/** Checks saved data entry by entry. Returns null when it is unusable (wrong version or shape). */
export function parseCvSession(raw: unknown): SavedCv | null {
  if (!isRec(raw) || raw.version !== VERSION) return null;
  const s = raw.source;
  const source: SavedSource | null = isRec(s) && id(s.id) && (s.kind === "pdf" || s.kind === "docx" || s.kind === "images")
    ? { id: s.id as string, kind: s.kind, name: str(s.name, 300) || "your CV" } : null;
  const a = raw.analysis;
  const result = isRec(a) ? parseAnalysis(a.result) : null;
  return {
    tab: raw.tab === "improve" ? "improve" : "analyze",
    improveOpened: raw.improveOpened === true || raw.tab === "improve",
    pageOpen: raw.pageOpen === true,
    jobDescription: str(raw.jobDescription),
    source,
    analysis: result && isRec(a) ? { result, uploadId: id(a.uploadId) } : null,
    improver: parseImprover(raw.improver),
  };
}

// ------------------------------------------------------------ storage

function storage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** The saved CV work of this tab, or null. Invalid data is removed. */
export function loadCvSession(): SavedCv | null {
  const store = storage();
  if (!store) return null;
  try {
    const text = store.getItem(CV_SESSION_KEY);
    if (!text) return null;
    const parsed = parseCvSession(JSON.parse(text));
    if (!parsed) store.removeItem(CV_SESSION_KEY);
    return parsed;
  } catch {
    try { store.removeItem(CV_SESSION_KEY); } catch { /* storage blocked */ }
    return null;
  }
}

/** True when there is nothing worth keeping (a fresh tab writes nothing). */
export function isEmptyCv(cv: SavedCv): boolean {
  const i = cv.improver;
  const improverEmpty = !i || (!i.extraction && !i.suggestions && !i.targetRole.trim() && Object.values(i.contact).every((v) => !v.trim()));
  return !cv.source && !cv.analysis && !cv.jobDescription.trim() && improverEmpty;
}

/**
 * Saves the CV work (or removes it when empty). Over the size guard nothing is
 * written and any older copy is removed, so a refresh never brings back
 * outdated work. Never throws.
 */
export function saveCvSession(cv: SavedCv): SaveOutcome {
  const store = storage();
  if (!store) return "failed";
  try {
    if (isEmptyCv(cv)) {
      store.removeItem(CV_SESSION_KEY);
      return "cleared";
    }
    const text = JSON.stringify({ version: VERSION, ...cv });
    if (text.length > CV_SESSION_MAX_CHARS) {
      store.removeItem(CV_SESSION_KEY);
      return "too-large";
    }
    store.setItem(CV_SESSION_KEY, text);
    return "saved";
  } catch {
    try { store.removeItem(CV_SESSION_KEY); } catch { /* storage blocked */ }
    return "failed";
  }
}

/** Removes the saved CV work only (other CareerLens data is untouched). */
export function clearCvSession(): void {
  try { storage()?.removeItem(CV_SESSION_KEY); } catch { /* storage blocked */ }
}
