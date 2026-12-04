// CV Improver (browser side): editing the extracted CV content, building the
// /api/cv-improve request, and applying the student's decisions.
// Pure functions (no React, no I/O), so every rule is unit-tested.
//
// Rules enforced here:
// - only the student's confirmed content is sent, with contact details removed;
// - the request uses the same limits as the server (src/shared/cvDocument.ts);
// - a suggestion can only be accepted if it passed the server's fact guard
//   ("improved"); blocked suggestions carry no text and can never be accepted;
// - every suggestion needs the student's own decision (no "accept all").
import { CV_DOCUMENT_LIMITS, documentTexts, rewritableLines, validateCvDocument } from "../../../shared/cvDocument";
import { checkRewrite, findPlaceholders, VIOLATION_LABELS } from "../../../shared/cvFactGuard";
import { CV_LIMITS } from "../../../shared/cvLimits";
import { scrubContactDetails } from "./redaction";
import type { CvAnalysis } from "../../../types/cv";
import type { CvDocument, CvEntry, CvExtraction, CvImprovementResult, CvLineImprovement, FactViolation } from "../../../types/cvDocument";

/** /api/cv-extract result (the server also reports how many contact details it removed). */
export type CvExtractResponse = CvExtraction & { removedContactDetails?: number };

export const IMPROVE_MESSAGES = {
  consent: "Please confirm the privacy notice to continue.",
  reviewed: "Please confirm that you've checked the content against your CV.",
  nothingToImprove: "There are no descriptions or bullet points to improve in this CV.",
  tooManyLines: "Your CV has too many lines to improve at once. Please shorten it.",
  targetRole: `The target role can be at most ${CV_DOCUMENT_LIMITS.maxTargetRoleChars} characters.`,
  jobDescription: `The job description can be at most ${CV_LIMITS.maxJobDescriptionChars.toLocaleString("en-US")} characters.`,
  emptyEdit: "Please enter some text, or keep the original.",
  longEdit: `This line can be at most ${CV_DOCUMENT_LIMITS.maxLineChars} characters.`,
} as const;

export type EntryField = "title" | "organization" | "dates" | "location";

// ------------------------------------------------------------ editing (immutable)

const mapEntries = (doc: CvDocument, fn: (e: CvEntry) => CvEntry): CvDocument => ({
  sections: doc.sections.map((s) => ({ ...s, entries: s.entries.map(fn) })),
});

export function setHeading(doc: CvDocument, sectionId: string, heading: string): CvDocument {
  return { sections: doc.sections.map((s) => (s.id === sectionId ? { ...s, heading } : s)) };
}

export function setEntryField(doc: CvDocument, entryId: string, field: EntryField, value: string): CvDocument {
  return mapEntries(doc, (e) => (e.id === entryId ? { ...e, [field]: value } : e));
}

export function setLine(doc: CvDocument, lineId: string, text: string): CvDocument {
  return mapEntries(doc, (e) => ({ ...e, lines: e.lines.map((l) => (l.id === lineId ? { ...l, text } : l)) }));
}

export function removeLine(doc: CvDocument, lineId: string): CvDocument {
  return mapEntries(doc, (e) => ({ ...e, lines: e.lines.filter((l) => l.id !== lineId) }));
}

/** The next free line id in an entry ("s2e1l4"), within the server's id format and limits. */
export function nextLineId(entry: CvEntry): string | null {
  if (entry.lines.length >= CV_DOCUMENT_LIMITS.maxLinesPerEntry) return null;
  const used = new Set(entry.lines.map((l) => l.id));
  for (let n = 1; n <= 99; n++) if (!used.has(`${entry.id}l${n}`)) return `${entry.id}l${n}`;
  return null;
}

export function addLine(doc: CvDocument, entryId: string): { document: CvDocument; id: string | null } {
  let id: string | null = null;
  const document = mapEntries(doc, (e) => {
    if (e.id !== entryId) return e;
    id = nextLineId(e);
    return id ? { ...e, lines: [...e.lines, { id, text: "" }] } : e;
  });
  return { document, id };
}

export function removeEntry(doc: CvDocument, entryId: string): CvDocument {
  return { sections: doc.sections.map((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== entryId) })) };
}

export function removeSection(doc: CvDocument, sectionId: string): CvDocument {
  return { sections: doc.sections.filter((s) => s.id !== sectionId) };
}

// ------------------------------------------------------------ sending

/**
 * The content as it will be sent: trimmed, empty lines/entries/sections
 * dropped, and detected contact details removed (the student's editor copy is
 * not changed). `removed` counts the contact details taken out.
 */
export function prepareDocument(doc: CvDocument): { document: CvDocument; removed: number } {
  const tidy: CvDocument = {
    sections: doc.sections
      .map((s) => ({
        ...s,
        heading: s.heading.trim(),
        entries: s.entries
          .map((e) => ({
            ...e,
            title: e.title.trim(), organization: e.organization.trim(), dates: e.dates.trim(), location: e.location.trim(),
            lines: e.lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, " ").trim() })).filter((l) => l.text),
          }))
          .filter((e) => e.title || e.organization || e.dates || e.location || e.lines.length),
      }))
      .filter((s) => s.entries.length),
  };
  return scrubContactDetails(tidy);
}

/** Returns an error message, or null when the content can be sent. Mirrors the server's checks. */
export function checkDocument(doc: CvDocument): string | null {
  if (doc.sections.length === 0) return IMPROVE_MESSAGES.nothingToImprove;
  const valid = validateCvDocument(doc);
  if (!valid.ok) return valid.error;
  const lines = rewritableLines(valid.document).length;
  if (lines === 0) return IMPROVE_MESSAGES.nothingToImprove;
  if (lines > CV_DOCUMENT_LIMITS.maxRewritableLines) return IMPROVE_MESSAGES.tooManyLines;
  return null;
}

export interface ImproveHints {
  weakDescriptions: Array<{ excerpt: string; problem: string }>;
  improvements: string[];
  missingKeywords: string[];
}

/** Focus hints from the CV analysis (only the parts that help with wording). */
export function hintsFromAnalysis(analysis: CvAnalysis | null | undefined): ImproveHints | undefined {
  if (!analysis) return undefined;
  const hints: ImproveHints = {
    weakDescriptions: analysis.weakDescriptions.slice(0, 12).map((w) => ({ excerpt: w.excerpt, problem: w.problem })),
    improvements: analysis.improvements.slice(0, 12).map((m) => m.action),
    missingKeywords: analysis.keywords.missing.slice(0, 25),
  };
  return hints.weakDescriptions.length || hints.improvements.length || hints.missingKeywords.length ? hints : undefined;
}

export interface CvImproveRequest {
  consent: { geminiFreeTier: true; noPermanentStorage: true };
  document: CvDocument;
  targetRole?: string;
  jobDescription?: string;
  hints?: ImproveHints;
}

export function checkImproveOptions(options: { targetRole: string; jobDescription: string }): string | null {
  if (options.targetRole.trim().length > CV_DOCUMENT_LIMITS.maxTargetRoleChars) return IMPROVE_MESSAGES.targetRole;
  if (options.jobDescription.trim().length > CV_LIMITS.maxJobDescriptionChars) return IMPROVE_MESSAGES.jobDescription;
  return null;
}

export function buildImproveRequest(document: CvDocument, options: { targetRole: string; jobDescription: string; hints?: ImproveHints }): CvImproveRequest {
  const targetRole = options.targetRole.trim();
  const jobDescription = options.jobDescription.trim();
  return {
    consent: { geminiFreeTier: true, noPermanentStorage: true },
    document,
    ...(targetRole ? { targetRole } : {}),
    ...(jobDescription ? { jobDescription } : {}),
    ...(options.hints ? { hints: options.hints } : {}),
  };
}

// ------------------------------------------------------------ decisions

/** "removed": the student leaves this line out of their CV. */
export type Decision = { choice: "accepted" } | { choice: "original" } | { choice: "edited"; text: string } | { choice: "removed" };
export type Decisions = Record<string, Decision>;

/** Only a suggestion that passed the fact guard can be accepted. */
export function canAccept(item: CvLineImprovement): boolean {
  return item.status === "improved" && typeof item.improved === "string" && item.improved.length > 0;
}

/** Records a decision. Accepting a blocked or unchanged suggestion is refused (decisions returned unchanged). */
export function decide(decisions: Decisions, item: CvLineImprovement, decision: Decision): Decisions {
  if (decision.choice === "accepted" && !canAccept(item)) return decisions;
  if (decision.choice === "edited") {
    const text = decision.text.replace(/\s+/g, " ").trim();
    if (!text || text.length > CV_DOCUMENT_LIMITS.maxLineChars) return decisions;
    return { ...decisions, [item.id]: { choice: "edited", text } };
  }
  return { ...decisions, [item.id]: decision };
}

export function undecide(decisions: Decisions, id: string): Decisions {
  const next = { ...decisions };
  delete next[id];
  return next;
}

/** The text a line will have: undecided lines keep the original; removed lines have none. */
export function finalText(item: CvLineImprovement, decision: Decision | undefined): string {
  if (decision?.choice === "accepted" && canAccept(item)) return item.improved as string;
  if (decision?.choice === "edited") return decision.text;
  if (decision?.choice === "removed") return "";
  return item.original;
}

/** The confirmed content with the student's decisions applied. */
export function applyDecisions(doc: CvDocument, result: CvImprovementResult, decisions: Decisions): CvDocument {
  const byId = new Map(result.items.map((i) => [i.id, i]));
  return mapEntries(doc, (e) => ({
    ...e,
    lines: e.lines
      .map((l) => {
        const item = byId.get(l.id);
        return item ? { ...l, text: finalText(item, decisions[l.id]) } : l;
      })
      .filter((l) => l.text), // lines the student removed
  }));
}

export interface ReviewProgress {
  /** Suggestions that need the student's decision (improved ones). */
  total: number;
  reviewed: number;
  accepted: number;
  edited: number;
  kept: number;
  removed: number;
  /** "[add …]" placeholders still in the final content. */
  placeholdersLeft: number;
}

export function reviewProgress(result: CvImprovementResult, decisions: Decisions): ReviewProgress {
  const p: ReviewProgress = { total: 0, reviewed: 0, accepted: 0, edited: 0, kept: 0, removed: 0, placeholdersLeft: 0 };
  for (const item of result.items) {
    const d = decisions[item.id];
    if (canAccept(item)) {
      p.total++;
      if (d) p.reviewed++;
    }
    if (d?.choice === "accepted" && canAccept(item)) p.accepted++;
    else if (d?.choice === "edited") p.edited++;
    else if (d?.choice === "original" && canAccept(item)) p.kept++;
    else if (d?.choice === "removed") p.removed++;
    p.placeholdersLeft += findPlaceholders(finalText(item, d)).length;
  }
  return p;
}

/** What a rewrite of this line may draw on: its own entry, or the whole CV for the summary (same as the server). */
export function lineContext(doc: CvDocument, lineId: string): string {
  for (const s of doc.sections) {
    for (const e of s.entries) {
      if (!e.lines.some((l) => l.id === lineId)) continue;
      if (s.kind === "summary") return documentTexts(doc).join("\n");
      return [e.title, e.organization, e.dates, e.location, ...e.lines.map((l) => l.text)].join("\n");
    }
  }
  return "";
}

/**
 * The student's own edits are theirs to make (e.g. filling in a real number),
 * so they are never blocked, but anything new is pointed out so they can
 * double-check it is true.
 */
export function editWarnings(original: string, edited: string, context: string): FactViolation[] {
  return checkRewrite(original, edited, context);
}

export function describeViolation(v: FactViolation): string {
  return `${VIOLATION_LABELS[v.type]}: “${v.token}”`;
}

/** Splits text so "[add …]" placeholders can be highlighted. */
export function splitPlaceholders(text: string): Array<{ text: string; placeholder: boolean }> {
  const out: Array<{ text: string; placeholder: boolean }> = [];
  const re = /\[(?:add|insert)\s[^[\]\d\n]{2,80}\]/gi;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), placeholder: false });
    out.push({ text: m[0], placeholder: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), placeholder: false });
  return out;
}

/** Plain-text version of the final content (headings, entries, bullet points). */
export function documentToPlainText(doc: CvDocument): string {
  const parts: string[] = [];
  for (const s of doc.sections) {
    parts.push(s.heading.toUpperCase() || s.kind.toUpperCase());
    for (const e of s.entries) {
      const head = [e.title, e.organization].filter(Boolean).join(" — ");
      const meta = [e.dates, e.location].filter(Boolean).join(" · ");
      if (head || meta) parts.push([head, meta].filter(Boolean).join(" | "));
      for (const l of e.lines) parts.push(s.kind === "summary" ? l.text : `• ${l.text}`);
    }
    parts.push("");
  }
  return parts.join("\n").trim();
}
