// Interview Preparation in the browser: request bodies, state helpers,
// sessionStorage persistence (validated on restore, never localStorage), the
// Dashboard status, and server rendering of the real page in every state
// (empty, loading, errors, questions, answers, feedback, outdated feedback,
// cooldown, daily limit). Plus navigation integration (sidebar, Dashboard,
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

console.log("--- request bodies");
check("questions request: mode + the validated setup", JSON.stringify(L.questionsRequest(setup)) === JSON.stringify({ mode: "questions", details: setup }), null);
const fb = L.feedbackRequest(setup, question(2), ANSWER);
check("feedback request: setup, the question text and category, and the answer (no focus, no other answers)",
  fb.mode === "feedback" && fb.details.question === "Question 2 about dashboards?" && fb.details.category === "Behavioral" && fb.details.answer === ANSWER &&
  fb.details.role === setup.role && !("focus" in fb.details), fb);
check("the server accepts both request bodies (same shared validation)", I.validateInterviewSetup(L.questionsRequest(setup).details).ok && I.validateAnswerInput(fb.details).ok, null);
check("one request key for questions, one for feedback (one review at a time)", L.INTERVIEW_QUESTIONS_KEY !== L.INTERVIEW_FEEDBACK_KEY, null);

console.log("--- state helpers");
let session = L.newSession(setup, result);
check("a new question set starts with no answers and no feedback", Object.keys(session.answers).length === 0 && Object.keys(session.reviews).length === 0, session);
session = L.withAnswer(session, "q1", ANSWER);
session = L.withReview(session, "q1", ANSWER, feedback);
check("feedback stored with the answer it was given for", session.reviews.q1.answer === ANSWER && !L.reviewIsOutdated(session, "q1"), session.reviews.q1);
check("whitespace-only edits do not make feedback outdated", !L.reviewIsOutdated(L.withAnswer(session, "q1", `  ${ANSWER}  `), "q1"), null);
check("editing the answer makes its feedback outdated", L.reviewIsOutdated(L.withAnswer(session, "q1", ANSWER + " We won a prize."), "q1"), null);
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
check("Dashboard status: questions ready, then answers reviewed",
  L.interviewStatus({ draft, session: L.newSession(setup, result) }) === "6 questions ready · Junior Data Analyst" &&
  L.interviewStatus({ draft, session }) === "1/6 answers reviewed · Junior Data Analyst", L.interviewStatus({ draft, session }));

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
    session: { ...raw.session, answers: { q1: ANSWER, q99: "x", q2: 7 }, reviews: { q1: { answer: ANSWER, feedback: { ...feedback, rubric: "bad" } }, q3: { answer: "a", feedback } },
      result: { ...raw.session.result, questions: [...raw.session.result.questions, { id: "zz", question: "<script>", category: "x", whatTheyAssess: "", answerTip: "" }] } } };
  store.set(L.INTERVIEW_STORAGE_KEY, JSON.stringify(tampered));
  const t = L.loadInterview();
  check("tampered draft: invalid values replaced by safe defaults", t.draft.role === "" && t.draft.experienceLevel === "" && t.draft.interviewType === "Mixed" && t.draft.focus.length === I.INTERVIEW_LIMITS.focus, t.draft);
  check("tampered session: question ids re-assigned, at most 6 questions kept", t.session?.result.questions.length === 6 && t.session.result.questions.every((x: any, i: number) => x.id === `q${i + 1}`), t.session?.result.questions.map((x: any) => x.id));
  check("tampered session: unknown or non-text answers dropped; invalid feedback dropped, valid kept",
    JSON.stringify(Object.keys(t.session?.answers ?? {})) === '["q1"]' && !t.session?.reviews.q1 && Boolean(t.session?.reviews.q3), t.session);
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
  careers: [], onUseCareer: noop, onAnswerChange: noop, onRequestFeedback: noop, reviewingId: null, feedbackErrors: {}, ...p,
}));
const empty = render();
check("empty: title, form fields, type choice and empty state", empty.includes("Practice Interviews with AI Feedback") && empty.includes('id="iv-role"') &&
  empty.includes('id="iv-level"') && empty.includes('id="iv-focus"') && I.INTERVIEW_TYPES.every((t: string) => text(empty).includes(t)) && empty.includes('data-testid="iv-empty"'), null);
check("empty: Generate questions enabled; Clear all disabled (nothing to clear)", /<button type="submit"(?![^>]*disabled)[^>]*>.*Generate questions/.test(empty) && /disabled=""[^>]*data-testid="iv-clear"/.test(empty), null);
check("empty: experience level optional with 'Not specified'; Mixed selected by default", empty.includes(">Not specified</option>") && /id="iv-type-Mixed"[^>]*checked=""|checked=""[^>]*id="iv-type-Mixed"/.test(empty), null);
check("interview type is a labelled radio group (fieldset + legend)", /<fieldset[^>]*>\s*<legend[^>]*>Interview type<\/legend>/.test(empty) && (empty.match(/type="radio"/g) ?? []).length === 3, null);
check("Gemini disclosure and privacy note shown", text(empty).includes("reviewed by Google Gemini") && empty.includes('data-testid="iv-privacy-note"') && /full name, contact details/.test(empty), null);
check("no question list and no replace warning without questions", !empty.includes('data-testid="iv-questions"') && !empty.includes("iv-replace-note"), null);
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

const withQuestions = render({ state: { draft, session: L.newSession(setup, result) } });
const qText = text(withQuestions);
check("questions: all 6 listed in an ordered list with number, category and heading", (withQuestions.match(/data-question="q\d"/g) ?? []).length === 6 && /<ol\b/.test(withQuestions) &&
  qText.includes("Question 1") && qText.includes("Question 6") && /<h3 id="iv-q-q1"[^>]*>Question 1 about dashboards\?<\/h3>/.test(withQuestions), null);
check("questions: details badges, overview and progress (0 of 6)", qText.includes("Prepare two project stories.") && withQuestions.includes('data-testid="iv-progress"') && qText.includes("0 of 6 answers reviewed"), null);
check("questions: what they assess and a tip in a native disclosure", (withQuestions.match(/<details\b/g) ?? []).length === 6 && qText.includes("Assessing: Assess 1") && qText.includes("Tip: Tip 1"), null);
check("questions: a labelled answer box per question with a character count", (withQuestions.match(/<textarea id="iv-answer-q\d"/g) ?? []).length === 6 &&
  /<label for="iv-answer-q1"[^>]*>Your answer<\/label>/.test(withQuestions) && withQuestions.includes('id="iv-count-q1"') && qText.includes("0/3,000"), null);
check("questions: Get feedback buttons, replace warning on the Generate button", (withQuestions.match(/data-testid="iv-feedback-q\d"/g) ?? []).length === 6 &&
  qText.includes("Get feedback") && qText.includes("Generate new questions") && withQuestions.includes('id="iv-replace-note"') && /aria-describedby="iv-replace-note"/.test(withQuestions), null);
check("questions: no stale note while the form matches", !withQuestions.includes("iv-stale-note"), null);
check("questions: stale note after the form changes", render({ state: { draft: { ...draft, role: "UX Designer" }, session: L.newSession(setup, result) } }).includes('data-testid="iv-stale-note"'), null);

let s2 = L.withAnswer(L.newSession(setup, result), "q1", ANSWER);
const reviewing = render({ state: { draft, session: s2 }, reviewingId: "q1" });
check("reviewing: spinner and status on that question; its box locked; other buttons disabled with a reason",
  text(reviewing).includes("Reviewing your answer...") && /<textarea id="iv-answer-q1"[^>]*disabled=""/.test(reviewing) &&
  /disabled=""[^>]*data-testid="iv-feedback-q2"/.test(reviewing) && text(reviewing).includes("Another answer is being reviewed"), null);
check("reviewing: Generate and Clear disabled (no set replaced mid-review)", /<button type="submit" disabled=""/.test(reviewing) && /disabled=""[^>]*data-testid="iv-clear"/.test(reviewing), null);

s2 = L.withReview(s2, "q1", ANSWER, feedback);
const reviewed = render({ state: { draft, session: s2 } });
const rText = text(reviewed);
check("feedback: all sections shown", reviewed.includes('data-testid="interview-feedback"') && ["Feedback on your answer", "How your answer measures up", "Strengths", "Areas to improve",
  "Missing points", "Practical suggestions", "Communication and clarity", "A stronger sample answer"].every((h) => rText.includes(h)), null);
check("feedback: rubric ratings shown as text with their reasons (no numeric score)", rText.includes("Relevance to the question Strong") && rText.includes("Examples and evidence Needs work") &&
  rText.includes("No result.") && !/\b\d{1,3}\s*(%|\/\s*(10|100))/.test(rText.slice(rText.indexOf("Feedback on your answer"))), null);
check("feedback: sample answer comes with a reminder to use real experience", rText.includes("replace anything in [brackets] with your real experience"), null);
check("feedback: progress updated and the question marked reviewed", rText.includes("1 of 6 answers reviewed") && rText.includes("Reviewed"), null);
check("feedback up to date: button disabled with the reason", /disabled=""[^>]*data-testid="iv-feedback-q1"/.test(reviewed) && rText.includes("Edit your answer to get new feedback"), null);
const edited = render({ state: { draft, session: L.withAnswer(s2, "q1", ANSWER + " We won.") } });
check("answer edited after feedback: outdated note and Get new feedback enabled", edited.includes('data-testid="iv-outdated-q1"') &&
  /<button type="button"(?![^>]*disabled)[^>]*data-testid="iv-feedback-q1"/.test(edited) && text(edited).includes("Get new feedback"), null);
const noStrengths = render({ state: { draft, session: L.withReview(s2, "q1", ANSWER, { ...feedback, strengths: [] }) } });
check("no strengths: says so honestly instead of inventing any", text(noStrengths).includes("No clear strengths yet"), null);

const fbErr = render({ state: { draft, session: s2 }, feedbackErrors: { q2: { message: "We're experiencing high AI traffic right now.", daily: false } }, cooldownSeconds: 9 });
check("feedback error: alert on that question only, answer kept, countdown", /role="alert"[^>]*data-testid="iv-feedback-error-q2"/.test(fbErr) && !fbErr.includes("iv-feedback-error-q3") &&
  text(fbErr).includes("Your answer is kept. You can try again in 9s.") && /disabled=""[^>]*data-testid="iv-feedback-q3"/.test(fbErr), null);
check("cooldown: every AI button disabled", /<button type="submit" disabled=""/.test(fbErr) && (fbErr.match(/disabled=""[^>]*data-testid="iv-feedback-q\d"/g) ?? []).length === 6, null);
check("headings in order: page h1, sections h2, questions h3, feedback h4/h5", /<h1\b/.test(reviewed) && /<h2 id="iv-questions-title"/.test(reviewed) && /<h4 id="iv-fb-title-q1"/.test(reviewed) && /<h5\b/.test(reviewed), null);
check("live region announces results", /aria-live="polite"[^>]*>6 interview questions for Junior Data Analyst are ready. 1 reviewed.</.test(reviewed), null);

console.log("--- the page never sends a request by itself");
const pageSrc = read("src/components/InterviewPrep.tsx");
check("component has no fetch, effects or timers (requests only from the two buttons, via App)", !/fetch\(|useEffect|setTimeout|setInterval|postJSON/.test(pageSrc), null);
const app = read("src/App.tsx");
check("App sends both requests through the shared coordinator (cooldown, no duplicates)",
  /runShared<InterviewQuestionSet>\(INTERVIEW_QUESTIONS_KEY/.test(app) && /runShared<AnswerFeedback>\(INTERVIEW_FEEDBACK_KEY/.test(app) && (app.match(/"\/api\/interview"/g) ?? []).length === 2, null);
check("opening the tab only shows it (handleTabChange unchanged: no request)", /const handleTabChange = \(tab: ActiveTab\) => \{\s*setErrorMessage\(null\);\s*setActiveTab\(tab\);\s*\};/.test(app), null);
check("feedback only applied to the question set it was requested for", /s\.session\.result === session\.result/.test(app), null);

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
