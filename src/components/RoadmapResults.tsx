import React from "react";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  FolderGit2,
  Layers,
  Lightbulb,
  Target,
  Wrench,
} from "lucide-react";
import type { LearningRoadmapData } from "../types/career";
import { padNumber } from "../lib/format";
import { roadmapStatus, type StageStatus } from "../lib/roadmap";

// Status is always written out; colour and icons only reinforce it.
const STATUS: Record<StageStatus, { label: string; badge: string; node: string; card: string }> = {
  completed: {
    label: "Complete",
    badge: "bg-emerald-50 text-emerald-700",
    node: "bg-primary text-white border-primary",
    card: "border-primary/30",
  },
  current: {
    label: "Current stage",
    badge: "bg-primary text-white",
    node: "bg-surface text-primary-strong border-primary shadow-focus",
    card: "border-primary/50 shadow-raised",
  },
  upcoming: {
    label: "Upcoming",
    badge: "border border-line bg-canvas text-ink-muted",
    node: "bg-lavender-soft text-primary-strong border-line",
    card: "",
  },
};

interface RoadmapResultsProps {
  roadmap: LearningRoadmapData;
  /** Completed stage numbers. */
  completedStages: Record<number, boolean>;
  onToggleStage: (stageNumber: number) => void;
  /** Heading of the closing advice panel. */
  launchTitle: string;
}

/**
 * A learning roadmap: overview with progress, the stage timeline (topics,
 * tools, resources, a project per stage, completion toggles) and closing
 * advice. Used by both the Career Finder matches view and the independent
 * form. Display only; progress is owned by the caller.
 */
export default function RoadmapResults({ roadmap, completedStages, onToggleStage, launchTitle }: RoadmapResultsProps) {
  const status = roadmapStatus(roadmap.stages, completedStages);
  const completedCount = status.completed;
  const totalStages = status.total;
  const progressPercent = status.percent;
  const allDone = totalStages > 0 && completedCount === totalStages;

  return (
        <div className="cl-stagger space-y-6">
          {/* Overview & progress */}
          <section className="cl-card cl-card-accent p-6 sm:p-8" aria-labelledby="roadmap-overview-title">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Target Role · {roadmap.careerTitle}</span>
                </p>
                <h2 id="roadmap-overview-title" className="font-display text-lg font-bold text-ink">
                  Roadmap overview
                </h2>
                <p className="leading-relaxed text-ink">{roadmap.overview}</p>
                <ul className="flex flex-wrap gap-2 pt-1 text-xs font-semibold" aria-label="Roadmap facts">
                  <li className="cl-badge">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="font-mono tabular-nums">{roadmap.totalDuration}</span>
                  </li>
                  <li className="cl-badge">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {totalStages} {totalStages === 1 ? "stage" : "stages"}
                    </span>
                  </li>
                </ul>
              </div>

              <div
                className={`shrink-0 rounded-control border p-4 transition-colors duration-300 lg:w-72 no-print ${
                  allDone ? "border-emerald-200 bg-emerald-50" : "border-line bg-canvas"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                  <span>Roadmap Progress</span>
                  <span className="font-mono font-bold tabular-nums text-primary-strong">
                    {completedCount}/{totalStages} Stages
                  </span>
                </div>
                <div
                  className="mt-2.5 h-2.5 w-full overflow-hidden rounded-pill bg-lavender-soft"
                  role="progressbar"
                  aria-label="Roadmap progress"
                  aria-valuemin={0}
                  aria-valuemax={totalStages}
                  aria-valuenow={completedCount}
                  aria-valuetext={`${completedCount} of ${totalStages} stages complete`}
                >
                  <div
                    className="cl-progress-fill h-full rounded-pill bg-primary"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="sr-only" aria-live="polite">
                  {`${completedCount} of ${totalStages} stages complete.`}
                </p>
                {allDone ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="cl-pop h-4 w-4 shrink-0" aria-hidden="true" />
                    All stages complete.
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-ink-muted">
                    {totalStages === 0
                      ? "This roadmap has no stages."
                      : `Next stage: ${status.currentStage?.title ?? ""}`}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-ink-muted">Check off stages below as you finish them</p>
              </div>
            </div>
          </section>

          {/* Stages timeline */}
          <section aria-labelledby="roadmap-stages-title">
            <h2 id="roadmap-stages-title" className="sr-only">
              Learning stages
            </h2>
            <ol className="space-y-6">
              {roadmap.stages.map((stage, stageIndex) => {
                const stageStatus = status.statuses[stageIndex];
                const look = STATUS[stageStatus];
                const isDone = stageStatus === "completed";
                const isLast = stageIndex === roadmap.stages.length - 1;
                const titleId = `roadmap-stage-${stageIndex}-title`;

                return (
                  <li key={`${stageIndex}-${stage.stageNumber}`} className="relative flex gap-4">
                    {/* Timeline rail (decorative; status is also written in the card) */}
                    <div className="relative hidden shrink-0 sm:block" aria-hidden="true">
                      <div
                        className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-pill border-2 font-mono text-sm font-bold tabular-nums ${look.node}`}
                      >
                        {isDone ? <CheckCircle2 className="cl-pop h-5 w-5" /> : <span>{padNumber(stage.stageNumber)}</span>}
                      </div>
                      {!isLast && (
                        <div
                          className={`absolute left-1/2 top-10 -bottom-6 w-0.5 -translate-x-1/2 ${
                            isDone ? "bg-primary/50" : "bg-line"
                          }`}
                        />
                      )}
                    </div>

                    <article
                      className={`cl-card min-w-0 flex-1 p-6 transition-[box-shadow,border-color] duration-300 ${look.card}`}
                      aria-labelledby={titleId}
                    >
                      {/* Stage header */}
                      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold tabular-nums text-ink-muted">
                              Stage {padNumber(stage.stageNumber)}
                            </span>
                            <span className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 font-semibold ${look.badge}`}>
                              {isDone && <CheckCircle2 className="cl-pop h-3 w-3" aria-hidden="true" />}
                              {look.label}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-primary">
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              {stage.duration}
                            </span>
                          </div>
                          <h3 id={titleId} className="mt-2 font-display text-lg font-extrabold text-ink">
                            {stage.title}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                            <span className="font-semibold text-ink">Goal: </span>
                            {stage.goal}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleStage(stage.stageNumber)}
                          className={`cl-btn shrink-0 self-start no-print ${isDone ? "cl-btn-primary" : "cl-btn-secondary"}`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 className="cl-pop h-4 w-4" aria-hidden="true" />
                              <span>Completed</span>
                              <span className="sr-only">
                                {`: stage ${padNumber(stage.stageNumber)}, ${stage.title}. Select to mark as not complete.`}
                              </span>
                            </>
                          ) : (
                            <>
                              <Circle className="h-4 w-4 text-primary" aria-hidden="true" />
                              <span>Mark Complete</span>
                              <span className="sr-only">{`: stage ${padNumber(stage.stageNumber)}, ${stage.title}`}</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Stage body */}
                      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
                        <div className="space-y-5">
                          <div>
                            <h4 className="mb-2.5 text-xs font-bold text-ink">Topics to Master</h4>
                            <ul className="space-y-2">
                              {stage.topics.map((topic, topicIndex) => (
                                <li key={`${topicIndex}-${topic}`} className="flex items-start gap-2 text-sm leading-snug text-ink">
                                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-pill bg-primary" aria-hidden="true" />
                                  <span>{topic}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="border-t border-line pt-4">
                            <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink">
                              <Wrench className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              <span>Suggested Tools</span>
                            </h4>
                            <ul className="flex flex-wrap gap-1.5">
                              {stage.tools.map((tool, toolIndex) => (
                                <li
                                  key={`${toolIndex}-${tool}`}
                                  className="rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink"
                                >
                                  {tool}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="lg:border-l lg:border-line lg:pl-6">
                          <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold text-ink">
                            <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            <span>Beginner Resources</span>
                          </h4>
                          <ul className="divide-y divide-line">
                            {stage.resources.map((res, resIndex) => (
                              <li key={`${resIndex}-${res.title}`} className="py-3 first:pt-0 last:pb-0">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-sm font-semibold text-ink">{res.title}</span>
                                  <span className="shrink-0 whitespace-nowrap rounded-pill bg-lavender-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-deep">
                                    {res.type}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{res.description}</p>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="lg:border-l lg:border-line lg:pl-6">
                          <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold text-ink">
                            <FolderGit2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            <span>Hands-On Stage Project</span>
                          </h4>
                          <div className="space-y-3 rounded-control bg-canvas p-4">
                            <p className="text-sm font-bold text-primary-deep">{stage.project.title}</p>
                            <p className="text-xs leading-relaxed text-ink-muted">{stage.project.description}</p>
                            <div className="border-t border-line pt-2">
                              <p className="mb-1.5 text-xs font-semibold text-ink">Deliverables</p>
                              <ul className="space-y-1.5">
                                {stage.project.deliverables.map((del, delIndex) => (
                                  <li key={`${delIndex}-${del}`} className="flex items-start gap-2 text-xs leading-snug text-ink">
                                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                                    <span>{del}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Career launch tip */}
          <section className="cl-cta-panel rounded-card p-6 text-white" aria-labelledby="roadmap-launch-title">
            <div className="flex items-start gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-white/15">
                <Lightbulb className="h-5 w-5 text-lavender-soft" aria-hidden="true" />
              </span>
              <div>
                <h2 id="roadmap-launch-title" className="font-display text-base font-bold">
                  {launchTitle}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-white/90">{roadmap.careerLaunchTip}</p>
              </div>
            </div>
          </section>
        </div>
  );
}
