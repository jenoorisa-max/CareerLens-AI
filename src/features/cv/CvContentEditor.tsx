import React from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { CV_DOCUMENT_LIMITS, SECTION_LABELS } from "../../shared/cvDocument";
import { addLine, removeEntry, removeLine, removeSection, setEntryField, setHeading, setLine, type EntryField } from "./lib/improve";
import type { CvDocument, CvSectionKind } from "../../types/cvDocument";

/** Re-exported for the other CV components (defined in src/shared/cvDocument.ts). */
export { SECTION_LABELS };

const FIELDS: Array<[EntryField, string]> = [
  ["title", "Title"],
  ["organization", "Organisation"],
  ["dates", "Dates"],
  ["location", "Location"],
];

interface CvContentEditorProps {
  document: CvDocument;
  /** Ids of entries/lines that could not be found word for word in the file. */
  unverified: ReadonlySet<string>;
  disabled: boolean;
  onChange: (document: CvDocument, editedId?: string) => void;
}

function CheckFlag({ id }: { id: string }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-xs font-medium text-amber-900">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Please check: this wasn't found word for word in your file.
    </p>
  );
}

/**
 * Review and correction of the extracted CV content before any suggestion is
 * requested. The student can fix anything that was read wrongly, remove
 * content, and add bullet points. Nothing here is sent until they confirm.
 */
export default function CvContentEditor({ document, unverified, disabled, onChange }: CvContentEditorProps) {
  const L = CV_DOCUMENT_LIMITS;
  return (
    <div className="space-y-5">
      {document.sections.map((section) => {
        const label = SECTION_LABELS[section.kind];
        const name = section.heading || label;
        return (
          <section key={section.id} className="rounded-card border border-line bg-surface p-4 sm:p-5" aria-labelledby={`cv-edit-${section.id}-label`}>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <h3 id={`cv-edit-${section.id}-label`} className="flex items-center gap-2 text-sm font-bold text-ink">
                  <span className="cl-badge">{label}</span>
                  <span className="min-w-0 truncate">{name}</span>
                </h3>
                <label htmlFor={`cv-edit-${section.id}-heading`} className="cl-label mb-0 mt-2">Section heading</label>
                <input id={`cv-edit-${section.id}-heading`} className="cl-input mt-1" value={section.heading} maxLength={L.maxHeadingChars} disabled={disabled}
                  onChange={(e) => onChange(setHeading(document, section.id, e.target.value))} />
              </div>
              <button type="button" className="cl-btn cl-btn-ghost text-xs" disabled={disabled}
                onClick={() => onChange(removeSection(document, section.id))} aria-label={`Remove the ${name} section`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove section
              </button>
            </div>
            {section.kind === "skills" && (
              <p className="mt-2 text-xs text-ink-muted">Skills are kept exactly as you confirm them. They are never rewritten.</p>
            )}

            <ol className="mt-4 space-y-4">
              {section.entries.map((entry, entryIndex) => {
                const entryName = entry.title || entry.organization || `${label} item ${entryIndex + 1}`;
                const entryFlagged = unverified.has(entry.id);
                const fields = section.kind === "summary" ? [] : section.kind === "skills" ? FIELDS.slice(0, 1) : FIELDS;
                return (
                  <li key={entry.id} className={`rounded-control border p-3.5 ${entryFlagged ? "border-amber-300 bg-amber-50/60" : "border-line bg-canvas"}`}>
                    {fields.length > 0 && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {fields.map(([field, fieldLabel]) => {
                          const id = `cv-edit-${entry.id}-${field}`;
                          return (
                            <div key={field}>
                              <label htmlFor={id} className="cl-label mb-0">{section.kind === "skills" ? "Group label" : fieldLabel}</label>
                              <input id={id} className="cl-input mt-1" value={entry[field]} maxLength={L.maxFieldChars} disabled={disabled}
                                aria-describedby={entryFlagged ? `cv-edit-${entry.id}-flag` : undefined}
                                onChange={(e) => onChange(setEntryField(document, entry.id, field, e.target.value), entry.id)} />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {entryFlagged && <CheckFlag id={`cv-edit-${entry.id}-flag`} />}

                    <ul className={`space-y-2.5 ${fields.length ? "mt-3" : ""}`} aria-label={`${section.kind === "skills" ? "Skills" : "Lines"} in ${entryName}`}>
                      {entry.lines.map((line, lineIndex) => {
                        const id = `cv-edit-${line.id}`;
                        const flagged = unverified.has(line.id);
                        const lineLabel = section.kind === "skills" ? `Skill ${lineIndex + 1}` : section.kind === "summary" ? `Summary sentence ${lineIndex + 1}` : `Bullet point ${lineIndex + 1}`;
                        return (
                          <li key={line.id}>
                            <div className="flex items-baseline justify-between gap-2">
                              <label htmlFor={id} className="text-xs font-semibold text-ink-muted">{lineLabel}</label>
                              <button type="button" className="cl-btn cl-btn-ghost px-2 py-1 text-xs" disabled={disabled}
                                onClick={() => onChange(removeLine(document, line.id))} aria-label={`Remove ${lineLabel.toLowerCase()} of ${entryName}`}>
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                              </button>
                            </div>
                            <textarea id={id} rows={section.kind === "skills" ? 1 : 2} value={line.text} maxLength={L.maxLineChars} disabled={disabled}
                              aria-describedby={flagged ? `${id}-flag` : undefined}
                              className={`cl-input mt-1 resize-y ${flagged ? "border-amber-400" : ""}`}
                              onChange={(e) => onChange(setLine(document, line.id, e.target.value), line.id)} />
                            {flagged && <CheckFlag id={`${id}-flag`} />}
                          </li>
                        );
                      })}
                    </ul>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {entry.lines.length < L.maxLinesPerEntry && (
                        <button type="button" className="cl-btn cl-btn-secondary text-xs" disabled={disabled}
                          onClick={() => onChange(addLine(document, entry.id).document)}>
                          <Plus className="h-4 w-4" aria-hidden="true" /> Add {section.kind === "skills" ? "skill" : "line"}
                          <span className="sr-only"> to {entryName}</span>
                        </button>
                      )}
                      {section.entries.length > 1 && (
                        <button type="button" className="cl-btn cl-btn-ghost text-xs" disabled={disabled}
                          onClick={() => onChange(removeEntry(document, entry.id))} aria-label={`Remove ${entryName}`}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove item
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      {document.sections.length === 0 && (
        <p className="rounded-control border border-line bg-canvas p-4 text-sm text-ink-muted">All content has been removed. Start over to read your CV again.</p>
      )}
    </div>
  );
}
