import React from "react";
import {
  Loader2,
  RefreshCw,
  Printer,
  AlertCircle,
} from "lucide-react";
import type {
  CareerRecommendation,
  LearningRoadmapData,
  StudentProfile,
} from "../types/career";
import type { ToolMode } from "../lib/tools";
import RoadmapResults from "./RoadmapResults";
import ModeSwitch from "./ModeSwitch";

interface LearningRoadmapProps {
  profile: StudentProfile | null;
  careers: CareerRecommendation[];
  selectedCareer: CareerRecommendation | null;
  roadmap: LearningRoadmapData | null;
  isLoading: boolean;
  /** The last request for the selected career failed (shows a retry hint). */
  hasFailed?: boolean;
  /** Seconds left in the global AI cooldown (0 = none). */
  cooldownSeconds?: number;
  /** Completed stage numbers for the selected career (owned by App). */
  completedStages?: Record<number, boolean>;
  onToggleStage?: (stageNumber: number) => void;
  onSelectCareerForRoadmap: (
    career: CareerRecommendation,
    forceRefresh?: boolean
  ) => void;
  /**
   * Explicit "Generate Roadmap" for a selected career that has no roadmap yet
   * (e.g. a page restored after a refresh): restoring never sends a request itself.
   */
  onGenerate?: () => void;
  /**
   * The independent form (works without Career Finder or Skill Gap Analyzer).
   * Shown when there is no Career Finder assessment, or when the user chooses
   * "Your own details".
   */
  directPanel?: React.ReactNode;
  mode?: ToolMode;
  onModeChange?: (mode: ToolMode) => void;
}

const INTRO_DIRECT =
  "Enter a goal and your current level to get a staged plan with topics, tools, resources, projects and milestones. Works on its own: no other tool is needed.";

export default function LearningRoadmap({
  profile,
  careers,
  selectedCareer,
  roadmap,
  isLoading,
  hasFailed = false,
  cooldownSeconds = 0,
  completedStages = {},
  onToggleStage = () => {},
  onSelectCareerForRoadmap,
  onGenerate,
  directPanel,
  mode = "matches",
  onModeChange,
}: LearningRoadmapProps) {
  const hasAssessment = Boolean(profile) && careers.length > 0;
  const modeSwitch = hasAssessment && directPanel && onModeChange ? (
    <ModeSwitch id="roadmap-mode" mode={mode} onChange={onModeChange} />
  ) : null;

  // Independent form: no Career Finder or Skill Gap results needed.
  if (!hasAssessment || (directPanel && mode === "direct")) {
    return (
      <div className="space-y-6 animate-enter">
        <section className="cl-card cl-card-hero p-6 sm:p-8 no-print">
          <div className="max-w-2xl">
            <p className="cl-eyebrow">Learning Roadmap</p>
            <h1 className="mt-2 text-heading font-bold text-ink">Your Personalized Learning Plan</h1>
            <p className="mt-2 text-ink-muted">{INTRO_DIRECT}</p>
          </div>
          {modeSwitch}
        </section>
        {directPanel}
      </div>
    );
  }
  if (!profile) return null; // unreachable: hasAssessment implies a profile

  return (
    <div className="space-y-6 animate-enter">
      {/* Header & career switcher */}
      <section className="cl-card cl-card-hero p-6 sm:p-8 no-print">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="max-w-2xl">
            <p className="cl-eyebrow">Learning Roadmap</p>
            <h1 className="mt-2 text-heading font-bold text-ink">Your Beginner-Friendly Action Plan</h1>
            <p className="mt-2 text-ink-muted">
              Progressive stages, tools, curated resources, and hands-on
              projects tailored to your background.
            </p>
            {modeSwitch}
          </div>

          {selectedCareer && (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5 self-start">
              <button
                type="button"
                disabled={isLoading || cooldownSeconds > 0}
                onClick={() => onSelectCareerForRoadmap(selectedCareer, true)}
                className="cl-btn cl-btn-secondary"
                aria-label={cooldownSeconds > 0 ? undefined : `Regenerate roadmap for ${selectedCareer.title}`}
              >
                <RefreshCw
                  className={`h-4 w-4 text-primary ${isLoading ? "motion-safe:animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {cooldownSeconds > 0 ? `Try again in ${cooldownSeconds}s` : "Regenerate"}
              </button>
              {roadmap && (
                <button type="button" onClick={() => window.print()} className="cl-btn cl-btn-ghost">
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Print Plan
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-6">
          <p id="roadmap-career-label" className="text-xs font-semibold text-ink-muted">
            Career path
          </p>
          <div
            role="group"
            aria-labelledby="roadmap-career-label"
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
                  onClick={() => onSelectCareerForRoadmap(career)}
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
                  Building your personalized roadmap for {selectedCareer?.title}...
                </p>
                <p className="text-xs text-ink-muted">
                  Organizing learning stages, tools, beginner resources, and hands-on
                  projects.
                </p>
              </div>
            </div>
            <div className="cl-loading-bar mt-4" aria-hidden="true" />
          </div>
          <div className="space-y-4" aria-hidden="true">
            {[1, 2, 3].map((item) => (
              <div key={item} className="flex gap-4">
                <div className="hidden h-10 w-10 shrink-0 rounded-pill bg-lavender-soft sm:block motion-safe:animate-pulse" />
                <div className="cl-card h-40 flex-1 space-y-4 p-6 motion-safe:animate-pulse">
                  <div className="h-4 w-24 rounded-pill bg-lavender-soft" />
                  <div className="h-5 w-1/2 rounded-pill bg-lavender-soft" />
                  <div className="h-12 w-full rounded-control bg-canvas" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Failed: stays until the user deliberately retries */}
      {!isLoading && !roadmap && hasFailed && (
        <section role="alert" className="cl-card flex items-start gap-3 border-red-200 p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">This roadmap didn&apos;t complete</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">
              {cooldownSeconds > 0
                ? `The AI service is busy. You can try again in ${cooldownSeconds}s.`
                : `Use Regenerate above to try again for ${selectedCareer?.title ?? "this career"}.`}
            </p>
          </div>
        </section>
      )}

      {/* Nothing requested yet (no career selected) */}
      {!isLoading && !roadmap && !hasFailed && !selectedCareer && (
        <section className="cl-card p-6 text-center">
          <p className="text-sm text-ink-muted">Choose a career path above to build its learning roadmap.</p>
        </section>
      )}

      {/* Not generated yet (e.g. restored after a refresh): only the button sends a request */}
      {!isLoading && !roadmap && !hasFailed && selectedCareer && onGenerate && (
        <section className="cl-card p-6 text-center" aria-labelledby="rm-not-generated-title" data-testid="rm-not-generated">
          <h2 id="rm-not-generated-title" className="font-display text-base font-bold text-ink">
            Learning roadmap not generated yet
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Your learning roadmap for {selectedCareer.title} hasn&apos;t been generated yet.
          </p>
          <button
            type="button"
            onClick={onGenerate}
            disabled={cooldownSeconds > 0}
            aria-describedby={cooldownSeconds > 0 ? "rm-not-generated-wait" : undefined}
            aria-label={`Generate Roadmap for ${selectedCareer.title}`}
            className="cl-btn cl-btn-primary mt-4"
          >
            Generate Roadmap
          </button>
          {cooldownSeconds > 0 && (
            <p id="rm-not-generated-wait" className="mt-2 text-xs text-ink-muted">
              The AI service is busy. You can generate it in {cooldownSeconds}s.
            </p>
          )}
        </section>
      )}

      {/* Roadmap */}
      {!isLoading && roadmap && profile && (
        <RoadmapResults
          roadmap={roadmap}
          completedStages={completedStages}
          onToggleStage={onToggleStage}
          launchTitle={`Career Launch Advice for ${profile.name}`}
        />
      )}
      {/* Announces a finished roadmap to screen readers (empty while loading). */}
      <p className="sr-only" aria-live="polite">
        {!isLoading && roadmap ? `Learning roadmap for ${roadmap.careerTitle} is ready.` : ""}
      </p>
    </div>
  );
}
