// Interview Preparation, Get Suggestions mode: the prompt and response schema
// for one interview guide (questions with suggested answers, why each works,
// a pro tip, and practical interview tips), generated in a single request.
// The role and focus the user typed are data inside marked blocks, like every
// other interview prompt.
import { Type, type Schema } from "@google/genai";
import type { GuideCategory, GuideLevel, GuideSetup } from "../../shared/interviewGuide.ts";

/** User text inside a marked block: block markers removed, so it cannot end the block. */
const data = (s: string) => s.replace(/<<<|>>>/g, "");
const quoted = (s: string) => data(s).replace(/"/g, "'");

const CATEGORY_RULES: Record<GuideCategory, string> = {
  Technical: "All questions are technical: role-specific knowledge, tools, problem-solving and practical scenarios from this job.",
  HR: "All questions are the HR and general questions interviewers really ask for this role, for example tell me about yourself, why this role, strengths and weaknesses, salary expectations, career goals and why this company.",
  Behavioral: "All questions are behavioral or situational (teamwork, conflict, deadlines, mistakes, initiative, handling pressure), tailored to situations this role really meets. Suggested answers follow the STAR structure (Situation, Task, Action, Result).",
  Mixed: "Mix the categories like a real interview: about half technical questions for this role, and the rest HR and behavioral questions.",
};

const LEVEL_RULES: Record<GuideLevel, string> = {
  Beginner: "Beginner (student, intern or graduate with little or no work experience): questions on fundamentals and potential; answers may draw on coursework, university or personal projects, volunteering and part-time work.",
  Intermediate: "Intermediate (about 1-4 years of experience): questions on applied skills and real responsibilities; answers draw on work examples.",
  Advanced: "Advanced (experienced professional): questions on depth, trade-offs, leadership and impact; answers show judgement and ownership.",
};

export function buildGuidePrompt(setup: GuideSetup): string {
  const focus = setup.focus
    ? `

Focus area supplied by the user:
<<<FOCUS
${data(setup.focus)}
FOCUS>>>`
    : "";
  return `Create an interview preparation guide for a candidate preparing for this role: "${quoted(setup.role)}".

Guide details:
- Experience level: ${LEVEL_RULES[setup.experienceLevel]}
- Question category: ${setup.category}${focus}

Questions (exactly 6):
- ${CATEGORY_RULES[setup.category]}
- Realistic and specific to this role and level, each covering a different skill or situation; no generic filler, no repeated ideas.${setup.focus ? "\n- Give the focus area real weight where it fits the role." : ""}

For each question:
- suggestedAnswer: a strong model answer of about 80-180 words in the first person, in clear, professional and beginner-friendly language. Make it practical and specific to the role (name the real tools, steps or situations involved). Never invent the candidate's achievements, employers, schools, numbers or other personal facts: wherever a personal fact is needed, use a short placeholder in square brackets, such as [your university project] or [the tool you used], for the candidate to replace.
- whyItWorks: 1-2 sentences on what makes this answer effective and what the interviewer is looking for.
- proTip: one short, practical tip for delivering this answer well or adapting it.

Also write:
- overview: 1-2 sentences on what this interview is likely to focus on and how to use the guide.
- tips: practical, concise interview tips tailored to this role where possible (5-8 items per section, one sentence each, no motivational filler). Cover every point listed for each section:
  - before: research the company and role, understand the job description, review the CV and projects, prepare a short introduction, practise common questions, prepare questions for the interviewer, plan the outfit and arrive or log in on time.
  - during: greeting and first impression, eye contact, speaking clearly and confidently, listening carefully, structured answers, using examples, handling a question you do not know honestly, positive body language.
  - after: thank the interviewer, ask about next steps, send a short follow-up email, reflect on what went well and what to improve.
  - mistakes: common mistakes to avoid, such as overly long answers, memorising answers word for word, speaking negatively about past employers or teachers, pretending to know something, interrupting, ignoring the job description and unprofessional body language.`;
}

export const interviewGuideSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overview: { type: Type.STRING, description: "1-2 sentences on what this interview will focus on and how to use the guide." },
    questions: {
      type: Type.ARRAY,
      description: "Exactly 6 realistic, role-specific interview questions with model answers.",
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: "The question as an interviewer would ask it" },
          suggestedAnswer: { type: Type.STRING, description: "A strong first-person model answer (80-180 words) with [placeholders] instead of invented personal facts" },
          whyItWorks: { type: Type.STRING, description: "1-2 sentences: why this answer is effective" },
          proTip: { type: Type.STRING, description: "One short, practical delivery tip" },
        },
        required: ["question", "suggestedAnswer", "whyItWorks", "proTip"],
      },
    },
    tips: {
      type: Type.OBJECT,
      description: "Practical interview tips, 5-8 one-sentence items per section.",
      properties: {
        before: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Before the interview" },
        during: { type: Type.ARRAY, items: { type: Type.STRING }, description: "During the interview" },
        after: { type: Type.ARRAY, items: { type: Type.STRING }, description: "After the interview" },
        mistakes: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Common interview mistakes to avoid" },
      },
      required: ["before", "during", "after", "mistakes"],
    },
  },
  required: ["overview", "questions", "tips"],
};
