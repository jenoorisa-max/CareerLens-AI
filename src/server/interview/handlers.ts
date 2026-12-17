// Interview Preparation request handler, shared by the Vercel function
// (api/interview.ts) and the local Express server (server.ts). Same contract as
// src/server/handlers.ts: takes the parsed JSON body, returns a status + JSON
// body, never throws. Gemini is called only through generateStructuredJSON().
//
// Body: { mode: "questions", details: InterviewSetup }
//    or { mode: "feedback", details: AnswerInput }
import { formatGeminiError, generateStructuredJSON } from "../gemini.ts";
import type { HandlerResult } from "../handlers.ts";
import { validateAnswerInput, validateInterviewSetup } from "../../shared/interviewInputs.ts";
import {
  checkAnswerFeedbackShape,
  checkInterviewQuestionsShape,
  isUsableFeedback,
  sanitizeAnswerFeedback,
  sanitizeQuestionSet,
} from "../../shared/interviewResults.ts";
import { INTERVIEW_SYSTEM_INSTRUCTION, buildFeedbackPrompt, buildQuestionsPrompt } from "./prompts.ts";
import { answerFeedbackSchema, interviewQuestionsSchema } from "./schemas.ts";

export const INTERVIEW_MESSAGES = {
  unknownMode: "Unknown interview request.",
  noQuestions: "Unable to generate interview questions. Please try again.",
  noFeedback: "Unable to review your answer right now. Please try again.",
} as const;

type Rec = Record<string, unknown>;
const asRecord = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});

/** Same safe messages as the other tools, with the machine-readable quota code. */
function errorResult(error: unknown): HandlerResult {
  const { message, status, code } = formatGeminiError(error);
  return { status, body: code ? { error: message, code } : { error: message } };
}

export async function handleInterview(input: unknown): Promise<HandlerResult> {
  try {
    const body = asRecord(input);

    if (body.mode === "questions") {
      const setup = validateInterviewSetup(body.details);
      if (!setup.ok) return { status: 400, body: { error: setup.error } };
      const raw = await generateStructuredJSON<unknown>({
        systemInstruction: INTERVIEW_SYSTEM_INSTRUCTION,
        prompt: buildQuestionsPrompt(setup.value),
        responseSchema: interviewQuestionsSchema,
        validate: checkInterviewQuestionsShape,
      });
      const data = sanitizeQuestionSet(raw, setup.value.role, setup.value.interviewType);
      if (data.questions.length === 0) return { status: 502, body: { error: INTERVIEW_MESSAGES.noQuestions } };
      return { status: 200, body: { data } };
    }

    if (body.mode === "feedback") {
      const answer = validateAnswerInput(body.details);
      if (!answer.ok) return { status: 400, body: { error: answer.error } };
      const raw = await generateStructuredJSON<unknown>({
        systemInstruction: INTERVIEW_SYSTEM_INSTRUCTION,
        prompt: buildFeedbackPrompt(answer.value),
        responseSchema: answerFeedbackSchema,
        validate: checkAnswerFeedbackShape,
      });
      const data = sanitizeAnswerFeedback(raw);
      if (!isUsableFeedback(data)) return { status: 502, body: { error: INTERVIEW_MESSAGES.noFeedback } };
      return { status: 200, body: { data } };
    }

    return { status: 400, body: { error: INTERVIEW_MESSAGES.unknownMode } };
  } catch (error) {
    return errorResult(error);
  }
}
