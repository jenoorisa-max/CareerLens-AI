// CV Improver document rules, shared by the server (src/server/cv/) and, later,
// the browser editor, so both apply exactly the same structure and limits.
// Pure TypeScript, no dependencies.
import type { CvDocument, CvEntry, CvLine, CvSection, CvSectionKind } from "../types/cvDocument";

export const CV_DOCUMENT_LIMITS = {
  maxSections: 20,
  maxEntriesPerSection: 40,
  maxLinesPerEntry: 25,
  maxFieldChars: 200,
  maxHeadingChars: 80,
  maxLineChars: 800,
  /** Whole document (all fields and lines). */
  maxTotalChars: 30_000,
  /** Lines sent for improvement in one request. */
  maxRewritableLines: 150,
  maxTargetRoleChars: 120,
} as const;

export const CV_SECTION_KINDS: readonly CvSectionKind[] = [
  "summary", "education", "experience", "projects", "skills", "certifications", "achievements", "activities", "other",
];

/** Display names for section kinds, used when a section has no heading of its own. */
export const SECTION_LABELS: Record<CvSectionKind, string> = {
  summary: "Summary",
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  skills: "Skills",
  certifications: "Certifications",
  achievements: "Achievements",
  activities: "Activities",
  other: "Other",
};

/** A section's display title: its own heading, or the label for its kind. */
export const sectionTitle = (section: Pick<CvSection, "heading" | "kind">): string => section.heading || SECTION_LABELS[section.kind];

/** Skills are factual items, not descriptions: they are never rewritten. */
export const NON_REWRITABLE_KINDS: readonly CvSectionKind[] = ["skills"];

const ID = { section: /^s\d{1,2}$/, entry: /^s\d{1,2}e\d{1,2}$/, line: /^s\d{1,2}e\d{1,2}l\d{1,2}$/ };

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
/** Collapses whitespace and removes control characters; never changes words. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
function kindOf(value: unknown): CvSectionKind {
  const k = typeof value === "string" ? value.trim().toLowerCase() : "";
  return (CV_SECTION_KINDS as readonly string[]).includes(k) ? (k as CvSectionKind) : "other";
}

/**
 * Builds a clean document from loosely shaped data (AI output), assigning ids
 * in order. Empty entries/sections are dropped and everything is capped.
 */
export function buildDocument(raw: unknown): CvDocument {
  const L = CV_DOCUMENT_LIMITS;
  const rawSections = isRec(raw) && Array.isArray(raw.sections) ? raw.sections : [];
  const sections: CvSection[] = [];
  for (const rs of rawSections) {
    if (!isRec(rs) || sections.length >= L.maxSections) continue;
    const sid = `s${sections.length + 1}`;
    const entries: CvEntry[] = [];
    for (const re of Array.isArray(rs.entries) ? rs.entries : []) {
      if (!isRec(re) || entries.length >= L.maxEntriesPerSection) continue;
      const eid = `${sid}e${entries.length + 1}`;
      const lines: CvLine[] = [];
      for (const rl of Array.isArray(re.lines) ? re.lines : []) {
        const text = cleanText(isRec(rl) ? rl.text : rl, L.maxLineChars);
        if (text && lines.length < L.maxLinesPerEntry) lines.push({ id: `${eid}l${lines.length + 1}`, text });
      }
      const entry: CvEntry = {
        id: eid,
        title: cleanText(re.title, L.maxFieldChars),
        organization: cleanText(re.organization, L.maxFieldChars),
        dates: cleanText(re.dates, L.maxFieldChars),
        location: cleanText(re.location, L.maxFieldChars),
        lines,
      };
      if (entry.title || entry.organization || entry.dates || entry.location || lines.length) entries.push(entry);
    }
    if (entries.length) sections.push({ id: sid, kind: kindOf(rs.kind), heading: cleanText(rs.heading, L.maxHeadingChars), entries });
  }
  return { sections };
}

/** Every text value in reading order (used for limits and the fact guard). */
export function documentTexts(doc: CvDocument): string[] {
  const out: string[] = [];
  for (const s of doc.sections) {
    out.push(s.heading);
    for (const e of s.entries) out.push(e.title, e.organization, e.dates, e.location, ...e.lines.map((l) => l.text));
  }
  return out.filter(Boolean);
}

export function documentLength(doc: CvDocument): number {
  return documentTexts(doc).reduce((n, t) => n + t.length, 0);
}

export interface RewritableLine {
  line: CvLine;
  section: CvSection;
  entry: CvEntry;
}

/** Lines the AI may rewrite: descriptions, bullets and the summary (not skills). */
export function rewritableLines(doc: CvDocument): RewritableLine[] {
  const out: RewritableLine[] = [];
  for (const section of doc.sections) {
    if (NON_REWRITABLE_KINDS.includes(section.kind)) continue;
    for (const entry of section.entries) for (const line of entry.lines) out.push({ line, section, entry });
  }
  return out;
}

export type DocumentValidation = { ok: true; document: CvDocument } | { ok: false; error: string };

/**
 * Strict check of a document sent back by the browser (after the student
 * reviewed it). Ids must be well formed and unique; sizes within limits.
 */
export function validateCvDocument(value: unknown): DocumentValidation {
  const L = CV_DOCUMENT_LIMITS;
  const bad = (error: string): DocumentValidation => ({ ok: false, error });
  if (!isRec(value) || !Array.isArray(value.sections)) return bad("The CV content is missing or invalid.");
  if (value.sections.length === 0) return bad("The CV content is empty.");
  if (value.sections.length > L.maxSections) return bad("The CV has too many sections.");
  const seen = new Set<string>();
  const fresh = (id: unknown, pattern: RegExp) => typeof id === "string" && pattern.test(id) && !seen.has(id) && (seen.add(id), true);
  const sections: CvSection[] = [];
  for (const s of value.sections) {
    if (!isRec(s) || !fresh(s.id, ID.section) || !(CV_SECTION_KINDS as readonly unknown[]).includes(s.kind)) return bad("The CV content is invalid.");
    if (!Array.isArray(s.entries) || s.entries.length > L.maxEntriesPerSection) return bad("A CV section has too many entries.");
    const entries: CvEntry[] = [];
    for (const e of s.entries) {
      if (!isRec(e) || !fresh(e.id, ID.entry) || !String(e.id).startsWith(`${s.id}e`)) return bad("The CV content is invalid.");
      for (const f of ["title", "organization", "dates", "location"] as const) {
        if (typeof e[f] !== "string" || (e[f] as string).length > L.maxFieldChars) return bad("A CV field is too long or invalid.");
      }
      if (!Array.isArray(e.lines) || e.lines.length > L.maxLinesPerEntry) return bad("A CV entry has too many lines.");
      const lines: CvLine[] = [];
      for (const l of e.lines) {
        if (!isRec(l) || !fresh(l.id, ID.line) || !String(l.id).startsWith(`${e.id}l`) || typeof l.text !== "string") return bad("The CV content is invalid.");
        if (l.text.length > L.maxLineChars) return bad("A CV line is too long.");
        lines.push({ id: l.id as string, text: cleanText(l.text, L.maxLineChars) });
      }
      entries.push({ id: e.id as string, title: cleanText(e.title, L.maxFieldChars), organization: cleanText(e.organization, L.maxFieldChars),
        dates: cleanText(e.dates, L.maxFieldChars), location: cleanText(e.location, L.maxFieldChars), lines });
    }
    if (typeof s.heading !== "string" || s.heading.length > L.maxHeadingChars) return bad("A CV heading is too long or invalid.");
    sections.push({ id: s.id as string, kind: s.kind as CvSectionKind, heading: cleanText(s.heading, L.maxHeadingChars), entries });
  }
  const document = { sections };
  if (documentLength(document) > L.maxTotalChars) return bad("The CV content is too long. Please shorten it.");
  return { ok: true, document };
}
