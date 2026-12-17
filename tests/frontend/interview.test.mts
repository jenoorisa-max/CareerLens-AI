// Interview Preparation in the browser: request bodies (one for the
// questions, one for evaluating every answer), state helpers, sessionStorage
// persistence (validated on restore, never localStorage), the Dashboard
// status, and server rendering of the real page in every state (empty,
// loading, errors, questions, answers, evaluating, report, partial and
// outdated reports, cooldown, daily limit). Plus navigation integration (sidebar, Dashboard,
// Landing Page, session tab list) and the no-prerequisite rule.
// No network and no Gemini quota.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const L = await import(`${root}/src/lib/interview.ts`);
const I = await import(`${root}/src/shared/interviewInputs.ts`);
const InterviewPrep = (await import(`${root}/src/components/InterviewPrep.tsx`)).default;
const SidebarNav = (await import(`${root}/src/components/SidebarNav.tsx`)).default;
const DashboardOverview = (await import(`${root}/src/components/DashboardOverview.tsx`)).default;
const LandingPage = (await import(`${root}/src/components/LandingPage.tsx`)).default;
const { readFileSync } = await import("node:fs");
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const noop = () => {};
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

const setup = { role: "Junior Data Analyst", experienceLevel: I.INTERVIEW_LEVELS[1], interviewType: "Mixed", focus: "" };
const question = (n: number, category = n % 2 ? "Technical" : "Behavioral") =>
  ({ id: `q${n}`, question: `Question ${n} about dashboards?`, category, whatTheyAssess: `Assess ${n}`, answerTip: `Tip ${n}` });
const result = { role: "Junior Data Analyst", interviewType: "Mixed", overview: "Prepare two project stories.", questions: [1, 2, 3, 4, 5, 6].map((n) => question(n)) };
const feedback = {
  overallFeedback: "A relevant start; add the result.", strengths: ["Relevant example"], improvements: ["State the result"], missingPoints: ["Outcome"],
  communication: "Clear but short.", suggestions: ["Use a situation, action, result structure"],
  rubric: [{ criterion: "Relevance to the question", rating: "Strong", comment: "On topic." }, { criterion: "Examples and evidence", rating: "Needs work", comment: "No result." }],
  improvedAnswer: "In my project, I [your role] ... As a result, [outcome].",
};
const ANSWER = "In my final-year project I built a sales dashboard with two classmates.";
const ANSWER3 = "I would check for duplicates and missing values, then validate the totals.";
const evaluation = (ids: string[]) => ({ summary: "A solid start; add results.", priorities: ["End each story with a result"], evaluations: ids.map((questionId) => ({ questionId, ...feedback })) });

console.log("--- request bodies");
check("questions request: mode + the validated setup", JSON.stringify(L.questionsRequest(setup)) === JSON.stringify({ mode: "questions", details: setup }), null);
let session = L.newSession(setup, result);
check("a new question set starts with no answers and no report", Object.keys(session.answers).length === 0 && session.report === null, session);
session = L.withAnswer(L.withAnswer(L.withAnswer(session, "q1", `  ${ANSWER}  `), "q2", "   "), "q3", ANSWER3);
const ev = L.evaluationRequest(session);
check("evaluation request: ONE body with every answered question (trimmed), in order; empty answers skipped; no focus",
  ev.mode === "evaluate" && ev.details.items.map((i: any) => i.id).join() === "q1,q3" && ev.details.items[0].answer === ANSWER &&
  ev.details.items[0].question === "Question 1 about dashboards?" && ev.details.items[0].category === "Technical" && ev.details.role === setup.role && !("focus" in ev.details), ev);
check("the server accepts both request bodies (same shared validation)", I.validateInterviewSetup(L.questionsRequest(setup).details).ok && I.validateEvaluationInput(ev.details).ok, null);
check("one request key for questions, one for the whole evaluation", L.INTERVIEW_QUESTIONS_KEY !== L.INTERVIEW_EVALUATE_KEY && L.INTERVIEW_EVALUATE_KEY === "interview-evaluate", null);
check("answers check: nothing answered -> message, nothing sent", (() => { const c = L.checkAnswersForEvaluation(L.newSession(setup, result)); return !c.ok && c.error === I.EVALUATION_MESSAGES.noAnswers; })(), null);
check("answers check: a too-short answer is flagged on its question", (() => { const c = L.checkAnswersForEvaluation(L.withAnswer(session, "q5", "Short.")); return !c.ok && /at least 20 characters/.test(c.questionErrors.q5) && !c.questionErrors.q1; })(), null);
check("answers check: total size limit", (() => { let t = L.newSession(setup, result); for (const n of [1, 2, 3, 4, 5]) t = L.withAnswer(t, `q${n}`, "a".repeat(2500)); const c = L.checkAnswersForEvaluation(t); return !c.ok && c.error === I.EVALUATION_MESSAGES.tooLong; })(), null);
check("answers check: partial answers are fine (unanswered ones skipped)", (() => { const c = L.checkAnswersForEvaluation(session); return c.ok && c.items.length === 2; })(), null);

console.log("--- state helpers");
const snapshot = { ...session.answers };
check("before the first report: evaluation offered", L.needsEvaluation(session) && L.answeredCount(session) === 2 && L.evaluatedCount(session) === 0, null);
session = L.withReport(session, snapshot, evaluation(["q1", "q3", "q4"]) as any);
check("report stored with the exact answers it evaluated (skipped ones as empty)", session.report.answers.q1.trim() === ANSWER && session.report.answers.q2.trim() === "" && session.report.answers.q6 === "", session.report.answers);
check("report keeps feedback only for answered questions (an id that was not answered is ignored)", Object.keys(session.report.feedback).join() === "q1,q3", Object.keys(session.report.feedback));
check("report summary and priorities kept", session.report.summary === "A solid start; add results." && session.report.priorities[0] === "End each story with a result", null);
check("up-to-date report: evaluation not offered again (no wasted request)", !L.needsEvaluation(session) && L.evaluatedCount(session) === 2, null);
check("whitespace-only edits do not make the report outdated", !L.needsEvaluation(L.withAnswer(session, "q1", `${ANSWER}   `)), null);
check("editing an evaluated answer marks it changed and offers evaluation", L.answerChangedSinceReport(L.withAnswer(session, "q1", ANSWER + " We won."), "q1") && L.needsEvaluation(L.withAnswer(session, "q1", ANSWER + " We won.")), null);
check("answering a skipped question also offers evaluation", L.needsEvaluation(L.withAnswer(session, "q6", ANSWER)), null);
const partial = L.withReport(L.newSession(setup, result), { q1: ANSWER, q3: ANSWER3 }, evaluation(["q1"]) as any);
check("an answer missing from the reply is 'not evaluated' and evaluation stays available", L.answerNotEvaluated(partial, "q3") && !L.answerNotEvaluated(partial, "q2") && L.needsEvaluation({ ...partial, answers: { q1: ANSWER, q3: ANSWER3 } }), null);
check("answers are capped at the answer limit", L.withAnswer(session, "q2", "x".repeat(9000)).answers.q2.length === I.INTERVIEW_LIMITS.answer, null);
const draft = { ...L.EMPTY_INTERVIEW_DRAFT, ...setup };
check("questions match the form they were made from", L.setupMatchesDraft(setup, draft) && L.setupMatchesDraft(setup, { ...draft, role: " junior data  analyst " }), null);
check("changing role, level, type or focus makes the questions stale",
  !L.setupMatchesDraft(setup, { ...draft, role: "UX Designer" }) && !L.setupMatchesDraft(setup, { ...draft, experienceLevel: "" }) &&
  !L.setupMatchesDraft(setup, { ...draft, interviewType: "Technical" }) && !L.setupMatchesDraft(setup, { ...draft, focus: "SQL" }), null);
const prefilled = L.draftWithRole(draft, `  ${"R".repeat(200)}  `, 'Career Finder match "Data Analyst"');
check("Career Finder prefill: role only (trimmed to the limit), source noted, other fields kept",
  prefilled.role.length === I.INTERVIEW_LIMITS.role && prefilled.source === 'Career Finder match "Data Analyst"' && prefilled.interviewType === "Mixed", prefilled);
check("Dashboard status: none without questions", L.interviewStatus(L.INITIAL_INTERVIEW) === undefined, null);
check("Dashboard status: questions ready, then the report",
  L.interviewStatus({ draft, session: L.newSession(setup, result) }) === "6 questions ready · Junior Data Analyst" &&
  L.interviewStatus({ draft, session }) === "Report ready: 2/6 answers evaluated · Junior Data Analyst", L.interviewStatus({ draft, session }));

console.log("--- persistence (sessionStorage only, validated on restore)");
{
  const store = new Map<string, string>();
  (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  const state = { draft: { ...draft, focus: "SQL" }, session };
  L.saveInterview(state, 1000);
  const raw = JSON.parse(store.get(L.INTERVIEW_STORAGE_KEY)!);
  check("saved under its own key with a version", raw.version === 1 && raw.savedAt === 1000 && L.INTERVIEW_STORAGE_KEY === "careerlens:interview:v1", raw.version);
  const back = L.loadInterview();
  check("restored exactly (draft, questions, answers, feedback)", JSON.stringify(back) === JSON.stringify(state), back);
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify({ ...raw, version: 2 }));
  check("unknown version: dropped and removed", L.loadInterview() === L.INITIAL_INTERVIEW && !store.has(L.INTERVIEW_STORAGE_KEY), null);
  store.set(L.INTERVIEW_STORAGE_KEY, "{not json");
  check("corrupt JSON: starts fresh", L.loadInterview() === L.INITIAL_INTERVIEW, null);
  const tampered = { ...raw, draft: { role: 5, experienceLevel: "Wizard", interviewType: "Coding", focus: "f".repeat(5000) },
    session: { ...raw.session, answers: { q1: ANSWER, q99: "x", q2: 7 }, report: { ...raw.session.report, summary: 5, answers: { ...raw.session.report.answers, q2: "", q99: "x" },
      feedback: { q1: { ...feedback, rubric: "bad" }, q2: feedback, q3: feedback, q99: feedback } },
      result: { ...raw.session.result, questions: [...raw.session.result.questions, { id: "zz", question: "<script>", category: "x", whatTheyAssess: "", answerTip: "" }] } } };
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify(tampered));
  const t = L.loadInterview();
  check("tampered draft: invalid values replaced by safe defaults", t.draft.role === "" && t.draft.experienceLevel === "" && t.draft.interviewType === "Mixed" && t.draft.focus.length === I.INTERVIEW_LIMITS.focus, t.draft);
  check("tampered session: question ids re-assigned, at most 6 questions kept", t.session?.result.questions.length === 6 && t.session.result.questions.every((x: any, i: number) => x.id === `q${i + 1}`), t.session?.result.questions.map((x: any) => x.id));
  check("tampered session: unknown or non-text answers dropped; invalid feedback, feedback for unanswered or unknown questions dropped, valid kept",
    JSON.stringify(Object.keys(t.session?.answers ?? {})) === '["q1"]' && !t.session?.report?.feedback.q1 && !t.session?.report?.feedback.q2 &&
    Boolean(t.session?.report?.feedback.q3) && !("q99" in (t.session?.report?.feedback ?? {})) && t.session?.report?.summary === "", t.session?.report);
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify({ ...raw, session: { ...raw.session, report: { ...raw.session.report, feedback: { q1: { ...feedback, rubric: "bad" } } } } }));
  check("a report without any usable feedback is dropped (questions and answers kept)", (() => { const x = L.loadInterview(); return x.session?.report === null && x.session.answers.q1.trim() === ANSWER; })(), null);
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify({ ...raw, session: { ...raw.session, report: undefined, reviews: { q1: { answer: ANSWER, feedback } } } }));
  check("older per-answer reviews are ignored safely (no report, nothing breaks)", (() => { const x = L.loadInterview(); return x.session?.report === null && x.session.result.questions.length === 6; })(), null);
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify({ ...raw, session: { ...raw.session, setup: { ...setup, role: "" } } }));
  check("session with an invalid setup is dropped (the draft is kept)", L.loadInterview().session === null && L.loadInterview().draft.focus === "SQL", null);
  L.saveInterview(L.INITIAL_INTERVIEW);
  check("an empty tool leaves nothing in storage", !store.has(L.INTERVIEW_STORAGE_KEY), [...store.keys()]);
  delete (globalThis as any).sessionStorage;
  check("storage unavailable: loads a fresh state and saving does not throw", (() => { L.saveInterview({ draft, session }); return L.loadInterview() === L.INITIAL_INTERVIEW; })(), null);
  const src = read("src/lib/interview.ts");
  check("never uses localStorage", !/localStorage/.test(src) && !/localStorage/.test(read("src/components/InterviewPrep.tsx")), null);
}

console.log("--- rendering: the page in each state");
const render = (p: object = {}) => renderToStaticMarkup(React.createElement(InterviewPrep, {
  state: L.INITIAL_INTERVIEW, onDraftChange: noop, isGenerating: false, generateError: null, cooldownSeconds: 0, onGenerate: noop, onClear: noop,
  careers: [], onUseCareer: noop, onAnswerChange: noop, isEvaluating: false, evaluateError: null, onEvaluate: noop, ...p,
}));
const empty = render();
check("empty: title, form fields, type choice and empty state", empty.includes("Practice Interviews with AI Feedback") && empty.includes('id="iv-role"') &&
  empty.includes('id="iv-level"') && empty.includes('id="iv-focus"') && I.INTERVIEW_TYPES.every((t: string) => text(empty).includes(t)) && empty.includes('data-testid="iv-empty"'), null);
check("empty: Generate questions enabled; Clear all disabled (nothing to clear)", /<button type="submit"(?![^>]*disabled)[^>]*>.*Generate questions/.test(empty) && /disabled=""[^>]*data-testid="iv-clear"/.test(empty), null);
check("empty: experience level optional with 'Not specified'; Mixed selected by default", empty.includes(">Not specified</option>") && /id="iv-type-Mixed"[^>]*checked=""|checked=""[^>]*id="iv-type-Mixed"/.test(empty), null);
check("interview type is a labelled radio group (fieldset + legend)", /<fieldset[^>]*>\s*<legend[^>]*>Interview type<\/legend>/.test(empty) && (empty.match(/type="radio"/g) ?? []).length === 3, null);
check("Gemini disclosure and privacy note shown", text(empty).includes("reviewed by Google Gemini") && empty.includes('data-testid="iv-privacy-note"') && /full name, contact details/.test(empty), null);
check("no question list, no Evaluate button and no replace warning without questions", !empty.includes('data-testid="iv-questions"') && !empty.includes("iv-evaluate") && !empty.includes("iv-replace-note"), null);
const withCareers = render({ careers: [{ title: "Data Analyst" }, { title: "UX Designer" }] });
check("optional Career Finder prefill buttons, one per match", withCareers.includes('data-testid="iv-prefill"') && text(withCareers).includes("Use “Data Analyst”") && text(withCareers).includes("Use “UX Designer”"), null);
check("prefill note when the role came from another tool", text(render({ state: { draft: { ...draft, source: 'Career Finder match "Data Analyst"' }, session: null } })).includes('Prefilled from Career Finder match "Data Analyst"'), null);

const loading = render({ isGenerating: true, state: { draft, session: null } });
check("generating: status with loading bar, button busy, form disabled, no empty state", loading.includes('aria-busy="true"') && loading.includes("cl-loading-bar") &&
  text(loading).includes("Preparing interview questions for Junior Data Analyst") && /<button type="submit" disabled=""/.test(loading) && /id="iv-role"[^>]*disabled=""|disabled=""[^>]*id="iv-role"/.test(loading) && !loading.includes("iv-empty"), null);

const err = render({ state: { draft, session: null }, generateError: { message: "Something went wrong while processing your request. Please try again shortly.", daily: false }, cooldownSeconds: 12 });
check("generate error: alert with the server message, details kept, countdown on the button", /role="alert"[^>]*data-testid="iv-generate-error"/.test(err) &&
  text(err).includes("Something went wrong while processing") && text(err).includes("Your details are kept. You can try again in 12s.") && text(err).includes("Try again in 12s"), text(err).slice(-400));
const daily = render({ state: { draft, session: null }, generateError: { message: "Our free AI capacity has reached its limit for today.", daily: true }, cooldownSeconds: 10 });
check("daily limit: button says so and the message explains when to retry", text(daily).includes("Daily AI limit reached") && text(daily).includes("as soon as the daily limit resets"), null);

const fresh = L.newSession(setup, result);
const withQuestions = render({ state: { draft, session: fresh } });
const qText = text(withQuestions);
check("questions: all 6 listed in an ordered list with number, category and heading", (withQuestions.match(/data-question="q\d"/g) ?? []).length === 6 && /<ol\b/.test(withQuestions) &&
  qText.includes("Question 1") && qText.includes("Question 6") && /<h3 id="iv-q-q1"[^>]*>Question 1 about dashboards\?<\/h3>/.test(withQuestions), null);
check("questions: details badges, overview and progress (0 of 6 answered)", qText.includes("Prepare two project stories.") && withQuestions.includes('data-testid="iv-progress"') && qText.includes("0 of 6 answered"), null);
check("questions: what they assess and a tip in a native disclosure", (withQuestions.match(/<details\b/g) ?? []).length === 6 && qText.includes("Assessing: Assess 1") && qText.includes("Tip: Tip 1"), null);
check("questions: a labelled answer box per question with a character count", (withQuestions.match(/<textarea id="iv-answer-q\d"/g) ?? []).length === 6 &&
  /<label for="iv-answer-q1"[^>]*>Your answer<\/label>/.test(withQuestions) && withQuestions.includes('id="iv-count-q1"') && qText.includes("0/3,000"), null);
check("questions: no per-question AI buttons; one Evaluate My Interview button; replace warning on Generate",
  !/data-testid="iv-feedback-q\d"/.test(withQuestions) && (withQuestions.match(/data-testid="iv-evaluate"/g) ?? []).length === 1 && qText.includes("Evaluate My Interview") &&
  qText.includes("Generate new questions") && withQuestions.includes('id="iv-replace-note"') && /aria-describedby="iv-replace-note"/.test(withQuestions), null);
check("questions: Evaluate enabled before the first report; says unanswered questions are skipped", /<button id="iv-evaluate-btn" type="button"(?![^>]*disabled)/.test(withQuestions) &&
  qText.includes("unanswered questions are skipped"), null);
check("questions: no report yet", !withQuestions.includes('data-testid="iv-report"'), null);
check("questions: no stale note while the form matches", !withQuestions.includes("iv-stale-note"), null);
check("questions: stale note after the form changes", render({ state: { draft: { ...draft, role: "UX Designer" }, session: fresh } }).includes('data-testid="iv-stale-note"'), null);

const answered = L.withAnswer(L.withAnswer(fresh, "q1", ANSWER), "q3", ANSWER3);
check("progress counts answered questions", text(render({ state: { draft, session: answered } })).includes("2 of 6 answered"), null);
const evaluating = render({ state: { draft, session: answered }, isEvaluating: true });
check("evaluating: status with the number of answers, every answer box read-only, Evaluate busy",
  text(evaluating).includes("Evaluating your interview (2 answers)...") && (evaluating.match(/<textarea id="iv-answer-q\d"[^>]*disabled=""/g) ?? []).length === 6 &&
  /<button id="iv-evaluate-btn"[^>]*disabled=""/.test(evaluating) && text(evaluating).includes("Evaluating..."), null);
check("evaluating: Generate and Clear disabled (no set replaced mid-evaluation)", /<button type="submit" disabled=""/.test(evaluating) && /disabled=""[^>]*data-testid="iv-clear"/.test(evaluating), null);

const reported = L.withReport(answered, { ...answered.answers }, evaluation(["q1", "q3"]) as any);
const reportHtml = render({ state: { draft, session: reported } });
const rText = text(reportHtml);
check("report: heading (focusable), count, summary and priorities", reportHtml.includes('data-testid="iv-report"') && /<h2 id="iv-report-title" tabindex="-1"/.test(reportHtml) &&
  rText.includes("2 of 6 answers evaluated") && rText.includes("A solid start; add results.") && rText.includes("Focus on next") && rText.includes("End each story with a result"), null);
check("report: every feedback section for each evaluated answer", (reportHtml.match(/data-testid="interview-feedback"/g) ?? []).length === 2 && ["How your answer measures up", "Strengths", "Areas to improve",
  "Missing points", "Practical suggestions", "Communication and clarity", "A stronger sample answer"].every((h) => rText.includes(h)), null);
check("report: the evaluated answer is shown with its feedback", rText.includes("Your answer, as evaluated") && rText.includes(ANSWER3), null);
check("report: rubric ratings shown as text with their reasons (no numeric score)", rText.includes("Relevance to the question Strong") && rText.includes("Examples and evidence Needs work") &&
  rText.includes("No result.") && !/\b\d{1,3}\s*(%|\/\s*(10|100))/.test(rText.slice(rText.indexOf("Interview report"))), null);
check("report: sample answer comes with a reminder to use real experience", rText.includes("replace anything in [brackets] with your real experience"), null);
check("report: unanswered questions listed as skipped, with no feedback invented", ["q2", "q4", "q5", "q6"].every((id) => reportHtml.includes(`data-testid="iv-skipped-${id}"`)) &&
  rText.includes("No feedback is given for questions without an answer"), null);
check("report up to date: Evaluate disabled with the reason; answered questions marked evaluated", /<button id="iv-evaluate-btn"[^>]*disabled=""/.test(reportHtml) && rText.includes("Your report below is up to date") &&
  reportHtml.includes('data-testid="iv-evaluated-q1"') && !reportHtml.includes("iv-report-outdated"), null);
const edited = render({ state: { draft, session: L.withAnswer(reported, "q1", ANSWER + " We won.") } });
check("answer edited after the report: marked on the question and in the report; Re-evaluate enabled",
  edited.includes('data-testid="iv-changed-q1"') && edited.includes('data-testid="iv-outdated-q1"') && edited.includes('data-testid="iv-report-outdated"') &&
  /<button id="iv-evaluate-btn" type="button"(?![^>]*disabled)/.test(edited) && text(edited).includes("Re-evaluate My Interview"), null);
const lateAnswer = render({ state: { draft, session: L.withAnswer(reported, "q2", ANSWER) } });
check("a question answered after the report says it is not included yet", lateAnswer.includes('data-testid="iv-new-answer-q2"') && !lateAnswer.includes('data-testid="iv-skipped-q2"'), null);
const partialView = render({ state: { draft, session: L.withReport(answered, { ...answered.answers }, evaluation(["q1"]) as any) } });
check("partial report: the answer without feedback says so and Re-evaluate stays available", partialView.includes('data-testid="iv-not-evaluated-q3"') &&
  /<button id="iv-evaluate-btn" type="button"(?![^>]*disabled)/.test(partialView) && text(partialView).includes("1 of 6 answers evaluated"), null);
const noStrengths = render({ state: { draft, session: L.withReport(answered, { ...answered.answers }, { ...evaluation([]), evaluations: [{ questionId: "q1", ...feedback, strengths: [] }] } as any) } });
check("no strengths: says so honestly instead of inventing any", text(noStrengths).includes("No clear strengths yet"), null);

const evErr = render({ state: { draft, session: answered }, evaluateError: { message: "We're experiencing high AI traffic right now.", daily: false }, cooldownSeconds: 9 });
check("evaluate error: alert with the message, answers kept, countdown", /role="alert"[^>]*data-testid="iv-evaluate-error"/.test(evErr) && text(evErr).includes("Your interview wasn't evaluated.") &&
  text(evErr).includes("Your answers are kept. You can try again in 9s.") && evErr.includes(ANSWER), null);
check("cooldown: both AI buttons disabled", /<button type="submit" disabled=""/.test(evErr) && /<button id="iv-evaluate-btn"[^>]*disabled=""/.test(evErr) && text(evErr).includes("Try again in 9s"), null);
const evDaily = render({ state: { draft, session: answered }, evaluateError: { message: "Our free AI capacity has reached its limit for today.", daily: true }, cooldownSeconds: 9 });
check("daily limit on evaluation: both buttons say so; answers kept until it resets", (text(evDaily).match(/Daily AI limit reached/g) ?? []).length === 2 &&
  text(evDaily).includes("evaluate them as soon as the daily limit resets"), null);
check("headings in order: page h1, sections h2, questions h3, feedback sections h4", /<h1\b/.test(reportHtml) && /<h2 id="iv-questions-title"/.test(reportHtml) &&
  /<h3 id="iv-r-q1"/.test(reportHtml) && /<h4 id="iv-fb-q1-rubric"/.test(reportHtml) && !/<h5\b/.test(reportHtml), null);
check("live region announces the questions, then the report", /aria-live="polite"[^>]*>Your interview report is ready: 2 of 6 answers evaluated.</.test(reportHtml) &&
  /aria-live="polite"[^>]*>6 interview questions for Junior Data Analyst are ready.</.test(withQuestions), null);
const reviewed = reportHtml;
const fbErr = evErr + evDaily;

console.log("--- the page never sends a request by itself");
const pageSrc = read("src/components/InterviewPrep.tsx");
check("component has no fetch, effects or timers (requests only from the two buttons, via App)", !/fetch\(|useEffect|setTimeout|setInterval|postJSON/.test(pageSrc), null);
check("typing an answer only updates state, never sends a request", /onChange=\{\(e\) => \{[\s\S]*?onAnswerChange\(q\.id, e\.target\.value\);\s*\}\}/.test(pageSrc), null);
const app = read("src/App.tsx");
// Test Yourself sends two kinds of request (questions, evaluation); Get Suggestions
// sends one (the whole guide). All three go through the shared coordinator.
check("App sends exactly three kinds of interview request (2 Test Yourself + 1 Get Suggestions), all through the shared coordinator (cooldown, no duplicates)",
  /runShared<InterviewQuestionSet>\(INTERVIEW_QUESTIONS_KEY, \(\) =>\s*postJSON<InterviewQuestionSet>\("\/api\/interview", questionsRequest\(setup\)/.test(app) &&
  /runShared<InterviewEvaluation>\(INTERVIEW_EVALUATE_KEY, \(\) =>\s*postJSON<InterviewEvaluation>\("\/api\/interview", body/.test(app) &&
  /runShared<InterviewGuide>\(INTERVIEW_GUIDE_KEY, \(\) =>\s*postJSON<InterviewGuide>\("\/api\/interview", guideRequest\(setup\)/.test(app) &&
  (app.match(/"\/api\/interview"/g) ?? []).length === 3 &&
  !/INTERVIEW_FEEDBACK_KEY|feedbackRequest/.test(app), null);
check("a second Evaluate while one is pending is ignored", /if \(!session \|\| requests\.isSharedPending\(INTERVIEW_EVALUATE_KEY\)\) return;/.test(app), null);
check("opening the tab only shows it (handleTabChange unchanged: no request)", /const handleTabChange = \(tab: ActiveTab\) => \{\s*setErrorMessage\(null\);\s*setActiveTab\(tab\);\s*\};/.test(app), null);
check("the report is only applied to the question set it was requested for, with the answers as sent", /s\.session\.result === session\.result/.test(app) && /withReport\(s\.session, snapshot, result\.data\)/.test(app), null);

console.log("--- navigation and integration");
const sidebar = renderToStaticMarkup(React.createElement(SidebarNav, { activeTab: "interview", onSelectTab: noop, pageTitle: "Interview Preparation", profile: null, hasCareers: false,
  selectedCareer: null, hasSkillGap: false, hasRoadmap: false, onReset: noop }));
check("sidebar: Interview Preparation listed last, marked as the current page", /Interview Preparation[\s\S]*Practice questions &amp; feedback/.test(sidebar) &&
  (sidebar.match(/aria-current="page"[\s\S]*?<\/button>/)?.[0] ?? "").includes("Interview Preparation") && text(sidebar).indexOf("CV Workspace") < text(sidebar).indexOf("Interview Preparation"), null);
check("sidebar: status only when questions exist (optional prop, default off)",
  !text(sidebar).includes("(Ready)") && text(renderToStaticMarkup(React.createElement(SidebarNav, { activeTab: "dashboard", onSelectTab: noop, pageTitle: "D", profile: null, hasCareers: false,
    selectedCareer: null, hasSkillGap: false, hasRoadmap: false, hasInterview: true, onReset: noop }))).includes("(Ready)"), null);
const opened: string[] = [];
const dash = renderToStaticMarkup(React.createElement(DashboardOverview, { profile: null, careerResults: null, selectedCareer: null, skillGapsByCareer: {}, roadmapsByCareer: {},
  completedStages: {}, pending: { careers: false, skillGap: false, roadmap: false }, cooldownSeconds: 0, onOpenFeature: (t: string) => opened.push(t), onSkillGap: noop, onRoadmap: noop,
  toolStatus: { interview: "6 questions ready · Junior Data Analyst" } }));
check("Dashboard: Interview Preparation card with its action and real status", /data-tool="interview"/.test(dash) && text(dash).includes("Practice interviews") && text(dash).includes("6 questions ready · Junior Data Analyst"), null);
const landing = renderToStaticMarkup(React.createElement(LandingPage, { onGetStarted: noop, onOpenFeature: noop }));
check("Landing Page: Interview Preparation feature card that opens the tool", landing.includes('aria-label="Open Interview Preparation"') && text(landing).includes("Five tools"), null);
check("session restore accepts the Interview tab", /const TABS: ActiveTab\[\] = \[[^\]]*"interview"/.test(read("src/lib/session.ts")), null);
check("page title in the top bar", /activeTab === "interview"\s*\?\s*"Interview Preparation"/.test(app), null);

console.log("--- no prerequisite or locked wording");
const PROHIBITED = /\bun-?lock|\blocked\b|complete (your )?(student )?(profile|career finder|assessment)|career finder first|start with career finder|(requires?|needs?|required) (a |an |the |your )?(career finder|assessment|student profile)|before you can (use|open|access|analy|build|generate)|\bstep [23]\b/i;
for (const [name, html] of [["empty page", empty], ["with questions", withQuestions], ["with feedback", reviewed], ["errors", err + daily + fbErr]] as const) {
  check(`${name}: no prerequisite wording`, !PROHIBITED.test(text(html)), text(html).match(PROHIBITED)?.[0]);
}
const literals = [...pageSrc.matchAll(/"([^"\n]{12,})"|>([^<>{}\n]{12,})</g)].map((m) => m[1] ?? m[2]);
check("every UI string in the page source is free of prerequisite wording", literals.every((l) => !PROHIBITED.test(l)), literals.filter((l) => PROHIBITED.test(l)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
