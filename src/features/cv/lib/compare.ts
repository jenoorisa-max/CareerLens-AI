// Before/after comparison for the CV Improver (display only).
//
// "Before" is the content the student confirmed in step 2 ("Check the
// content"), including their own corrections: it is NOT the raw uploaded file.
// "After" is that content with the student's decisions applied
// (applyDecisions). Pure functions: no AI, no I/O, no state.
import { sectionTitle } from "../../../shared/cvDocument";
import type { CvDocument, CvSectionKind } from "../../../types/cvDocument";

export type LineChange = "unchanged" | "changed" | "removed";

export interface CompareLine {
  id: string;
  before: string;
  /** null when the student removed the line. */
  after: string | null;
  change: LineChange;
}

export interface CompareEntry {
  id: string;
  /** Title and organisation (never rewritten), e.g. "Intern — Acme". */
  heading: string;
  /** Dates and location (never rewritten). */
  meta: string;
  lines: CompareLine[];
}

export interface CompareSection {
  id: string;
  kind: CvSectionKind;
  title: string;
  entries: CompareEntry[];
}

export interface CvComparison {
  sections: CompareSection[];
  counts: Record<LineChange, number>;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Pairs every line of `before` with the same line (by id) in `after`.
 * Titles, organisations, dates, locations and skills are never rewritten, so
 * they are shown once as context; skills are compared as one joined line.
 */
export function compareDocuments(before: CvDocument, after: CvDocument): CvComparison {
  const afterLines = new Map<string, string>();
  const afterEntries = new Map<string, string[]>();
  for (const s of after.sections) {
    for (const e of s.entries) {
      afterEntries.set(e.id, e.lines.map((l) => l.text));
      for (const l of e.lines) afterLines.set(l.id, l.text);
    }
  }

  const counts: Record<LineChange, number> = { unchanged: 0, changed: 0, removed: 0 };
  const pair = (id: string, beforeText: string, afterText: string | null): CompareLine => {
    const change: LineChange = afterText === null ? "removed" : squash(afterText) === squash(beforeText) ? "unchanged" : "changed";
    counts[change]++;
    return { id, before: beforeText, after: afterText, change };
  };

  const sections: CompareSection[] = [];
  for (const s of before.sections) {
    const entries: CompareEntry[] = [];
    for (const e of s.entries) {
      const heading = [e.title, e.organization].filter(Boolean).join(" — ");
      const meta = [e.dates, e.location].filter(Boolean).join(" · ");
      let lines: CompareLine[];
      if (s.kind === "skills") {
        const beforeText = e.lines.map((l) => l.text).join(", ");
        const afterList = afterEntries.get(e.id);
        lines = beforeText ? [pair(`${e.id}-skills`, beforeText, afterList?.length ? afterList.join(", ") : null)] : [];
      } else {
        lines = e.lines.map((l) => pair(l.id, l.text, afterLines.has(l.id) ? (afterLines.get(l.id) as string) : null));
      }
      if (heading || meta || lines.length) entries.push({ id: e.id, heading, meta, lines });
    }
    if (entries.length) sections.push({ id: s.id, kind: s.kind, title: sectionTitle(s), entries });
  }
  return { sections, counts };
}

/** e.g. "3 lines changed · 1 removed · 12 unchanged". */
export function describeComparison(counts: Record<LineChange, number>): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [
    plural(counts.changed, "line changed", "lines changed"),
    `${counts.removed} removed`,
    `${counts.unchanged} unchanged`,
  ].join(" · ");
}
