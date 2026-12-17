import type { InterviewType, QuestionCategory } from "../shared/interviewInputs.ts";

export interface InterviewQuestion {
  /** Assigned by the server ("q1", "q2", ...), never taken from the AI output. */
  id: string;
  question: string;
  category: QuestionCategory;
  /** What the interviewer is trying to learn from this question. */
  whatTheyAssess: string;
  /** One practical tip for answering well. */
  answerTip: string;
}

export interface InterviewQuestionSet {
  /** The role exactly as the user entered it. */
  role: string;
  interviewType: InterviewType;
  /** Short advice on how to prepare for this interview. */
  overview: string;
  questions: InterviewQuestion[];
}

export type RubricRating = "Strong" | "Developing" | "Needs work";

export interface RubricItem {
  criterion: string;
  rating: RubricRating;
  /** One-sentence reason for the rating. */
  comment: string;
}

/** Feedback on one answer. Ratings come from a fixed rubric; there is no numeric score. */
export interface AnswerFeedback {
  overallFeedback: string;
  strengths: string[];
  improvements: string[];
  /** Technical or conceptual points a strong answer would include. */
  missingPoints: string[];
  /** Clarity, structure and length. */
  communication: string;
  suggestions: string[];
  rubric: RubricItem[];
  /** A stronger sample answer built on the user's own (placeholders, no invented facts). */
  improvedAnswer: string;
}

/** Feedback on one answer of an evaluated interview, matched to its question by id. */
export interface QuestionEvaluation extends AnswerFeedback {
  questionId: string;
}

/**
 * One evaluation of the whole interview (one request): a short overall
 * summary, the most important things to work on across all answers, and
 * feedback on each answered question. Unanswered questions are not included.
 */
export interface InterviewEvaluation {
  summary: string;
  priorities: string[];
  evaluations: QuestionEvaluation[];
}
