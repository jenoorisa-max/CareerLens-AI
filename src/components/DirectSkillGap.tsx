import React, { useState } from "react";
import { AlertCircle, ArrowRight, Compass, Info, Loader2, Map, Sparkles, Trash2 } from "lucide-react";
import TagField from "./TagField";
import SkillGapResults from "./SkillGapResults";
import { EXPERIENCE_LEVELS, TOOL_LIMITS, validateSkillGapInput, type SkillGapInput } from "../shared/toolInputs";
import { mergeTags } from "../lib/tags";
import { skillGapMatchesDraft, type DirectSkillGap as DirectSkillGapResult, type SkillGapDraft, type ToolError } from "../lib/tools";
import type { CareerRecommendation } from "../types/career";

interface DirectSkillGapProps {
  draft: SkillGapDraft;
  onDraftChange: (draft: SkillGapDraft) => void;
  /** The latest result from this form, if any. */
  saved: DirectSkillGapResult | null;
  isLoading: boolean;
  error: ToolError | null;
  cooldownSeconds: number;
  onSubmit: (input: SkillGapInput) => void;
  /** Skill text typed but not yet added (kept by App, so it survives page switches). */
  pendingSkill: string;
  onPendingSkillChange: (text: string) => void;
  /** Empties this tool's form and result (also removed from session storage). */
  onClear: () => void;
  /** Optional prefill: Career Finder matches (empty when there are none). */
  careers: CareerRecommendation[];
  onUseCareer: (career: CareerRecommendation) => void;
  /** Opens the Learning Roadmap form prefilled from this analysis (no request). */
  onPlanRoadmap: (saved: DirectSkillGapResult) => void;
}

const QUICK_SKILLS = ["Excel", "Python", "Communication", "SQL", "Teamwork", "Research", "Writing"];
const INPUT = "cl-input aria-[invalid=true]:border-red-500";

/** Which field a validation message is about (for focus and aria-invalid). */
function fieldFor(message: string | null): string | null {
  if (!message) return null;
  if (/role you are aiming|target role/i.test(message)) return "sg-target-role";
  if (/skill/i.test(message)) return "sg-skills";
  if (/experience level/i.test(message)) return "sg-level";
  if (/background/i.test(message)) return "sg-background";
  if (/job description/i.test(message)) return "sg-job";
  return null;
}

/**
 * Skill Gap Analyzer on its own: the user's details in, a skill gap analysis
 * out. Optional prefill from a Career Finder match; nothing is required from
 * another tool.
 */
export default function DirectSkillGap({
  draft, onDraftChange, saved, isLoading, error, cooldownSeconds, onSubmit, pendingSkill, onPendingSkillChange: setPendingSkill,
  onClear, careers, onUseCareer, onPlanRoadmap,
}: DirectSkillGapProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  // The result below was made from different details than the form now shows.
  const stale = Boolean(saved) && !skillGapMatchesDraft(saved!.input, draft);
  const hasData = Boolean(saved) || Boolean(pendingSkill.trim()) ||
    Boolean(draft.targetRole || draft.currentSkills.length || draft.experienceLevel || draft.background || draft.jobDescription || draft.source);
  function clear() {
    setFormError(null);
    setPendingSkill("");
    onClear();
    setCleared(true);
    document.getElementById("sg-target-role")?.focus();
  }
  const set = (patch: Partial<SkillGapDraft>) => {
    setFormError(null);
    setCleared(false);
    onDraftChange({ ...draft, ...patch });
  };
  const errorField = fieldFor(formError);
  const busy = isLoading || cooldownSeconds > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Text typed but not yet added as a tag is added first (never dropped).
    let skills = draft.currentSkills;
    if (pendingSkill.trim()) {
      const merged = mergeTags(pendingSkill, skills, "skill");
      if (!merged.ok) return setFormError(merged.error);
      skills = merged.tags;
      setPendingSkill("");
      onDraftChange({ ...draft, currentSkills: skills });
    }
    const checked = validateSkillGapInput({ ...draft, currentSkills: skills });
    if (!checked.ok) {
      setFormError(checked.error);
      const id = fieldFor(checked.error);
      if (id) document.getElementById(id)?.focus();
      return;
    }
    setFormError(null);
    onSubmit(checked.value);
  }

  const fieldError = (id: string) => errorField === id && formError ? (
    <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formError}
    </p>
  ) : null;

  return (
    <>
      <section className="cl-card p-6 sm:p-8" aria-labelledby="sg-form-title">
        <h2 id="sg-form-title" className="font-display text-lg font-bold text-ink">Your details</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Target role, current skills and experience level are required; the rest is optional.
        </p>

        {careers.length > 0 && (
          <div className="mt-5 rounded-control border border-line bg-canvas p-4" data-testid="sg-prefill">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
              Optional: start from a Career Finder match
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">Fills in the role and your profile&apos;s skills and background. You can edit everything before analyzing.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {careers.map((c, i) => (
                <button key={`${i}-${c.title}`} type="button" disabled={isLoading} onClick={() => { setFormError(null); onUseCareer(c); }}
                  className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-lavender hover:text-primary-deep">
                  Use “{c.title}”
                </button>
              ))}
            </div>
          </div>
        )}
        {draft.source && (
          <p className="mt-4 flex items-start gap-2 rounded-control border border-lavender bg-lavender-soft/50 px-3.5 py-3 text-sm text-ink" data-testid="sg-prefill-note">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Prefilled from {draft.source}. Review and edit the details before analyzing.</span>
          </p>
        )}

        <form onSubmit={submit} noValidate className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="sg-target-role" className="cl-label">Target career or job role</label>
              <input id="sg-target-role" type="text" value={draft.targetRole} maxLength={TOOL_LIMITS.targetRole} disabled={isLoading}
                onChange={(e) => set({ targetRole: e.target.value })} placeholder="e.g., Data Analyst, UX Designer"
                aria-invalid={errorField === "sg-target-role"} aria-describedby={errorField === "sg-target-role" ? "sg-target-role-error" : undefined}
                className={INPUT} />
              {fieldError("sg-target-role")}
            </div>
            <div>
              <label htmlFor="sg-level" className="cl-label">Current experience level</label>
              <select id="sg-level" value={draft.experienceLevel} disabled={isLoading} onChange={(e) => set({ experienceLevel: e.target.value })}
                aria-invalid={errorField === "sg-level"} aria-describedby={errorField === "sg-level" ? "sg-level-error" : undefined} className={INPUT}>
                <option value="">Select your level</option>
                {EXPERIENCE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              {fieldError("sg-level")}
            </div>
          </div>

          <TagField id="sg-skills" label="Current skills" help="Anything you can already do. Type a skill and press Enter, or separate several with commas."
            tags={draft.currentSkills} onChange={(currentSkills) => set({ currentSkills })} error={errorField === "sg-skills" ? formError : null}
            suggestions={QUICK_SKILLS} disabled={isLoading} pending={pendingSkill} onPendingChange={setPendingSkill} />

          <div>
            <label htmlFor="sg-background" className="cl-label">Education or background <span className="font-normal text-ink-muted">(optional)</span></label>
            <input id="sg-background" type="text" value={draft.background} maxLength={TOOL_LIMITS.background} disabled={isLoading}
              onChange={(e) => set({ background: e.target.value })} placeholder="e.g., BS Economics, self-taught in design"
              aria-invalid={errorField === "sg-background"} aria-describedby={errorField === "sg-background" ? "sg-background-error" : undefined} className={INPUT} />
            {fieldError("sg-background")}
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="sg-job" className="cl-label mb-0">Job description or extra context <span className="font-normal text-ink-muted">(optional)</span></label>
              <span id="sg-job-count" className="text-xs tabular-nums text-ink-muted">
                {draft.jobDescription.length.toLocaleString()}/{TOOL_LIMITS.jobDescription.toLocaleString()}
              </span>
            </div>
            <textarea id="sg-job" rows={4} value={draft.jobDescription} maxLength={TOOL_LIMITS.jobDescription} disabled={isLoading}
              onChange={(e) => set({ jobDescription: e.target.value })} placeholder="Paste a job advert, or describe the kind of role you want."
              aria-invalid={errorField === "sg-job"} aria-describedby={errorField === "sg-job" ? "sg-job-count sg-job-error" : "sg-job-count"} className={`${INPUT} mt-2 resize-y`} />
            {fieldError("sg-job")}
          </div>

          {formError && !errorField && (
            <p role="alert" className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{formError}
            </p>
          )}

          <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-xs text-ink-muted">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              Your details are analyzed by Google Gemini. They are not saved to an account; they stay in this browser tab until you clear them or close the tab.
            </p>
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={clear} disabled={isLoading || !hasData} className="cl-btn cl-btn-ghost"
              aria-describedby="sg-clear-help" data-testid="sg-clear">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear form and results
            </button>
            <span id="sg-clear-help" className="sr-only">Removes the details you entered, including any pasted job description, and the analysis from this browser tab.</span>
            <button type="submit" disabled={busy} className="cl-btn cl-btn-primary shrink-0 px-6 py-3">
              {isLoading ? (
                <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Analyzing...</>
              ) : cooldownSeconds > 0 && error?.daily ? (
                <span>Daily AI limit reached</span>
              ) : cooldownSeconds > 0 ? (
                <span>Try again in {cooldownSeconds}s</span>
              ) : (
                <><span>{saved ? "Analyze again" : "Analyze skill gap"}</span><ArrowRight className="h-4 w-4" aria-hidden="true" /></>
              )}
            </button>
            </div>
          </div>
        </form>
      </section>

      {isLoading && (
        <section className="space-y-4" aria-busy="true">
          <div role="status" className="cl-card p-5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Analyzing your skill gap for {draft.targetRole.trim() || "your target role"}...</p>
                <p className="text-xs text-ink-muted">Mapping your existing strengths, missing competencies, and top priorities.</p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
        </section>
      )}

      {!isLoading && error && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5" data-testid="sg-direct-error">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">This analysis didn&apos;t complete</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{error.message}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {error.daily
                ? "Your details are kept, so you can analyze them as soon as the daily limit resets."
                : `Your details are kept. You can try again${cooldownSeconds > 0 ? ` in ${cooldownSeconds}s` : ""}.`}
            </p>
          </div>
        </section>
      )}

      {!isLoading && !saved && !error && (
        <section className="cl-card p-6 text-center" data-testid="sg-direct-empty">
          <p className="text-sm text-ink-muted">Your analysis will appear here after you enter your details and select Analyze skill gap.</p>
        </section>
      )}

      {!isLoading && saved && stale && (
        <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink" data-testid="sg-stale-note">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>
            Previous analysis for <strong>{saved.input.targetRole}</strong>, made before you changed the details above.
            Select Analyze again to update it for the new details.
          </span>
        </p>
      )}

      {!isLoading && saved && (
        <SkillGapResults
          analysis={saved.result}
          haveSource="Based on the skills and background you entered"
          comparison={[{ title: "Skills you listed", skills: saved.input.currentSkills, tone: "yours" }]}
          next={
            <section className="cl-card cl-card-tint flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="sg-direct-next-title">
              <div>
                <h2 id="sg-direct-next-title" className="font-display text-base font-bold text-ink">Optional next step: a learning roadmap</h2>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Opens the Learning Roadmap with this analysis filled in. You can review everything before generating.
                </p>
              </div>
              <button type="button" onClick={() => onPlanRoadmap(saved)} className="cl-btn cl-btn-primary shrink-0">
                <Map className="h-4 w-4" aria-hidden="true" />
                <span>Plan a roadmap from this</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </section>
          }
        />
      )}
      <p className="sr-only" aria-live="polite">
        {cleared ? "Skill gap details and results cleared." : !isLoading && saved ? `Skill gap analysis for ${saved.result.careerTitle} is ready.` : ""}
      </p>
    </>
  );
}
