// Gemini response schemas for Interview Preparation (structured JSON output,
// same format as src/server/schemas.ts): the question set, and one evaluation
// of the whole interview. Every field is required.
import { Type, type Schema } from "@google/genai";
import { QUESTION_CATEGORIES } from "../../shared/interviewInputs.ts";
import { RUBRIC_CRITERIA, RUBRIC_RATINGS } from "../../shared/interviewResults.ts";

export const interviewQuestionsSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overview: {
      type: Type.STRING,
      description: "1-2 sentences on how to prepare for this interview.",
    },
    questions: {
      type: Type.ARRAY,
      description: "Realistic, role-specific interview questions, each covering a different skill or situation.",
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: "The question as an interviewer would ask it" },
          category: { type: Type.STRING, enum: [...QUESTION_CATEGORIES] },
          whatTheyAssess: { type: Type.STRING, description: "One sentence: what the interviewer wants to learn" },
          answerTip: { type: Type.STRING, description: "One practical tip for answering well" },
        },
        required: ["question", "category", "whatTheyAssess", "answerTip"],
      },
    },
  },
  required: ["overview", "questions"],
};

/** Feedback on one answer (one item of the interview evaluation). */
const answerFeedbackProperties: Schema["properties"] = {
  overallFeedback: {
    type: Type.STRING,
    description: "2-3 sentences: an honest, encouraging overall assessment of this answer.",
  },
  strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "What the answer does well (0-3 points)" },
  improvements: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Most important areas to improve (1-3 points)" },
  missingPoints: {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: "Technical or conceptual points, examples or evidence a strong answer would include (0-3 points)",
  },
  communication: { type: Type.STRING, description: "1-2 sentences on clarity, structure and length" },
  suggestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Practical actions for the next attempt (1-3 points)" },
  rubric: {
    type: Type.ARRAY,
    description: "One rating per criterion, in the given order.",
    items: {
      type: Type.OBJECT,
      properties: {
        criterion: { type: Type.STRING, enum: [...RUBRIC_CRITERIA] },
        rating: { type: Type.STRING, enum: [...RUBRIC_RATINGS] },
        comment: { type: Type.STRING, description: "One-sentence reason for the rating" },
      },
      required: ["criterion", "rating", "comment"],
    },
  },
  improvedAnswer: {
    type: Type.STRING,
    description: "A stronger sample answer built on the candidate's own, with [placeholders] instead of invented facts.",
  },
};

const ANSWER_FEEDBACK_REQUIRED = ["overallFeedback", "strengths", "improvements", "missingPoints", "communication", "suggestions", "rubric", "improvedAnswer"];

/** The whole interview in one response: one evaluation per answered question. */
export const interviewEvaluationSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: "2-3 sentences on how the candidate did across all their answers." },
    priorities: { type: Type.ARRAY, items: { type: Type.STRING }, description: "The 2-3 most important things to work on across all answers" },
    evaluations: {
      type: Type.ARRAY,
      description: "Exactly one evaluation per answered question, in the order given.",
      items: {
        type: Type.OBJECT,
        properties: {
          questionId: { type: Type.STRING, description: "The id of the question block being evaluated, exactly as given" },
          ...answerFeedbackProperties,
        },
        required: ["questionId", ...ANSWER_FEEDBACK_REQUIRED],
      },
    },
  },
  required: ["summary", "priorities", "evaluations"],
};
