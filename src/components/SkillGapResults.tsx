import React from "react";
import { CheckCircle2, Clock, Footprints, FolderGit2, ListChecks, Target } from "lucide-react";
import type { SkillGapAnalysis } from "../types/career";
import { clampPercent, padNumber } from "../lib/format";
import { gapCounts, groupMissingSkills, practiceProjects } from "../lib/skillGap";

// Importance is always shown as text; colour only reinforces it.
const IMPORTANCE_BADGE: Record<string, string> = {
  Essential: "bg-primary text-white",
  Important: "bg-lavender-soft text-primary-deep",
  Helpful: "border border-line bg-canvas text-ink-muted",
};

export interface SkillComparison {
  title: string;
  skills: string[];
  /** "yours" = the user's own skills (tinted); "neutral" = the role's skills. */
  tone: "neutral" | "yours";
}

interface SkillGapResultsProps {
  analysis: SkillGapAnalysis;
  /** Skill lists shown under the readiness summary (empty lists are hidden). */
  comparison: SkillComparison[];
  /** The closing "next step" section. */
  next: React.ReactNode;
  /** Where "Skills You Already Have" were taken from (shown under that heading). */
  haveSource?: string;
}

/**
 * A skill gap analysis: readiness, skills you have, missing skills,
 * priorities and (when returned) practice projects. Used by both the Career
 * Finder matches view and the independent form. Display only.
 */
export default function SkillGapResults({ analysis, comparison, next, haveSource = "Transferable foundations from your profile" }: SkillGapResultsProps) {
  const readiness = clampPercent(analysis.readinessScore);
  const counts = gapCounts(analysis);
  const missingGroups = groupMissingSkills(analysis.missingSkills);
  const projects = practiceProjects(analysis);

  return (
        <div className="cl-stagger space-y-6">
          {/* Readiness summary */}
          <section className="cl-card cl-card-accent p-6 sm:p-8" aria-labelledby="readiness-title">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Target Role · {analysis.careerTitle}</span>
                </p>
                <h2 id="readiness-title" className="sr-only">
                  Readiness for {analysis.careerTitle}
                </h2>
                <p className="leading-relaxed text-ink">{analysis.readinessSummary}</p>
                <ul className="flex flex-wrap gap-2 pt-1 text-xs font-semibold" aria-label="Analysis summary">
                  <li className="cl-badge bg-emerald-50 text-emerald-700">
                    {counts.have} {counts.have === 1 ? "skill" : "skills"} you have
                  </li>
                  <li className="cl-badge">
                    {counts.missing} to build
                  </li>
                  {counts.essential > 0 && (
                    <li className="cl-badge bg-primary text-white">{counts.essential} essential</li>
                  )}
                </ul>
              </div>

              <div className="shrink-0 md:min-w-[220px] md:border-l md:border-line md:pl-8">
                <div className="font-mono text-4xl font-bold tabular-nums text-primary-deep">
                  <span>{readiness}%</span>
                </div>
                <div className="mt-0.5 text-xs font-semibold text-ink-muted">Current Role Readiness</div>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-pill bg-lavender-soft"
                  role="progressbar"
                  aria-label={`Current role readiness for ${analysis.careerTitle}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={readiness}
                >
                  <div
                    className="cl-progress-fill h-full rounded-pill bg-primary"
                    style={{ width: `${readiness}%` }}
                  />
                </div>
              </div>
            </div>

            {comparison.some((c) => c.skills.length > 0) && (
              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-6 md:grid-cols-2">
                {comparison.filter((c) => c.skills.length > 0).map((c) => (
                  <div key={c.title}>
                    <h3 className="text-xs font-bold text-ink">{c.title}</h3>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {c.skills.map((skill, i) => (
                        <li key={`${i}-${skill}`} className={c.tone === "yours"
                          ? "rounded-pill bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-primary-deep"
                          : "rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink"}>
                          {skill}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Skills you have vs missing skills */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="cl-card p-6" aria-labelledby="skills-have-title">
              <div className="flex items-start gap-3 border-b border-line pb-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="skills-have-title" className="font-display text-base font-bold text-ink">
                    Skills You Already Have
                  </h2>
                  <p className="text-xs text-ink-muted">{haveSource}</p>
                </div>
              </div>

              {analysis.skillsYouHave.length > 0 ? (
                <ul className="divide-y divide-line">
                  {analysis.skillsYouHave.map((item, index) => (
                    <li key={`${index}-${item.skill}`} className="py-4 last:pb-0">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>{item.skill}</span>
                      </h3>
                      <p className="mt-1 pl-6 text-sm leading-relaxed text-ink-muted">{item.howItTransfers}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pt-4 text-sm text-ink-muted">
                  You are starting fresh in this domain—your learning roadmap
                  will build core fundamentals step by step.
                </p>
              )}
            </section>

            <section className="cl-card p-6" aria-labelledby="skills-missing-title">
              <div className="flex items-start gap-3 border-b border-line pb-4">
                <span className="cl-icon-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-control">
                  <ListChecks className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="skills-missing-title" className="font-display text-base font-bold text-ink">
                    Missing Skills to Acquire
                  </h2>
                  <p className="text-xs text-ink-muted">Competencies needed for entry-level readiness</p>
                </div>
              </div>

              {missingGroups.length > 0 ? (
                <div className="space-y-5 pt-4">
                  {missingGroups.map((group) => (
                    <div key={group.importance || "unlabelled"}>
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
                        <span>{group.importance || "Other"}</span>
                        <span className="font-mono tabular-nums">· {group.items.length}</span>
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {group.items.map((item, index) => (
                          <li key={`${index}-${item.skill}`} className="rounded-control border border-line bg-canvas p-3.5">
                            <div className="flex items-start justify-between gap-3">
                              <span className="text-sm font-bold text-ink">{item.skill}</span>
                              <span
                                className={`shrink-0 whitespace-nowrap rounded-pill px-2 py-0.5 text-[0.6875rem] font-semibold ${
                                  IMPORTANCE_BADGE[item.importance] ?? IMPORTANCE_BADGE.Helpful
                                }`}
                              >
                                {item.importance}
                              </span>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{item.whyItMatters}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="pt-4 text-sm text-ink-muted">No missing skills were returned for this role.</p>
              )}
            </section>
          </div>

          {/* Priorities */}
          <section className="cl-card p-6 sm:p-8" aria-labelledby="priorities-title">
            <div className="border-b border-line pb-4">
              <h2 id="priorities-title" className="font-display text-lg font-bold text-ink">
                What to Prioritize First
              </h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Sequenced for momentum based on your background and target role
              </p>
            </div>

            <ol className="divide-y divide-line">
              {analysis.priorities.map((step, index) => (
                <li key={`${index}-${step.skill}`} className="grid grid-cols-1 items-start gap-4 py-5 md:grid-cols-12">
                  <div className="flex items-start gap-3 md:col-span-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-lavender-soft font-mono text-xs font-bold tabular-nums text-primary-strong">
                      <span className="sr-only">Priority </span>
                      <span>{padNumber(step.rank)}</span>
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-ink">{step.skill}</h3>
                      <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-ink-muted">
                        <Clock className="h-3 w-3 text-primary" aria-hidden="true" />
                        <span>{step.timeframe}</span>
                      </p>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-ink-muted md:col-span-4">{step.reason}</p>

                  <p className="flex items-start gap-2 rounded-control bg-canvas px-3.5 py-2.5 text-sm leading-relaxed text-ink md:col-span-4">
                    <Footprints className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <span className="font-semibold text-primary-deep">First step: </span>
                      {step.actionTip}
                    </span>
                  </p>
                </li>
              ))}
            </ol>
          </section>

          {/* Practice projects (only when returned) */}
          {projects.length > 0 && (
            <section className="cl-card p-6 sm:p-8" aria-labelledby="projects-title">
              <div className="border-b border-line pb-4">
                <h2 id="projects-title" className="font-display text-lg font-bold text-ink">
                  Practice Projects
                </h2>
                <p className="mt-0.5 text-sm text-ink-muted">Practical ways to build your priority skills</p>
              </div>
              <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {projects.map((project, index) => (
                  <li key={`${index}-${project.title}`} className="rounded-control border border-line bg-canvas p-4">
                    <h3 className="flex items-start gap-2 text-sm font-bold text-ink">
                      <FolderGit2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>{project.title}</span>
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{project.description}</p>
                    {project.skillsPracticed.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={`Skills practised in ${project.title}`}>
                        {project.skillsPracticed.map((skill, i) => (
                          <li key={`${i}-${skill}`} className="rounded-pill bg-lavender-soft px-2.5 py-0.5 text-xs font-medium text-primary-deep">{skill}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {next}
        </div>
  );
}
