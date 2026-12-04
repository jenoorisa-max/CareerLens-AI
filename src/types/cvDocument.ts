// Structured CV content used by the CV Improver (Stage 5).
//
// Only `lines` (descriptions, bullet points and the professional summary) can
// be rewritten. Titles, organisations, dates, locations, qualifications and
// skills are factual fields and are never changed by the AI.
// Contact details (name, email, phone, address, profile links) are NOT part of
// this content: the student types them locally for the PDF.

export type CvSectionKind =
  | "summary"
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications"
  | "achievements"
  | "activities"
  | "other";

export interface CvLine {
  /** Server-assigned, e.g. "s2e1l3". */
  id: string;
  text: string;
}

export interface CvEntry {
  id: string;
  /** Factual fields: never rewritten. Empty string when not present. */
  title: string;
  organization: string;
  dates: string;
  location: string;
  /** Descriptions / bullet points: the only rewritable text (except skills). */
  lines: CvLine[];
}

export interface CvSection {
  id: string;
  kind: CvSectionKind;
  /** The section heading as written in the CV, e.g. "Work Experience". */
  heading: string;
  entries: CvEntry[];
}

export interface CvDocument {
  sections: CvSection[];
}

/** POST /api/cv-extract result. */
export interface CvExtraction {
  document: CvDocument;
  /**
   * DOCX/text CVs only: ids of fields or lines that could not be found word for
   * word in the original text (the student should check them). Always empty
   * for PDF/image CVs, which the server cannot read itself.
   */
  unverifiedIds: string[];
  /** True when the source text could be checked (DOCX/text CVs). */
  verified: boolean;
}

export type CvImprovementStatus = "improved" | "unchanged" | "blocked";

export type FactViolationType =
  | "number"
  | "date"
  | "link"
  | "name"
  | "technology"
  | "claim"
  | "responsibility";

export interface FactViolation {
  type: FactViolationType;
  /** The added word or value that is not supported by the CV. */
  token: string;
}

export interface CvLineImprovement {
  id: string;
  original: string;
  /** Present only when status is "improved" (never for blocked suggestions). */
  improved?: string;
  reason: string;
  status: CvImprovementStatus;
  /** "[add …]" placeholders the student must fill in or remove. */
  placeholders: string[];
  /** Why a suggestion was blocked (status "blocked"). */
  violations?: FactViolation[];
}

/** POST /api/cv-improve result. */
export interface CvImprovementResult {
  items: CvLineImprovement[];
  counts: { improved: number; unchanged: number; blocked: number };
}
