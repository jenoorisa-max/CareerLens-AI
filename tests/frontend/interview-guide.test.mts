// Interview Preparation modes in the browser: the mode selection screen
// (Test Yourself / Get Suggestions), switching modes without losing progress,
// the Get Suggestions page in every state (empty, loading, error, daily limit,
// stale, a full guide with 5-6 questions and all four tip sections), its
// sessionStorage persistence (validated on restore, never localStorage), the
// single guide request, and the Dashboard / sidebar integration.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const L = await import(`${root}/src/lib/interviewGuide.ts`);
const G = await import(`${root}/src/shared/interviewGuide.ts`);
const IL = await import(`${root}/src/lib/interview.ts`);
const InterviewModes = (await import(`${root}/src/components/InterviewModes.tsx`)).default;
const { INTERVIEW_MODES } = await import(`${root}/src/components/InterviewModes.tsx`);
const InterviewGuide = (await import(`${root}/src/components/InterviewGuide.tsx`)).default;
const DashboardOverview = (await import(`${root}/src/components/DashboardOverview.tsx`)).default;
const { readFileSync } = await import("node:fs");

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const noop = () => {};
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

const setup = { role: "Junior Web Developer", experienceLevel: "Beginner", category: "Mixed", focus: "" };
const gq = (n: number) => ({ id: `g${n}`, question: `Question ${n} about web pages?`, suggestedAnswer: `I would measure first. In [your project] I improved load time ${n}.`,
  whyItWorks: `Why ${n}: a clear method.`, proTip: `Tip ${n}: name a tool.` });
const TIPS = { before: ["Research the company."], during: ["Make eye contact."], after: ["Send a thank-you email."], mistakes: ["Rambling answers."] };
const guide = (n = 6) => ({ role: "Junior Web Developer", overview: "Expect HTML and teamwork questions.", questions: Array.from({ length: n }, (_, i) => gq(i + 1)), tips: TIPS });
const state = (patch: Record<string, unknown> = {}) => ({ ...L.INITIAL_GUIDE, view: "guide", draft: { ...setup }, result: { setup, guide: guide() }, ...patch });
const page = (props: Record<string, unknown> = {}) => renderToStaticMarkup(React.createElement(InterviewGuide, {
  state: state(), onDraftChange: noop, isLoading: false, error: null, cooldownSeconds: 0, onGenerate: noop, onClear: noop, careers: [], ...props }));
const modes = (props: Record<string, unknown> = {}) => renderToStaticMarkup(React.createElement(InterviewModes, {
  view: "choose", onViewChange: noop, status: {}, test: React.createElement("div", { id: "test-mode" }, "TEST MODE"), guide: React.createElement("div", { id: "guide-mode" }, "GUIDE MODE"), ...props }));

console.log("--- mode selection screen");
let html = modes();
const t = text(html);
check("two cards with the required titles", (html.match(/data-testid="iv-mode-card-/g) ?? []).length === 2 && /Test Yourself/.test(t) && /Get Suggestions/.test(t), t);
check("Test Yourself: required description and CTA",
  t.includes("Practice a real interview, answer AI-generated questions and receive personalized feedback to improve your performance.") && /id="iv-mode-test"[^>]*>[\s\S]*?Start Mock Interview/.test(html));
check("Get Suggestions: required description and CTA",
  t.includes("Explore role-specific interview questions, professionally suggested answers and expert tips to prepare with confidence.") && /id="iv-mode-guide"[^>]*>[\s\S]*?Explore Interview Guide/.test(html));
check("selection screen has one h1 and an h2 per card", (html.match(/<h1/g) ?? []).length === 1 && (html.match(/<h2/g) ?? []).length === 2);
check("CTAs are real buttons (keyboard focusable), with icons hidden from screen readers", (html.match(/<button type="button" id="iv-mode-/g) ?? []).length === 2 && !/<svg(?![^>]*aria-hidden)/.test(html));
check("both mode pages stay mounted but hidden on the selection screen (progress and local state kept)",
  /id="iv-panel-test"[^>]*hidden=""[^>]*>[\s\S]*TEST MODE/.test(html) && /id="iv-panel-guide"[^>]*hidden=""[^>]*>[\s\S]*GUIDE MODE/.test(html));
check("no mode bar on the selection screen", !html.includes('data-testid="iv-mode-bar"'));
check("subtle motion classes (respecting the app's reduced-motion rules)", html.includes("animate-enter") && html.includes("cl-stagger"));
check("responsive: one column on mobile, two from md", /grid grid-cols-1 gap-5 md:grid-cols-2/.test(html));
html = modes({ status: { test: "6 questions ready · Data Analyst", guide: "Interview guide ready: 6 questions · Web Developer" } });
check("existing progress shown on each card, CTA says Continue", /data-testid="iv-mode-status-test"[\s\S]*?6 questions ready/.test(html) && /data-testid="iv-mode-status-guide"/.test(html)
  && text(html).includes("Continue: Start Mock Interview") && text(html).includes("Continue: Explore Interview Guide"));
check("modes list: test then guide", INTERVIEW_MODES.map((m: any) => m.id).join() === "test,guide");

console.log("--- inside a mode: tabs and the way back");
html = modes({ view: "test" });
check("mode bar with 'All interview modes' back button", /data-testid="iv-back-to-modes"[\s\S]*?All interview modes/.test(html));
check("tablist of the two modes, like the CV Workspace tabs", /role="tablist" aria-label="Interview modes"/.test(html) && (html.match(/role="tab"/g) ?? []).length === 2);
check("Test Yourself tab selected and focusable; the other reachable by arrow keys (roving tabindex)",
  /id="iv-tab-test" aria-selected="true" aria-controls="iv-panel-test" tabindex="0"/.test(html) && /id="iv-tab-guide" aria-selected="false" aria-controls="iv-panel-guide" tabindex="-1"/.test(html), html.slice(0, 1500));
check("only the Test Yourself panel visible", !/id="iv-panel-test"[^>]*hidden/.test(html) && /id="iv-panel-guide"[^>]*hidden/.test(html));
check("no selection cards inside a mode", !html.includes("iv-mode-card-"));
html = modes({ view: "guide" });
check("Get Suggestions view: its tab selected, its panel visible, Test Yourself kept mounted (hidden)",
  /id="iv-tab-guide" aria-selected="true"/.test(html) && !/id="iv-panel-guide"[^>]*hidden/.test(html) && /id="iv-panel-test"[^>]*hidden=""[^>]*>[\s\S]*TEST MODE/.test(html));
const modesSrc = read("src/components/InterviewModes.tsx");
check("arrow keys / Home / End switch tabs; focus follows (WAI-ARIA tabs)", /ArrowRight[\s\S]*ArrowLeft[\s\S]*Home[\s\S]*End/.test(modesSrc) && /pendingFocus\.current = `iv-tab-\$\{next\}`/.test(modesSrc));
check("going back focuses the card of the mode just left; choosing a mode focuses its tab", /go\("choose", `iv-mode-\$\{view\}`\)/.test(modesSrc) && /go\(m\.id, `iv-tab-\$\{m\.id\}`\)/.test(modesSrc));
check("focus moves only after a user action (never on first load)", /const id = pendingFocus\.current;\s*if \(!id\) return;/.test(modesSrc));
check("mode switching sends no request (no fetch, postJSON or timers)", !/fetch\(|postJSON|setTimeout|setInterval|runShared/.test(modesSrc));

console.log("--- Get Suggestions page: empty, loading, errors");
html = page({ state: { ...L.INITIAL_GUIDE, view: "guide" } });
check("empty state: form with role, three levels, four categories and focus", html.includes('id="ig-role"') && G.GUIDE_LEVELS.every((l: string) => html.includes(`id="ig-level-${l}"`))
  && G.GUIDE_CATEGORIES.every((c: string) => html.includes(`id="ig-category-${c}"`)) && html.includes('id="ig-focus"'));
check("defaults: Beginner and Mixed selected", /id="ig-level-Beginner"[^>]*checked=""/.test(html) && /id="ig-category-Mixed"[^>]*checked=""/.test(html));
check("empty state message, submit says Explore Interview Guide", html.includes('data-testid="ig-empty"') && /id="ig-generate"[\s\S]*?Explore Interview Guide/.test(html));
check("radio groups are fieldsets with legends; inputs labelled", (html.match(/<fieldset/g) ?? []).length === 2 && /<legend[^>]*>Experience level/.test(html) && /<legend[^>]*>Question category/.test(html) && /<label for="ig-role"/.test(html));
check("input limits match the server", /id="ig-role"[^>]*maxLength="150"/i.test(html) && /id="ig-focus"[^>]*maxLength="1000"/i.test(html));
check("nothing to clear on an empty form", /data-testid="ig-clear"[^>]*disabled=""|disabled=""[^>]*data-testid="ig-clear"/.test(html));
html = page({ isLoading: true, state: { ...state(), result: null } });
check("loading: status message with the role, inputs and button disabled", html.includes('data-testid="ig-loading"') && html.includes('role="status"') && text(html).includes("Preparing your interview guide for Junior Web Developer")
  && /id="ig-role"[^>]*disabled=""/.test(html) && /id="ig-generate"[^>]*disabled=""/.test(html) && text(html).includes("Preparing guide..."));
check("loading hides the previous guide", !page({ isLoading: true }).includes('data-testid="ig-result"'));
html = page({ state: { ...state(), result: null }, error: { message: "We're experiencing high AI traffic right now. Please wait a moment and try again.", daily: false }, cooldownSeconds: 12 });
check("error: alert with the safe message, details kept, cooldown shown on the button", /role="alert"[^>]*data-testid="ig-error"/.test(html) && text(html).includes("high AI traffic")
  && text(html).includes("Your details are kept. You can try again in 12s") && text(html).includes("Try again in 12s"));
html = page({ error: { message: "Our free AI capacity has reached its limit for today.", daily: true }, cooldownSeconds: 10 });
check("daily limit: button says so, message explains, previous guide still shown", text(html).includes("Daily AI limit reached") && text(html).includes("as soon as the daily limit resets")
  && text(html).includes("Your previous guide is still shown below") && html.includes('data-testid="ig-result"'));

console.log("--- Get Suggestions page: the guide");
html = page();
check("guide title (focus target) and badges", /id="ig-result-title" tabindex="-1"/.test(html) && text(html).includes("Suggested answers for Junior Web Developer") && /data-testid="ig-count"[^>]*>6 questions/.test(html));
check("6 questions rendered in order", [1, 2, 3, 4, 5, 6].every((n) => html.includes(`data-testid="ig-question-g${n}"`)) && html.indexOf("ig-question-g1") < html.indexOf("ig-question-g6"));
check("each question: suggested answer, why this answer works, pro tip", [1, 2, 3, 4, 5, 6].every((n) => html.includes(`data-testid="ig-answer-g${n}"`) && html.includes(`data-testid="ig-why-g${n}"`) && html.includes(`data-testid="ig-tip-g${n}"`))
  && (text(html).match(/Suggested answer(?!s)/g) ?? []).length === 6 && (text(html).match(/Why this answer works/g) ?? []).length === 6 && (text(html).match(/Pro tip/g) ?? []).length === 6);
check("[placeholders] highlighted so the user knows what to personalise", /<mark[^>]*>\[your project\]<\/mark>/.test(html));
check("Interview Success Tips with all four sections in order",
  /id="ig-tips-title"[^>]*>Interview Success Tips/.test(html) && ["before", "during", "after", "mistakes"].every((s) => html.includes(`data-testid="ig-tips-${s}"`))
  && ["Before the Interview", "During the Interview", "After the Interview", "Common Interview Mistakes to Avoid"].every((h, i, a) => i === 0 || text(html).indexOf(a[i - 1]) < text(html).indexOf(h)));
check("tips shown", ["Research the company.", "Make eye contact.", "Send a thank-you email.", "Rambling answers."].every((tip) => text(html).includes(tip)));
check("heading order: h1, h2 sections, h3 questions/tip groups, h4 parts", (html.match(/<h1/g) ?? []).length === 1 && (html.match(/<h3/g) ?? []).length === 10 && (html.match(/<h4/g) ?? []).length === 18);
check("5 questions render too", (page({ state: state({ result: { setup, guide: guide(5) } }) }).match(/data-testid="ig-question-g/g) ?? []).length === 5);
check("ready announcement for screen readers", text(html).includes("Your interview guide for Junior Web Developer is ready: 6 questions with suggested answers."));
check("submit now says Prepare a new guide, with the replace note", /id="ig-generate"[\s\S]*?Prepare a new guide/.test(html) && html.includes('id="ig-replace-note"') && text(html).includes("Your mock interview is not affected"));
html = page({ state: state({ draft: { ...setup, category: "Technical" } }) });
check("changing the form after a guide shows a stale note (no automatic request)", html.includes('data-testid="ig-stale-note"') && text(html).includes("made before you changed the details above"));
check("case and spacing changes are not 'stale'", !page({ state: state({ draft: { ...setup, role: " junior web  developer " } }) }).includes("ig-stale-note"));
html = page({ careers: [{ title: "Frontend Developer" }] });
check("optional Career Finder prefill buttons (no request)", html.includes('data-testid="ig-prefill"') && text(html).includes("Use “Frontend Developer”"));
check("no Career Finder section without matches", !page().includes("ig-prefill"));

console.log("--- the page never sends requests itself");
const guideSrc = read("src/components/InterviewGuide.tsx");
check("no fetch, effects or timers in the page (the request is sent only by App, from the button)", !/fetch\(|useEffect|setTimeout|setInterval|postJSON|runShared/.test(guideSrc));
check("typing and choosing options only update the draft", /onChange=\{\(e\) => set\(\{ role: e\.target\.value \}\)\}/.test(guideSrc) && /onChange=\{\(\) => onPick\(o\)\}/.test(guideSrc) && /onChange=\{\(e\) => set\(\{ focus: e\.target\.value \}\)\}/.test(guideSrc));
check("submit validates with the shared rules first and ignores a second submit while loading",
  /if \(isLoading\) return;\s*const checked = validateGuideSetup\(draft\);/.test(guideSrc) && /onGenerate\(checked\.value\)/.test(guideSrc));
check("invalid fields are focused and marked aria-invalid", /document\.getElementById\(id\)\?\.focus\(\)/.test(guideSrc) && /aria-invalid=\{errorField === "ig-role"\}/.test(guideSrc));

console.log("--- request body and state helpers");
check("guide request: mode 'guide' + the validated setup", JSON.stringify(L.guideRequest(setup)) === JSON.stringify({ mode: "guide", details: setup }));
check("the server accepts the request body (same shared validation)", G.validateGuideSetup(L.guideRequest(setup).details).ok);
check("its own request key (independent of Test Yourself's two)", L.INTERVIEW_GUIDE_KEY === "interview-guide" && ![IL.INTERVIEW_QUESTIONS_KEY, IL.INTERVIEW_EVALUATE_KEY].includes(L.INTERVIEW_GUIDE_KEY));
check("stale detection: role, level, category, focus", L.guideMatchesDraft(setup, setup) && !L.guideMatchesDraft(setup, { ...setup, role: "UX Designer" })
  && !L.guideMatchesDraft(setup, { ...setup, experienceLevel: "Advanced" }) && !L.guideMatchesDraft(setup, { ...setup, category: "HR" }) && !L.guideMatchesDraft(setup, { ...setup, focus: "React" }));
check("status: none without a guide, then the count and role", L.guideStatus(L.INITIAL_GUIDE) === undefined && L.guideStatus(state()) === "Interview guide ready: 6 questions · Junior Web Developer");
check("starts on the selection screen with an empty draft", L.INITIAL_GUIDE.view === "choose" && L.INITIAL_GUIDE.result === null && L.EMPTY_GUIDE_DRAFT.experienceLevel === "Beginner" && L.EMPTY_GUIDE_DRAFT.category === "Mixed");

console.log("--- persistence (sessionStorage only, validated on restore)");
{
  const store = new Map<string, string>();
  (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  L.saveGuideState(state(), 1000);
  const saved = JSON.parse(store.get(L.GUIDE_STORAGE_KEY)!);
  check("saved under its own key with a version", L.GUIDE_STORAGE_KEY === "careerlens:interview-guide:v1" && saved.version === 1 && saved.view === "guide");
  check("separate from Test Yourself's key", L.GUIDE_STORAGE_KEY !== IL.INTERVIEW_STORAGE_KEY);
  const restored = L.loadGuideState();
  check("restores the open mode, the draft and the guide after a refresh", restored.view === "guide" && restored.draft.role === "Junior Web Developer" && restored.result?.guide.questions.length === 6, restored);
  L.saveGuideState({ ...L.INITIAL_GUIDE, view: "test" });
  check("Test Yourself as the open mode is remembered too", L.loadGuideState().view === "test");
  L.saveGuideState(L.INITIAL_GUIDE);
  check("nothing to keep -> nothing in storage", !store.has(L.GUIDE_STORAGE_KEY));
  store.set(L.GUIDE_STORAGE_KEY, "{not json");
  check("corrupt JSON -> fresh state (the save on mount then replaces the entry)", L.loadGuideState() === L.INITIAL_GUIDE && (L.saveGuideState(L.INITIAL_GUIDE), !store.has(L.GUIDE_STORAGE_KEY)));
  store.set(L.GUIDE_STORAGE_KEY, JSON.stringify({ version: 2, savedAt: 1, view: "guide" }));
  check("other version -> fresh state", L.loadGuideState() === L.INITIAL_GUIDE);
  store.set(L.GUIDE_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: 1, view: "admin", draft: { role: 5, experienceLevel: "Expert", category: "X", focus: "f".repeat(5000) },
    result: { setup, guide: { ...guide(), questions: guide(3).questions } } }));
  const t2 = L.loadGuideState();
  check("tampered entry: unknown view -> selection screen; bad draft values -> defaults; too-few-question guide dropped",
    t2.view === "choose" && t2.draft.role === "" && t2.draft.experienceLevel === "Beginner" && t2.draft.category === "Mixed" && t2.draft.focus.length === 1000 && t2.result === null, t2);
  store.set(L.GUIDE_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: 1, view: "guide", draft: setup, result: { setup: { ...setup, category: "Hacker" }, guide: guide() } }));
  check("a guide with an invalid setup is dropped", L.loadGuideState().result === null);
  store.set(L.GUIDE_STORAGE_KEY, JSON.stringify({ version: 1, savedAt: 1, view: "guide", draft: setup, result: { setup, guide: { ...guide(), questions: [...guide().questions, gq(7), gq(8)].map((q) => ({ ...q, suggestedAnswer: q.suggestedAnswer + "x".repeat(4000) })) } } }));
  const t3 = L.loadGuideState().result!;
  check("a restored guide is re-cleaned like server output (max 6 questions, clipped)", t3.guide.questions.length === 6 && t3.guide.questions[0].suggestedAnswer.length === G.GUIDE_RESULT_LIMITS.suggestedAnswer);
  delete (globalThis as any).sessionStorage;
  check("storage unavailable: fresh state and saving does not throw", (() => { L.saveGuideState(state()); return L.loadGuideState() === L.INITIAL_GUIDE; })());
}
const libSrc = read("src/lib/interviewGuide.ts");
check("sessionStorage only, never localStorage", !/localStorage/.test(libSrc + guideSrc + modesSrc) && /sessionStorage\.setItem\(GUIDE_STORAGE_KEY/.test(libSrc));

console.log("--- App integration");
const app = read("src/App.tsx");
check("one guide request, through the shared coordinator (global cooldown, no duplicates)", (app.match(/guideRequest\(/g) ?? []).length === 1 && /runShared<InterviewGuide>\(INTERVIEW_GUIDE_KEY/.test(app));
check("a second click while the guide is loading is ignored", /const runInterviewGuide = \(setup: GuideSetup\) => \{\s*if \(requests\.isSharedPending\(INTERVIEW_GUIDE_KEY\)\) return;/.test(app));
check("the reply is shape-checked before it is shown; failures keep the details and show the error", /result\.ok && checkInterviewGuideShape\(result\.data\) === null/.test(app) && /setGuideError\(\{ message, daily: !result\.ok && result\.code === "daily_quota" \}\)/.test(app));
check("focus moves to the new guide", /setFocusTarget\("ig-result-title"\)/.test(app));
check("Clear guide keeps the open mode and never touches Test Yourself", /const clearInterviewGuide = \(\) => \{\s*setGuideError\(null\);\s*setInterviewGuide\(\(s\) => \(\{ \.\.\.s, draft: EMPTY_GUIDE_DRAFT, result: null \}\)\);\s*\};/.test(app));
check("guide state saved on change (sessionStorage), loaded once", /useState<GuideState>\(loadGuideState\)/.test(app) && /useEffect\(\(\) => saveGuideState\(interviewGuide\), \[interviewGuide\]\)/.test(app));
check("switching modes only changes the view", /onViewChange=\{\(view\) => setInterviewGuide\(\(s\) => \(\{ \.\.\.s, view \}\)\)\}/.test(app));
check("Test Yourself is the unchanged InterviewPrep, with all its existing props", /test=\{\s*<InterviewPrep\s+state=\{interview\}[\s\S]*?onEvaluate=\{runInterviewEvaluation\}\s*\/>\s*\}/.test(app));
check("Dashboard status: Test Yourself progress first, else the guide", /interview: interviewStatus\(interview\) \?\? guideStatus\(interviewGuide\)/.test(app));
check("sidebar shows Ready when either mode has results", /hasInterview=\{Boolean\(interview\.session \|\| interviewGuide\.result\)\}/.test(app));
check("navigation still sends nothing (handleTabChange unchanged)", /const handleTabChange = \(tab: ActiveTab\) => \{\s*setErrorMessage\(null\);\s*setActiveTab\(tab\);\s*\};/.test(app));
const dash = renderToStaticMarkup(React.createElement(DashboardOverview, { profile: null, careerResults: null, pending: {}, cooldownSeconds: 0, onOpenFeature: noop, onSkillGap: noop, onRoadmap: noop,
  toolStatus: { interview: L.guideStatus(state()) } }));
check("Dashboard Interview card shows the guide status", text(dash).includes("Interview guide ready: 6 questions · Junior Web Developer"), text(dash).slice(0, 300));

console.log("--- wording (no prerequisites, no locked steps)");
const allText = text(modes()) + text(modes({ view: "guide" })) + text(page()) + text(page({ state: { ...L.INITIAL_GUIDE } }));
check("no prerequisite or locked-step wording", !/unlock|locked|complete Career Finder first|Step [23]|requires Career Finder|before you can/i.test(allText + guideSrc + modesSrc));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
