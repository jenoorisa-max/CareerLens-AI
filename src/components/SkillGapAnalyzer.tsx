import React from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  RefreshCw,
  Map,
} from "lucide-react";
import type {
  CareerRecommendation,
  SkillGapAnalysis,
  StudentProfile,
} from "../types/career";
import type { ToolMode } from "../lib/tools";
import SkillGapResults from "./SkillGapResults";
import ModeSwitch from "./ModeSwitch";

interface SkillGapAnalyzerProps {
  profile: StudentProfile | null;
  careers: CareerRecommendation[];
  selectedCareer: CareerRecommendation | null;
  analysis: SkillGapAnalysis | null;
  isLoading: boolean;
  /** The last request for the selected career failed (shows a retry hint). */
  hasFailed?: boolean;
  /** Seconds left in the global AI cooldown (0 = none). */
  cooldownSeconds?: number;
  onSelectCareer: (career: CareerRecommendation, forceRefresh?: boolean) => void;
  onGoToRoadmap: () => void;
  onGoToFinder: () => void;
  /**
   * Explicit "Analyze" for a selected career that has no result yet (e.g. a
   * page restored after a refresh): restoring never sends a request itself.
   */
  onGenerate?: () => void;
  /**
   * The independent form (works without Career Finder). Shown when there is no
   * Career Finder assessment, or when the user chooses "Your own details".
   */
  directPanel?: React.ReactNode;
  mode?: ToolMode;
  onModeChange?: (mode: ToolMode) => void;
}

const INTRO_DIRECT =
  "Enter a target role and your current skills to see what you already have, what is missing and what to learn first. Works on its own: no other tool is needed.";

export default function SkillGapAnalyzer({
  profile,
  careers,
  selectedCareer,
  analysis,
  isLoading,
  hasFailed = false,
  cooldownSeconds = 0,
  onSelectCareer,
  onGoToRoadmap,
  onGoToFinder,
  onGenerate,
  directPanel,
  mode = "matches",
  onModeChange,
}: SkillGapAnalyzerProps) {
  const hasAssessment = Boolean(profile) && careers.length > 0;
  // The switch is offered only when both views are available.
  const modeSwitch = hasAssessment && directPanel && onModeChange ? (
    <ModeSwitch id="skill-gap-mode" mode={mode} onChange={onModeChange} />
  ) : null;

  // Independent form: no Career Finder results needed.
  if (!hasAssessment || (directPanel && mode === "direct")) {
    return (
      <div className="space-y-6 animate-enter">
        <section className="cl-card cl-card-hero p-6 sm:p-8">
          <div className="max-w-2xl">
            <p className="cl-eyebrow">Skill Gap Analyzer</p>
            <h1 className="mt-2 text-heading font-bold text-ink">Skills Readiness &amp; Gap Breakdown</h1>
            <p className="mt-2 text-ink-muted">{INTRO_DIRECT}</p>
          </div>
          {modeSwitch}
        </section>
        {directPanel}
      </div>
    );
  }

  const careerSkills = selectedCareer?.coreSkills ?? [];

  return (
    <div className="space-y-6 animate-enter">
      {/* Header & career switcher */}
      <section className="cl-card cl-card-hero p-6 sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="max-w-2xl">
            <p className="cl-eyebrow">Skill Gap Analyzer</p>
            <h1 className="mt-2 text-heading font-bold text-ink">Skills Readiness &amp; Gap Breakdown</h1>
            <p className="mt-2 text-ink-muted">
              Select a recommended career path to compare your current skills
              against industry expectations.
            </p>
            {modeSwitch}
          </div>

          {selectedCareer && (
            <button
              type="button"
              disabled={isLoading || cooldownSeconds > 0}
              onClick={() => onSelectCareer(selectedCareer, true)}
              className="cl-btn cl-btn-secondary shrink-0 self-start"
              aria-label={cooldownSeconds > 0 ? undefined : `Re-analyze skill gap for ${selectedCareer.title}`}
            >
              <RefreshCw
                className={`h-4 w-4 text-primary ${isLoading ? "motion-safe:animate-spin" : ""}`}
                aria-hidden="true"
              />
              {cooldownSeconds > 0 ? `Try again in ${cooldownSeconds}s` : "Re-analyze"}
            </button>
          )}
        </div>

        <div className="mt-6">
          <p id="skill-gap-career-label" className="text-xs font-semibold text-ink-muted">
            Career path
          </p>
          <div
            role="group"
            aria-labelledby="skill-gap-career-label"
            className="mt-2 flex flex-wrap gap-1.5 rounded-control border border-line bg-canvas p-1.5 sm:inline-flex"
          >
            {careers.map((career, index) => {
              const isSelected = selectedCareer?.title === career.title;
              return (
                <button
                  key={`${index}-${career.id || career.title}`}
                  type="button"
                  disabled={isLoading}
                  aria-pressed={isSelected}
                  onClick={() => onSelectCareer(career)}
                  className={`cl-press min-h-11 rounded-[0.625rem] px-4 py-2 text-left text-sm font-semibold focus-visible:outline-none focus-visible:shadow-focus disabled:cursor-not-allowed ${
                    isSelected
                      ? "bg-primary text-white shadow-card"
                      : "text-ink-muted hover:bg-surface hover:text-primary-deep disabled:opacity-60"
                  }`}
                >
                  {career.title}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Loading */}
      {isLoading && (
        <section className="space-y-4" aria-busy="true">
          <div role="status" className="cl-card p-5">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Analyzing your skill gap for {selectedCareer?.title}...
                </p>
                <p className="text-xs text-ink-muted">
                  Mapping your existing strengths, missing competencies, and top
                  priorities.
                </p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2" aria-hidden="true">
            {[1, 2].map((item) => (
              <div key={item} className="cl-card h-56 space-y-4 p-6 motion-safe:animate-pulse">
                <div className="h-4 w-32 rounded-pill bg-lavender-soft" />
                <div className="h-5 w-2/3 rounded-pill bg-lavender-soft" />
                <div className="h-14 w-full rounded-control bg-canvas" />
                <div className="h-14 w-full rounded-control bg-canvas" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Failed: stays until the user deliberately retries */}
      {!isLoading && !analysis && hasFailed && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">This analysis didn&apos;t complete</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">
              {cooldownSeconds > 0
                ? `The AI service is busy. You can try again in ${cooldownSeconds}s.`
                : `Use Re-analyze above to try again for ${selectedCareer?.title ?? "this career"}.`}
            </p>
          </div>
        </section>
      )}

      {/* Nothing requested yet (no career selected) */}
      {!isLoading && !analysis && !hasFailed && !selectedCareer && (
        <section className="cl-card p-6 text-center">
          <p className="text-sm text-ink-muted">Choose a career path above to analyze your skill gap.</p>
        </section>
      )}

      {/* Not generated yet (e.g. restored after a refresh): only the button sends a request */}
      {!isLoading && !analysis && !hasFailed && selectedCareer && onGenerate && (
        <section className="cl-card p-6 text-center" aria-labelledby="sg-not-generated-title" data-testid="sg-not-generated">
          <h2 id="sg-not-generated-title" className="font-display text-base font-bold text-ink">
            Skill gap analysis not generated yet
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Your skill gap analysis for {selectedCareer.title} hasn&apos;t been generated yet.
          </p>
          <button
            type="button"
            onClick={onGenerate}
            disabled={cooldownSeconds > 0}
            aria-describedby={cooldownSeconds > 0 ? "sg-not-generated-wait" : undefined}
            aria-label={`Analyze skill gap for ${selectedCareer.title}`}
            className="cl-btn cl-btn-primary mt-4"
          >
            Analyze
          </button>
          {cooldownSeconds > 0 && (
            <p id="sg-not-generated-wait" className="mt-2 text-xs text-ink-muted">
              The AI service is busy. You can analyze in {cooldownSeconds}s.
            </p>
          )}
        </section>
      )}

      {/* Analysis */}
      {!isLoading && analysis && profile && (
        <SkillGapResults
          analysis={analysis}
          comparison={[
            { title: `Core skills for ${selectedCareer?.title ?? analysis.careerTitle}`, skills: careerSkills, tone: "neutral" },
            { title: "Skills on your profile", skills: profile.skills, tone: "yours" },
          ]}
          next={
          <section
            className="cl-card cl-card-tint flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"
            aria-labelledby="skill-gap-next-title"
          >
            <div>
              <h2 id="skill-gap-next-title" className="font-display text-base font-bold text-ink">
                Next: your learning roadmap
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Turn these priorities into a structured, stage-by-stage learning
                plan.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row-reverse sm:items-center">
              <button type="button" onClick={onGoToRoadmap} className="cl-btn cl-btn-primary">
                <Map className="h-4 w-4" aria-hidden="true" />
                <span>Generate Learning Roadmap</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={onGoToFinder} className="cl-btn cl-btn-ghost">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to Career Finder</span>
              </button>
            </div>
          </section>
          }
        />
      )}
      {/* Announces a finished analysis to screen readers (empty while loading). */}
      <p className="sr-only" aria-live="polite">
        {!isLoading && analysis ? `Skill gap analysis for ${analysis.careerTitle} is ready.` : ""}
      </p>
    </div>
  );
}
