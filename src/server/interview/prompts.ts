// Interview Preparation prompts. Everything the user typed (role, focus,
// questions, answers) is data: it is placed inside clearly marked blocks, the
// system instruction says so, and block markers are removed from the user's
// text so it cannot close a block early.
import { DIRECT_DATA_NOTE } from "../prompts.ts";
import { INTERVIEW_LIMITS, type EvaluationInput, type InterviewSetup, type InterviewType } from "../../shared/interviewInputs.ts";
import { RUBRIC_CRITERIA } from "../../shared/interviewResults.ts";

export const INTERVIEW_SYSTEM_INSTRUCTION =
  "You are CareerLens AI, an experienced and supportive interview coach who helps students and early-career professionals prepare for real job interviews. Be realistic, specific, honest and encouraging." +
  DIRECT_DATA_NOTE;

/** User text inside a marked block: block markers removed, so it cannot end the block. */
const data = (s: string) => s.replace(/<<<|>>>/g, "");
const quoted = (s: string) => data(s).replace(/"/g, "'");

const levelLine = (level: string) => level || "Not specified (assume an early-career candidate)";

const TYPE_RULES: Record<InterviewType, string> = {
  Technical: `All ${INTERVIEW_LIMITS.questionCount} questions are technical: role-specific knowledge, problem-solving, tools and practical scenarios from this job. Set every category to "Technical".`,
  "HR / Behavioral": `All ${INTERVIEW_LIMITS.questionCount} questions are behavioral or situational (for example teamwork, conflict, ownership, motivation, handling pressure, learning from mistakes), tailored to situations this role really meets. Set every category to "Behavioral".`,
  Mixed: `Half of the questions are technical (category "Technical") and half are behavioral or situational (category "Behavioral"), in a natural interview order.`,
};

export function buildQuestionsPrompt(setup: InterviewSetup): string {
  const focus = setup.focus
    ? `

Topics or job details to focus on, supplied by the user:
<<<FOCUS
${data(setup.focus)}
FOCUS>>>`
    : "";
  return `Create exactly ${INTERVIEW_LIMITS.questionCount} realistic interview questions for a candidate interviewing for this role: "${quoted(setup.role)}".

Interview details:
- Experience level: ${levelLine(setup.experienceLevel)}
- Interview type: ${setup.interviewType}${focus}

Requirements:
- ${TYPE_RULES[setup.interviewType]}
- Match the difficulty to the experience level.
- Make every question specific to this role and cover a different skill or situation; no generic filler and no repeated ideas.
- For each question, say briefly what the interviewer is assessing and give one practical tip for answering well (for behavioral questions, suggest a clear situation, action and result structure where it fits).
- Write a 1-2 sentence overview of how to prepare for this interview.`;
}

/** Only these characters may appear in a question id inside a block header. */
const safeId = (id: string) => id.replace(/[^a-z0-9]/gi, "");

/** One prompt for every answered question: the whole interview is evaluated in a single request. */
export function buildEvaluationPrompt(input: EvaluationInput): string {
  const blocks = input.items.map((item) => `<<<ITEM ${safeId(item.id)}
Category: ${item.category || "Not specified"}
Question: ${data(item.question)}
Answer:
${data(item.answer)}
ITEM>>>`).join("\n\n");
  const ids = input.items.map((item) => safeId(item.id)).join(", ");
  return `Evaluate a candidate's answers to a practice interview, as a fair and supportive interview coach.

Interview details:
- Role: "${quoted(input.role)}"
- Experience level: ${levelLine(input.experienceLevel)}
- Interview type: ${input.interviewType}
- Answered questions: ${input.items.length} (unanswered questions were left out on purpose; do not mention or evaluate them)

Each answered question, with the candidate's answer, in its own block:

${blocks}

How to evaluate:
- Return exactly one evaluation per block, with questionId set to the block's id (${ids}). Evaluate each answer on its own, against what a strong answer at this experience level would include, and refer to what the candidate actually wrote.
- Be honest: never call an answer perfect, there is always something to sharpen. If an answer does not address its question, is very short or is off-topic, say so plainly and kindly.
- Keep every evaluation concise: 1-3 points per list.
- strengths: what the answer does well (an empty list if there is genuinely nothing yet).
- improvements: the most important areas to improve.
- missingPoints: technical or conceptual points, examples or evidence a strong answer would include that this one does not.
- communication: 1-2 sentences on clarity, structure and length.
- suggestions: practical, concrete actions for the next attempt.
- rubric: rate the answer on each of these criteria, in this order, with a one-sentence reason: ${RUBRIC_CRITERIA.join("; ")}. Use only the ratings Strong, Developing or Needs work.
- improvedAnswer: a stronger sample answer (at most about 150 words) the candidate can adapt, built on what they wrote. Never invent achievements, employers, numbers or other facts about the candidate; use clearly marked placeholders such as [your project] instead.
- summary: 2-3 sentences on how the candidate did across these answers.
- priorities: the 2-3 most important things to work on across all answers.`;
}
