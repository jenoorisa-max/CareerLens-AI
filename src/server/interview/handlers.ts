// Interview Preparation request handler, shared by the Vercel function
// (api/interview.ts) and the local Express server (server.ts). Same contract as
// src/server/handlers.ts: takes the parsed JSON body, returns a status + JSON
// body, never throws. Gemini is called only through generateStructuredJSON().
//
// Two requests make a complete interview:
//   { mode: "questions", details: InterviewSetup }   -> the question set
//   { mode: "evaluate",  details: EvaluationInput }  -> every answered question
//                                                       evaluated in ONE request
import { formatGeminiError, generateStructuredJSON } from "../gemini.ts";
import type { HandlerResult } from "../handlers.ts";
import { validateEvaluationInput, validateInterviewSetup } from "../../shared/interviewInputs.ts";
import {
  checkInterviewEvaluationShape,
  checkInterviewQuestionsShape,
  sanitizeInterviewEvaluation,
  sanitizeQuestionSet,
} from "../../shared/interviewResults.ts";
import { INTERVIEW_SYSTEM_INSTRUCTION, buildEvaluationPrompt, buildQuestionsPrompt } from "./prompts.ts";
import { interviewEvaluationSchema, interviewQuestionsSchema } from "./schemas.ts";

export const INTERVIEW_MESSAGES = {
  unknownMode: "Unknown interview request.",
  noQuestions: "Unable to generate interview questions. Please try again.",
  noEvaluation: "Unable to evaluate your interview right now. Please try again.",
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

    if (body.mode === "evaluate") {
      const checked = validateEvaluationInput(body.details);
      if (!checked.ok) return { status: 400, body: { error: checked.error } };
      const ids = checked.value.items.map((item) => item.id);
      const raw = await generateStructuredJSON<unknown>({
        systemInstruction: INTERVIEW_SYSTEM_INSTRUCTION,
        prompt: buildEvaluationPrompt(checked.value),
        responseSchema: interviewEvaluationSchema,
        // An evaluation missing an answered question is malformed: retried once.
        validate: (data) => checkInterviewEvaluationShape(data, ids),
      });
      const data = sanitizeInterviewEvaluation(raw, ids);
      // Partial results are kept (the page says which answers were not evaluated);
      // a reply with no usable feedback at all is an error.
      if (data.evaluations.length === 0) return { status: 502, body: { error: INTERVIEW_MESSAGES.noEvaluation } };
      return { status: 200, body: { data } };
    }

    return { status: 400, body: { error: INTERVIEW_MESSAGES.unknownMode } };
  } catch (error) {
    return errorResult(error);
  }
}
