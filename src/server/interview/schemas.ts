// Gemini response schemas for Interview Preparation (structured JSON output,
// same format as src/server/schemas.ts). Every field is required.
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

export const answerFeedbackSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallFeedback: {
      type: Type.STRING,
      description: "2-3 sentences: an honest, encouraging overall assessment of this answer.",
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "What the answer does well (0-4 points)" },
    improvements: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Most important areas to improve (1-4 points)" },
    missingPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Technical or conceptual points, examples or evidence a strong answer would include (0-4 points)",
    },
    communication: { type: Type.STRING, description: "1-2 sentences on clarity, structure and length" },
    suggestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Practical actions for the next attempt (1-4 points)" },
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
  },
  required: ["overallFeedback", "strengths", "improvements", "missingPoints", "communication", "suggestions", "rubric", "improvedAnswer"],
};
