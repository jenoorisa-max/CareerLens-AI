import React, { useState } from "react";
import { AlertCircle, Plus, X } from "lucide-react";
import { mergeTags } from "../lib/tags";
import { PROFILE_LIMITS } from "../shared/profile";

interface TagFieldProps {
  id: string;
  label: string;
  help: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Validation message about this field (from the form), if any. */
  error?: string | null;
  suggestions?: string[];
  disabled?: boolean;
  /** Text typed but not yet added; the form adds it on submit. */
  pending: string;
  onPendingChange: (text: string) => void;
}

/**
 * Skills entered as tags: type and press Enter (or separate with commas).
 * Same limits and messages as Career Finder (src/lib/tags.ts).
 */
export default function TagField({ id, label, help, tags, onChange, error, suggestions = [], disabled, pending, onPendingChange }: TagFieldProps) {
  const [tagError, setTagError] = useState<string | null>(null);
  const add = (raw: string) => {
    const merged = mergeTags(raw, tags, "skill");
    if (!merged.ok) {
      setTagError(merged.error);
      return false;
    }
    setTagError(null);
    onChange(merged.tags);
    return true;
  };
  const message = tagError ?? error ?? null;
  const errorId = `${id}-error`;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="cl-label mb-0">{label}</label>
        <span id={`${id}-count`} className="text-xs tabular-nums text-ink-muted">{tags.length}/{PROFILE_LIMITS.maxTags}</span>
      </div>
      <p id={`${id}-help`} className="mt-0.5 text-xs text-ink-muted">{help}</p>
      <div className="mt-2 flex gap-2">
        <input
          id={id}
          type="text"
          value={pending}
          disabled={disabled}
          onChange={(e) => {
            onPendingChange(e.target.value);
            if (tagError) setTagError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (add(pending)) onPendingChange("");
            }
          }}
          aria-invalid={Boolean(message)}
          aria-describedby={[`${id}-help`, `${id}-count`, message && errorId].filter(Boolean).join(" ")}
          placeholder="Type a skill & press Enter"
          className="cl-input aria-[invalid=true]:border-red-500 min-w-0 flex-1"
        />
        <button type="button" disabled={disabled} onClick={() => { if (add(pending)) onPendingChange(""); }} className="cl-btn cl-btn-secondary shrink-0 px-4">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </div>
      {message && (
        <p id={errorId} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {message}
        </p>
      )}
      {tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={`Added: ${label.toLowerCase()}`}>
          {tags.map((tag, i) => (
            <li key={tag}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(tags.filter((_, j) => j !== i))}
                aria-label={`Remove skill ${tag}`}
                className="cl-press inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-pill bg-lavender-soft px-3 py-1.5 text-xs font-semibold text-primary-deep hover:bg-lavender/25"
              >
                <span className="truncate">{tag}</span>
                <X className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">Suggestions:</span>
          {suggestions
            .filter((q) => !tags.some((s) => s.toLowerCase() === q.toLowerCase()))
            .slice(0, 5)
            .map((q) => (
              <button
                key={q}
                type="button"
                disabled={disabled}
                onClick={() => add(q)}
                className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted hover:border-lavender hover:text-primary-deep"
              >
                + {q}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
