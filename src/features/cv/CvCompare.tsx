import React, { useMemo } from "react";
import { WithPlaceholders } from "./CvSuggestions";
import { compareDocuments, describeComparison, type CompareLine } from "./lib/compare";
import type { CvDocument } from "../../types/cvDocument";

const CHANGE_LABEL: Record<CompareLine["change"], string> = { changed: "Changed", removed: "Removed", unchanged: "Unchanged" };

function Row({ line }: { line: CompareLine }) {
  const changed = line.change !== "unchanged";
  return (
    <li className="grid gap-2 sm:grid-cols-2 sm:gap-3" data-change={line.change}>
      <div className={`min-w-0 rounded-control border p-3 ${changed ? "border-line bg-surface" : "border-transparent"}`}>
        {/* Visible column label on small screens; read by screen readers everywhere. */}
        <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink-muted sm:sr-only">Before</p>
        <p className="break-words text-sm leading-relaxed text-ink" dir="auto">{line.before}</p>
      </div>
      <div className={`min-w-0 rounded-control border p-3 ${
        line.change === "changed" ? "border-lavender bg-lavender-soft/50" : line.change === "removed" ? "border-line bg-canvas" : "border-transparent"
      }`}>
        <p className="flex flex-wrap items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-wide text-ink-muted">
          <span className="sm:sr-only">After</span>
          {changed ? (
            <span className={`rounded-pill px-2 py-0.5 normal-case tracking-normal ${line.change === "changed" ? "bg-primary text-white" : "bg-ink-muted/15 text-ink"}`}>
              {CHANGE_LABEL[line.change]}
            </span>
          ) : (
            <span className="sr-only">{CHANGE_LABEL.unchanged}</span>
          )}
        </p>
        {line.after === null ? (
          <p className="text-sm italic text-ink-muted">Removed from your CV</p>
        ) : (
          <p className="break-words text-sm leading-relaxed text-ink" dir="auto"><WithPlaceholders text={line.after} /></p>
        )}
      </div>
    </li>
  );
}

/**
 * Read-only, full-document before/after view. "Before" is the content the
 * student confirmed in step 2 (with their own corrections), not the raw
 * uploaded file; "After" is the same content with their decisions applied.
 */
export default function CvCompare({ before, after }: { before: CvDocument; after: CvDocument }) {
  const { sections, counts } = useMemo(() => compareDocuments(before, after), [before, after]);
  return (
    <div className="mt-4" data-testid="cv-compare">
      <p className="text-sm text-ink-muted">
        <strong className="text-ink">Before</strong> is your content as you confirmed it in step 2 ("Check the content"), including your
        own corrections. It is not the original uploaded file. <strong className="text-ink">After</strong> is the same content with your
        decisions applied.
      </p>
      <p className="mt-2 text-sm font-semibold text-ink" data-testid="cv-compare-counts">{describeComparison(counts)}</p>
      <div className="mt-4 hidden gap-3 border-b border-line pb-2 text-[0.6875rem] font-bold uppercase tracking-wide text-ink-muted sm:grid sm:grid-cols-2" aria-hidden="true">
        <span>Before · checked content (step 2)</span>
        <span>After · your updated CV</span>
      </div>
      <div className="mt-3 space-y-5">
        {sections.map((s) => (
          <div key={s.id}>
            <h3 className="border-b border-line pb-1 text-sm font-bold uppercase tracking-wide text-ink" dir="auto">{s.title}</h3>
            {s.entries.map((e) => (
              <div key={e.id} className="mt-2.5">
                {(e.heading || e.meta) && (
                  <p className="text-sm text-ink" dir="auto">
                    <span className="font-semibold">{e.heading}</span>
                    {e.meta && <span className="text-ink-muted">{e.heading ? " · " : ""}{e.meta}</span>}
                  </p>
                )}
                {e.lines.length > 0 && (
                  <ul className="mt-1.5 space-y-2">
                    {e.lines.map((l) => <Row key={l.id} line={l} />)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
