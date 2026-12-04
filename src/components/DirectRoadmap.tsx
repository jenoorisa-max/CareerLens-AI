import React, { useState } from "react";
import { AlertCircle, ArrowRight, BarChart3, Compass, Info, Loader2, Printer, Sparkles, Trash2, X } from "lucide-react";
import TagField from "./TagField";
import RoadmapResults from "./RoadmapResults";
import { EXPERIENCE_LEVELS, LEARNING_STYLES, TIMELINES, TOOL_LIMITS, WEEKLY_TIME, validateRoadmapInput, type RoadmapInput } from "../shared/toolInputs";
import { mergeTags } from "../lib/tags";
import { roadmapMatchesDraft, type DirectRoadmap as DirectRoadmapResult, type RoadmapDraft, type ToolError } from "../lib/tools";
import type { CareerRecommendation, SkillGapAnalysis } from "../types/career";

interface DirectRoadmapProps {
  draft: RoadmapDraft;
  onDraftChange: (draft: RoadmapDraft) => void;
  saved: DirectRoadmapResult | null;
  isLoading: boolean;
  error: ToolError | null;
  cooldownSeconds: number;
  onSubmit: (input: RoadmapInput, skillGap: SkillGapAnalysis | null) => void;
  /** Skill text typed but not yet added (kept by App, so it survives page switches). */
  pendingSkill: string;
  onPendingSkillChange: (text: string) => void;
  /** Empties this tool's form and result (also removed from session storage). */
  onClear: () => void;
  onToggleStage: (stageNumber: number) => void;
  /** Optional prefills: Career Finder matches and available skill gap analyses. */
  careers: CareerRecommendation[];
  onUseCareer: (career: CareerRecommendation) => void;
  skillGaps: Array<{ key: string; label: string }>;
  onUseSkillGap: (key: string) => void;
}

const QUICK_SKILLS = ["Excel", "Python", "Communication", "SQL", "Research"];
const INPUT = "cl-input aria-[invalid=true]:border-red-500";

function fieldFor(message: string | null): string | null {
  if (!message) return null;
  if (/goal/i.test(message)) return "rm-goal";
  if (/current level/i.test(message)) return "rm-level";
  if (/skill/i.test(message)) return "rm-skills";
  if (/context/i.test(message)) return "rm-context";
  return null;
}

/**
 * Learning Roadmap on its own: a goal and the learner's details in, a staged
 * plan out. Optional prefill from a Career Finder match or a skill gap
 * analysis; nothing is required from another tool.
 */
export default function DirectRoadmap({
  draft, onDraftChange, saved, isLoading, error, cooldownSeconds, onSubmit, pendingSkill, onPendingSkillChange: setPendingSkill,
  onClear, onToggleStage, careers, onUseCareer, skillGaps, onUseSkillGap,
}: DirectRoadmapProps) {
  const [formError, setFormError] = useState<string | null>(null);
  // Announced (and shown) when typing a new goal removed an attached analysis.
  const [detachedGap, setDetachedGap] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const set = (patch: Partial<RoadmapDraft>) => {
    setFormError(null);
    setCleared(false);
    onDraftChange({ ...draft, ...patch });
  };
  /**
   * A typed goal change removes an attached skill gap analysis: it was made for
   * the previous goal, so it must not be sent with a different one.
   */
  const setGoal = (goal: string) => {
    if (draft.skillGap && goal !== draft.goal) {
      setDetachedGap(draft.skillGap.careerTitle);
      set({ goal, skillGap: null });
    } else {
      set({ goal });
    }
  };
  // The result below was made from different details than the form now shows.
  const stale = Boolean(saved) && !roadmapMatchesDraft(saved!, draft);
  const hasData = Boolean(saved) || Boolean(pendingSkill.trim()) ||
    Boolean(draft.goal || draft.currentLevel || draft.skills.length || draft.context || draft.skillGap || draft.source) ||
    draft.learningStyle !== LEARNING_STYLES[0] || draft.weeklyTime !== WEEKLY_TIME[0] || draft.timeline !== TIMELINES[0];
  function clear() {
    setFormError(null);
    setDetachedGap(null);
    setPendingSkill("");
    onClear();
    setCleared(true);
    document.getElementById("rm-goal")?.focus();
  }
  const errorField = fieldFor(formError);
  const busy = isLoading || cooldownSeconds > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    let skills = draft.skills;
    if (pendingSkill.trim()) {
      const merged = mergeTags(pendingSkill, skills, "skill");
      if (!merged.ok) return setFormError(merged.error);
      skills = merged.tags;
      setPendingSkill("");
      onDraftChange({ ...draft, skills });
    }
    const checked = validateRoadmapInput({ ...draft, skills });
    if (!checked.ok) {
      setFormError(checked.error);
      const id = fieldFor(checked.error);
      if (id) document.getElementById(id)?.focus();
      return;
    }
    setFormError(null);
    onSubmit(checked.value, draft.skillGap);
  }

  const fieldError = (id: string) => errorField === id && formError ? (
    <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{formError}
    </p>
  ) : null;
  const select = (id: string, label: string, value: string, options: readonly string[], onChange: (v: string) => void) => (
    <div>
      <label htmlFor={id} className="cl-label">{label}</label>
      <select id={id} value={value} disabled={isLoading} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );

  return (
    <>
      <section className="cl-card p-6 sm:p-8 no-print" aria-labelledby="rm-form-title">
        <h2 id="rm-form-title" tabIndex={-1} className="font-display text-lg font-bold text-ink focus:outline-none">Your goal and details</h2>
        <p className="mt-1 text-sm text-ink-muted">Goal and current level are required; the rest is optional.</p>

        {(careers.length > 0 || skillGaps.length > 0) && (
          <div className="mt-5 space-y-4 rounded-control border border-line bg-canvas p-4" data-testid="rm-prefill">
            <p className="text-sm font-semibold text-ink">Optional: reuse results from your other tools</p>
            {careers.length > 0 && (
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                  <Compass className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Career Finder matches
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {careers.map((c, i) => (
                    <button key={`${i}-${c.title}`} type="button" disabled={isLoading} onClick={() => { setFormError(null); setDetachedGap(null); setCleared(false); onUseCareer(c); }}
                      className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-lavender hover:text-primary-deep">
                      Use “{c.title}”
                    </button>
                  ))}
                </div>
              </div>
            )}
            {skillGaps.length > 0 && (
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Skill gap analyses
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {skillGaps.map((g) => (
                    <button key={g.key} type="button" disabled={isLoading} onClick={() => { setFormError(null); setDetachedGap(null); setCleared(false); onUseSkillGap(g.key); }}
                      className="cl-press min-h-9 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-lavender hover:text-primary-deep">
                      Use analysis for “{g.label}”
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {draft.source && (
          <p className="mt-4 flex items-start gap-2 rounded-control border border-lavender bg-lavender-soft/50 px-3.5 py-3 text-sm text-ink" data-testid="rm-prefill-note">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Prefilled from {draft.source}. Review and edit the details before generating.</span>
          </p>
        )}
        {draft.skillGap && (
          <div className="mt-3 flex flex-col gap-2 rounded-control border border-line bg-surface px-3.5 py-3 text-sm text-ink sm:flex-row sm:items-center sm:justify-between" data-testid="rm-attached-gap">
            <span className="flex items-start gap-2">
              <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Using your skill gap analysis for <strong>{draft.skillGap.careerTitle}</strong> ({draft.skillGap.missingSkills.length} skills to build) to focus the plan.
              </span>
            </span>
            <button type="button" disabled={isLoading} onClick={() => { setDetachedGap(null); set({ skillGap: null }); }} className="cl-btn cl-btn-ghost shrink-0 self-start px-3 py-1.5 text-xs sm:self-center">
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Don&apos;t use it
            </button>
          </div>
        )}
        {!draft.skillGap && detachedGap && (
          <p className="mt-3 flex items-start gap-2 text-sm text-ink-muted" data-testid="rm-gap-detached">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>The skill gap analysis for <strong className="text-ink">{detachedGap}</strong> was removed because you changed the goal.</span>
          </p>
        )}

        <form onSubmit={submit} noValidate className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="rm-goal" className="cl-label">Target career or learning goal</label>
              <input id="rm-goal" type="text" value={draft.goal} maxLength={TOOL_LIMITS.goal} disabled={isLoading}
                onChange={(e) => setGoal(e.target.value)} placeholder="e.g., Junior Web Developer, learn data analysis"
                aria-invalid={errorField === "rm-goal"} aria-describedby={errorField === "rm-goal" ? "rm-goal-error" : undefined} className={INPUT} />
              {fieldError("rm-goal")}
            </div>
            <div>
              <label htmlFor="rm-level" className="cl-label">Current knowledge or skill level</label>
              <select id="rm-level" value={draft.currentLevel} disabled={isLoading} onChange={(e) => set({ currentLevel: e.target.value })}
                aria-invalid={errorField === "rm-level"} aria-describedby={errorField === "rm-level" ? "rm-level-error" : undefined} className={INPUT}>
                <option value="">Select your level</option>
                {EXPERIENCE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              {fieldError("rm-level")}
            </div>
          </div>

          <TagField id="rm-skills" label="Existing skills (optional)" help="Skills you already have, so the plan can skip them. Type a skill and press Enter."
            tags={draft.skills} onChange={(skills) => set({ skills })} error={errorField === "rm-skills" ? formError : null}
            suggestions={QUICK_SKILLS} disabled={isLoading} pending={pendingSkill} onPendingChange={setPendingSkill} />

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {select("rm-style", "Preferred way to learn", draft.learningStyle, LEARNING_STYLES, (learningStyle) => set({ learningStyle }))}
            {select("rm-time", "Time available", draft.weeklyTime, WEEKLY_TIME, (weeklyTime) => set({ weeklyTime }))}
            {select("rm-timeline", "Target timeline", draft.timeline, TIMELINES, (timeline) => set({ timeline }))}
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="rm-context" className="cl-label mb-0">Additional context <span className="font-normal text-ink-muted">(optional)</span></label>
              <span id="rm-context-count" className="text-xs tabular-nums text-ink-muted">
                {draft.context.length.toLocaleString()}/{TOOL_LIMITS.context.toLocaleString()}
              </span>
            </div>
            <textarea id="rm-context" rows={3} value={draft.context} maxLength={TOOL_LIMITS.context} disabled={isLoading}
              onChange={(e) => set({ context: e.target.value })} placeholder="e.g., studying full-time, prefer free resources, want a portfolio for internships"
              aria-invalid={errorField === "rm-context"} aria-describedby={errorField === "rm-context" ? "rm-context-count rm-context-error" : "rm-context-count"} className={`${INPUT} mt-2 resize-y`} />
            {fieldError("rm-context")}
          </div>

          {formError && !errorField && (
            <p role="alert" className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{formError}
            </p>
          )}

          <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-xs text-ink-muted">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              Your details are processed by Google Gemini. They are not saved to an account; they stay in this browser tab until you clear them or close the tab.
            </p>
            <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={clear} disabled={isLoading || !hasData} className="cl-btn cl-btn-ghost"
              aria-describedby="rm-clear-help" data-testid="rm-clear">
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Clear form and roadmap
            </button>
            <span id="rm-clear-help" className="sr-only">Removes the details you entered, any attached skill gap analysis, the roadmap and its progress from this browser tab.</span>
            <button type="submit" disabled={busy} className="cl-btn cl-btn-primary shrink-0 px-6 py-3">
              {isLoading ? (
                <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Building roadmap...</>
              ) : cooldownSeconds > 0 && error?.daily ? (
                <span>Daily AI limit reached</span>
              ) : cooldownSeconds > 0 ? (
                <span>Try again in {cooldownSeconds}s</span>
              ) : (
                <><span>{saved ? "Generate again" : "Generate roadmap"}</span><ArrowRight className="h-4 w-4" aria-hidden="true" /></>
              )}
            </button>
            </div>
          </div>
        </form>
      </section>

      {isLoading && (
        <section className="space-y-4 no-print" aria-busy="true">
          <div role="status" className="cl-card p-5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Building your personalized roadmap for {draft.goal.trim() || "your goal"}...</p>
                <p className="text-xs text-ink-muted">Organizing learning stages, tools, resources, projects and milestones.</p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
        </section>
      )}

      {!isLoading && error && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5 no-print" data-testid="rm-direct-error">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">This roadmap didn&apos;t complete</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{error.message}</p>
            <p className="mt-0.5 text-sm text-ink-muted">
              {error.daily
                ? "Your details are kept, so you can generate the roadmap as soon as the daily limit resets."
                : `Your details are kept. You can try again${cooldownSeconds > 0 ? ` in ${cooldownSeconds}s` : ""}.`}
            </p>
          </div>
        </section>
      )}

      {!isLoading && !saved && !error && (
        <section className="cl-card p-6 text-center no-print" data-testid="rm-direct-empty">
          <p className="text-sm text-ink-muted">Your roadmap will appear here after you enter your goal and select Generate roadmap.</p>
        </section>
      )}

      {!isLoading && saved && (
        <>
          {stale && (
            <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink no-print" data-testid="rm-stale-note">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Previous roadmap for <strong>{saved.input.goal}</strong>, made before you changed the details above.
                Select Generate again to build one for the new details.
              </span>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <p className="text-sm text-ink-muted" data-testid="rm-result-source">
              Roadmap for <strong className="text-ink">{saved.input.goal}</strong> ({saved.input.currentLevel.toLowerCase()}),{" "}
              {saved.basedOnSkillGap
                ? <>built using your skill gap analysis for <strong className="text-ink">{saved.basedOnSkillGap}</strong>.</>
                : "built without a skill gap analysis."}
            </p>
            <button type="button" onClick={() => window.print()} className="cl-btn cl-btn-ghost">
              <Printer className="h-4 w-4" aria-hidden="true" /> Print Plan
            </button>
          </div>
          <RoadmapResults roadmap={saved.result} completedStages={saved.completed} onToggleStage={onToggleStage} launchTitle="Advice for reaching your goal" />
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {cleared ? "Roadmap details and results cleared." : detachedGap && !draft.skillGap ? `Skill gap analysis for ${detachedGap} removed because the goal changed.` : !isLoading && saved ? `Learning roadmap for ${saved.result.careerTitle} is ready.` : ""}
      </p>
    </>
  );
}
