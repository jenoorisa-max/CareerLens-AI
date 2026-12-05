import React, { useMemo, useState } from "react";
import { AlertTriangle, Ban, Check, CheckCircle2, Pencil, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { SECTION_LABELS } from "./CvContentEditor";
import {
  canAccept, describeViolation, editWarnings, finalText, lineContext, splitPlaceholders, IMPROVE_MESSAGES,
  type Decision, type Decisions,
} from "./lib/improve";
import { CV_DOCUMENT_LIMITS } from "../../shared/cvDocument";
import { findPlaceholders } from "../../shared/cvFactGuard";
import type { CvDocument, CvImprovementResult, CvLineImprovement } from "../../types/cvDocument";

type Filter = "all" | "review" | "blocked" | "unchanged";

/** Text with "[add …]" placeholders highlighted. */
export function WithPlaceholders({ text }: { text: string }) {
  return (
    <>
      {splitPlaceholders(text).map((part, i) =>
        part.placeholder ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 font-semibold text-amber-900">{part.text}</mark>
        ) : (
          <React.Fragment key={i}>{part.text}</React.Fragment>
        )
      )}
    </>
  );
}

function TextBox({ label, children, tone = "plain" }: { label: string; children: React.ReactNode; tone?: "plain" | "new" }) {
  return (
    <div className={`rounded-control border p-3 ${tone === "new" ? "border-lavender bg-lavender-soft/50" : "border-line bg-surface"}`}>
      <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink">{children}</p>
    </div>
  );
}

const DECISION_LABEL: Record<Decision["choice"], string> = { accepted: "Accepted", original: "Original kept", edited: "Edited by you", removed: "Removed from your CV" };

interface ItemProps {
  item: CvLineImprovement;
  decision: Decision | undefined;
  where: string;
  context: string;
  disabled: boolean;
  onDecide: (decision: Decision) => void;
  onUndo: () => void;
  /** The open edit's text (undefined when not editing), held by the parent so it can be kept. */
  edit: string | undefined;
  onEditChange: (text: string | null) => void;
}

function SuggestionItem({ item, decision, where, context, disabled, onDecide, onUndo, edit, onEditChange }: ItemProps) {
  const editing = edit !== undefined;
  const draft = edit ?? "";
  const setDraft = (text: string) => onEditChange(text);
  const setEditing = (open: boolean) => { if (!open) onEditChange(null); };
  const [editError, setEditError] = useState<string | null>(null);
  const acceptable = canAccept(item);
  const headingId = `cv-sug-${item.id}`;
  const draftWarnings = editing ? editWarnings(item.original, draft, context) : [];
  const draftPlaceholders = editing ? findPlaceholders(draft) : [];

  function startEdit() {
    setDraft(decision ? finalText(item, decision) : item.improved ?? item.original);
    setEditError(null);
    setEditing(true);
  }
  function saveEdit() {
    const text = draft.replace(/\s+/g, " ").trim();
    if (!text) return setEditError(IMPROVE_MESSAGES.emptyEdit);
    if (text.length > CV_DOCUMENT_LIMITS.maxLineChars) return setEditError(IMPROVE_MESSAGES.longEdit);
    onDecide(text === item.original ? { choice: "original" } : { choice: "edited", text });
    setEditing(false);
  }

  const statusBadge =
    item.status === "blocked" ? (
      <span className="inline-flex items-center gap-1 rounded-pill bg-red-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-red-700"><Ban className="h-3 w-3" aria-hidden="true" />Suggestion blocked</span>
    ) : item.status === "unchanged" ? (
      <span className="rounded-pill border border-line bg-canvas px-2 py-0.5 text-[0.6875rem] font-semibold text-ink-muted">No change needed</span>
    ) : (
      <span className="rounded-pill bg-lavender-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-deep">Suggested change</span>
    );

  return (
    <li className={`cl-card p-4 sm:p-5 ${item.status === "blocked" ? "border-red-200" : ""}`} aria-labelledby={headingId} data-status={item.status}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="min-w-0 flex-1 text-sm font-semibold text-ink">{where}</h3>
        {statusBadge}
        {decision && (
          <span className="inline-flex items-center gap-1 rounded-pill bg-emerald-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-emerald-800">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />{DECISION_LABEL[decision.choice]}
          </span>
        )}
      </div>

      <div className={`mt-3 grid gap-3 ${acceptable ? "sm:grid-cols-2" : ""}`}>
        <TextBox label="Your original">{item.original}</TextBox>
        {acceptable && <TextBox label="Suggested" tone="new"><WithPlaceholders text={item.improved as string} /></TextBox>}
      </div>

      {item.status === "blocked" ? (
        <div className="mt-3 rounded-control border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <p className="flex items-start gap-2 font-semibold">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            This suggestion was blocked and can't be accepted, because it added:
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-9">
            {(item.violations ?? []).map((v, i) => <li key={i}>{describeViolation(v)}</li>)}
          </ul>
          <p className="mt-1.5 pl-6">Your original wording is kept. You can still edit it yourself.</p>
        </div>
      ) : (
        item.reason && <p className="mt-2 text-sm text-ink-muted"><span className="font-semibold text-ink">Why: </span>{item.reason}</p>
      )}

      {acceptable && item.placeholders.length > 0 && (
        <p className="mt-2 flex items-start gap-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          The highlighted {item.placeholders.length === 1 ? "part asks" : "parts ask"} for a detail only you know. Fill in the real value with Edit, or remove it. Never guess.
        </p>
      )}

      {decision?.choice === "edited" && !editing && (
        <div className="mt-3"><TextBox label="Your edited version" tone="new"><WithPlaceholders text={decision.text} /></TextBox></div>
      )}

      {editing ? (
        <div className="mt-3">
          <label htmlFor={`${headingId}-edit`} className="cl-label mb-0">Edit this line</label>
          <textarea id={`${headingId}-edit`} rows={3} className="cl-input mt-1 resize-y" value={draft} maxLength={CV_DOCUMENT_LIMITS.maxLineChars}
            aria-describedby={`${headingId}-edit-note`} aria-invalid={Boolean(editError)}
            onChange={(e) => { setDraft(e.target.value); setEditError(null); }} />
          <div id={`${headingId}-edit-note`} className="mt-1 space-y-1 text-xs">
            {editError && <p role="alert" className="font-semibold text-red-700">{editError}</p>}
            {draftWarnings.length > 0 && (
              <p className="text-amber-900">
                Your edit adds details that aren't in your original wording ({draftWarnings.map(describeViolation).join("; ")}). Only keep them if they're true.
              </p>
            )}
            {draftPlaceholders.length > 0 && <p className="text-amber-900">Replace {draftPlaceholders.join(", ")} with your real detail, or remove it.</p>}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="cl-btn cl-btn-primary" onClick={saveEdit} disabled={disabled}><Check className="h-4 w-4" aria-hidden="true" />Save edit</button>
            <button type="button" className="cl-btn cl-btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`Decision for ${where}`}>
          {acceptable && (
            <button type="button" className="cl-btn cl-btn-primary" disabled={disabled || decision?.choice === "accepted"} onClick={() => onDecide({ choice: "accepted" })}>
              <Check className="h-4 w-4" aria-hidden="true" />Accept
            </button>
          )}
          {acceptable && (
            <button type="button" className="cl-btn cl-btn-secondary" disabled={disabled || decision?.choice === "original"} onClick={() => onDecide({ choice: "original" })}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />Keep original
            </button>
          )}
          <button type="button" className="cl-btn cl-btn-secondary" disabled={disabled} onClick={startEdit}>
            <Pencil className="h-4 w-4" aria-hidden="true" />{item.status === "blocked" ? "Edit it yourself" : "Edit"}
          </button>
          {decision?.choice !== "removed" && (
            <button type="button" className="cl-btn cl-btn-ghost" disabled={disabled} onClick={() => onDecide({ choice: "removed" })}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />Remove from CV
            </button>
          )}
          {decision && (
            <button type="button" className="cl-btn cl-btn-ghost" disabled={disabled} onClick={onUndo}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />Undo decision
            </button>
          )}
        </div>
      )}
    </li>
  );
}

interface CvSuggestionsProps {
  /** The content that was sent (suggestions refer to its line ids). */
  document: CvDocument;
  result: CvImprovementResult;
  decisions: Decisions;
  disabled: boolean;
  onDecide: (item: CvLineImprovement, decision: Decision) => void;
  onUndo: (id: string) => void;
  /**
   * Open edits (line id -> text being typed). When given with onEditChange the
   * parent holds them (the CV Improver keeps them through a refresh);
   * otherwise they are kept here.
   */
  edits?: Record<string, string>;
  onEditChange?: (id: string, text: string | null) => void;
}

/** Original vs suggested wording. Each suggestion needs its own decision (no "accept all"). */
export default function CvSuggestions({ document, result, decisions, disabled, onDecide, onUndo, edits: heldEdits, onEditChange }: CvSuggestionsProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [ownEdits, setOwnEdits] = useState<Record<string, string>>({});
  const edits = heldEdits && onEditChange ? heldEdits : ownEdits;
  const changeEdit = heldEdits && onEditChange ? onEditChange : (id: string, text: string | null) => setOwnEdits((prev) => {
    const next = { ...prev };
    if (text === null) delete next[id]; else next[id] = text;
    return next;
  });
  const where = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of document.sections) {
      for (const e of s.entries) {
        const entryName = [e.title, e.organization].filter(Boolean).join(" — ");
        e.lines.forEach((l, i) => map.set(l.id, `${s.heading || SECTION_LABELS[s.kind]}${entryName ? ` · ${entryName}` : ""} · line ${i + 1}`));
      }
    }
    return map;
  }, [document]);

  const toReview = result.items.filter((i) => canAccept(i) && !decisions[i.id]);
  const counts: Record<Filter, number> = {
    all: result.items.length,
    review: toReview.length,
    blocked: result.items.filter((i) => i.status === "blocked").length,
    unchanged: result.items.filter((i) => i.status === "unchanged").length,
  };
  const shown = result.items.filter((i) =>
    filter === "all" ? true : filter === "review" ? canAccept(i) && !decisions[i.id] : i.status === filter
  );
  const FILTERS: Array<[Filter, string]> = [["all", "All"], ["review", "To review"], ["blocked", "Blocked"], ["unchanged", "No change"]];

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Show suggestions">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`cl-btn px-3 py-1.5 text-xs ${filter === key ? "cl-btn-primary" : "cl-btn-secondary"}`}>
            {label} <span className="tabular-nums">({counts[key]})</span>
          </button>
        ))}
      </div>
      {shown.length ? (
        <ol className="mt-4 space-y-4">
          {shown.map((item) => (
            <SuggestionItem key={item.id} item={item} decision={decisions[item.id]} where={where.get(item.id) ?? item.id}
              context={lineContext(document, item.id)} disabled={disabled}
              onDecide={(d) => onDecide(item, d)} onUndo={() => onUndo(item.id)}
              edit={edits[item.id]} onEditChange={(text) => changeEdit(item.id, text)} />
          ))}
        </ol>
      ) : (
        <p className="mt-4 rounded-control border border-line bg-canvas p-4 text-sm text-ink-muted">
          {filter === "review" ? "You've reviewed every suggested change." : "Nothing to show here."}
        </p>
      )}
    </div>
  );
}
