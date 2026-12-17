import React from "react";
import { ClipboardList, Lightbulb, ListChecks, MessageCircle, Puzzle, Quote, ThumbsUp, TrendingUp } from "lucide-react";
import type { AnswerFeedback, RubricRating } from "../types/interview";

// The rating is always shown as text; colour only reinforces it.
const RATING_BADGE: Record<RubricRating, string> = {
  Strong: "bg-emerald-50 text-emerald-700",
  Developing: "bg-lavender-soft text-primary-deep",
  "Needs work": "bg-amber-50 text-amber-800",
};

interface InterviewFeedbackProps {
  feedback: AnswerFeedback;
  /** Unique prefix for heading ids (one feedback panel per question in the report). */
  idPrefix: string;
}

function PointList({ id, title, icon: Icon, iconClass, items, empty }: {
  id: string; title: string; icon: typeof ThumbsUp; iconClass: string; items: string[]; empty?: string;
}) {
  if (items.length === 0 && !empty) return null;
  return (
    <section className="rounded-control border border-line bg-surface p-4" aria-labelledby={id}>
      <h4 id={id} className="flex items-center gap-2 text-sm font-bold text-ink">
        <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
        {title}
      </h4>
      {items.length > 0 ? (
        <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink">
          {items.map((item, i) => (
            <li key={`${i}-${item}`} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-pill bg-lavender" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">{empty}</p>
      )}
    </section>
  );
}

/**
 * Feedback on one interview answer: an overall verdict, a fixed four-part
 * rubric (rated in words, never an invented score), strengths, areas to
 * improve, missing points, communication, suggestions and a sample answer.
 * Display only.
 */
export default function InterviewFeedback({ feedback, idPrefix }: InterviewFeedbackProps) {
  const id = (s: string) => `${idPrefix}-${s}`;
  return (
    <div className="space-y-4" data-testid="interview-feedback">
      <p className="leading-relaxed text-ink">{feedback.overallFeedback}</p>

      {feedback.rubric.length > 0 && (
        <section aria-labelledby={id("rubric")}>
          <h4 id={id("rubric")} className="flex items-center gap-2 text-sm font-bold text-ink">
            <ClipboardList className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            How your answer measures up
          </h4>
          <p className="mt-0.5 text-xs text-ink-muted">Rated on four criteria: Strong, Developing or Needs work.</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {feedback.rubric.map((r) => (
              <div key={r.criterion} className="rounded-control border border-line bg-canvas p-3">
                <dt className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink">
                  <span>{r.criterion}</span>
                  <span className={`cl-badge ${RATING_BADGE[r.rating]}`}>{r.rating}</span>
                </dt>
                <dd className="mt-1 text-sm leading-relaxed text-ink-muted">{r.comment}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <PointList id={id("strengths")} title="Strengths" icon={ThumbsUp} iconClass="text-emerald-600" items={feedback.strengths}
          empty="No clear strengths yet. The suggestions below show how to build a stronger answer." />
        <PointList id={id("improve")} title="Areas to improve" icon={TrendingUp} iconClass="text-primary" items={feedback.improvements} />
        <PointList id={id("missing")} title="Missing points" icon={Puzzle} iconClass="text-primary" items={feedback.missingPoints} />
        <PointList id={id("suggestions")} title="Practical suggestions" icon={ListChecks} iconClass="text-primary" items={feedback.suggestions} />
      </div>

      {feedback.communication && (
        <section className="rounded-control border border-line bg-surface p-4" aria-labelledby={id("communication")}>
          <h4 id={id("communication")} className="flex items-center gap-2 text-sm font-bold text-ink">
            <MessageCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            Communication and clarity
          </h4>
          <p className="mt-2 text-sm leading-relaxed text-ink">{feedback.communication}</p>
        </section>
      )}

      {feedback.improvedAnswer && (
        <section className="cl-card-tint rounded-control border p-4" aria-labelledby={id("sample")}>
          <h4 id={id("sample")} className="flex items-center gap-2 text-sm font-bold text-ink">
            <Quote className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            A stronger sample answer
          </h4>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{feedback.improvedAnswer}</p>
          <p className="mt-3 flex items-start gap-2 text-xs text-ink-muted">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            Adapt it in your own words, and replace anything in [brackets] with your real experience.
          </p>
        </section>
      )}
    </div>
  );
}
