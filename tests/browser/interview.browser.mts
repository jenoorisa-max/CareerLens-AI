// Real-browser check of Interview Preparation: opening it never sends an AI
// request (sidebar, Dashboard card, Landing Page, mobile menu); typing answers
// never sends one either; a complete interview takes exactly two requests
// (Generate questions, then Evaluate My Interview with every answer in one
// body); partial and empty answers; a partial AI reply; editing answers after
// the report (outdated states); refresh restore from sessionStorage only;
// busy-model and daily-quota errors with the shared cooldown; duplicate-click
// protection; Clear all; mobile layout; all five tools on the Landing Page.
// Run with MOCK_DELAY_MS so loading states are observable. Gemini is mocked
// (tests/browser/mock-server.mts); every API request is counted.
const APP = "http://localhost:3123/#/app";
const page = (await (await fetch("http://127.0.0.1:9333/json/list")).json()).find((t: any) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map<number, (m: any) => void>(); const api: string[] = []; const bodies: string[] = []; const errors: string[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/")) {
    api.push(new URL(m.params.request.url).pathname);
    if (m.params.request.url.includes("/api/interview")) bodies.push(m.params.request.postData ?? "");
  }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(" "));
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.text ?? "exception");
};
const send = (method: string, params: object = {}) => new Promise<any>((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e: string) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(e: string, ms: number, label: string) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return; await sleep(100); } throw new Error("timeout: " + label); }
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${d !== undefined ? "  [" + JSON.stringify(d) + "]" : ""}`); };
const viewport = (w: number, h: number, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
const has = (sel: string) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
const text = (t: string) => js(`document.body.innerText.includes(${JSON.stringify(t)})`);
const title = () => js(`document.querySelector('#app-page-title')?.textContent`);
const subtitle = () => js(`document.querySelector('#app-page-title')?.nextElementSibling?.textContent ?? null`);
const count = (p: string) => api.filter((x) => x === p).length;
const aiCalls = () => api.filter((p) => p !== "/api/health").length;
const stored = () => js(`sessionStorage.getItem('careerlens:interview:v1') ?? ''`);
const disabled = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.disabled === true`);
const submit = `document.querySelector('#iv-role').closest('form').querySelector('button[type=submit]')`;
const EVAL = '[data-testid="iv-evaluate"]';
const nav = async (t: string) => {
  const desktop = await js(`!!document.querySelector('aside nav')?.offsetParent`);
  if (!desktop) { await js(`document.querySelector('[aria-controls="app-mobile-drawer"]').click()`); await sleep(250); }
  await js(`[...document.querySelectorAll(${JSON.stringify(desktop ? "aside nav button" : "#app-mobile-drawer button")})].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
  await sleep(300);
};
async function type(sel: string, v: string) {
  await js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.focus(); el.select?.(); })()`);
  await send("Input.insertText", { text: v }); await sleep(60);
}
async function clearField(sel: string) {
  await js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.focus(); el.select(); })()`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 }); await sleep(60);
}
const choose = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
async function reload() {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('#app-page-title')`, 30000, "reload");
}
const questionsReady = `document.querySelectorAll('[data-question]').length === 6 && !document.querySelector('[aria-busy="true"]')`;
const reportReady = `!!document.querySelector('[data-testid="iv-report"]') && !document.querySelector('#iv-answer-q1').disabled`;
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
const answer = (n: number) => `Answer ${n}: in my capstone project I built a React dashboard with two classmates and handled the charts.`;
const lastBody = () => JSON.parse(bodies[bodies.length - 1] || "{}");

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
try {
  console.log("--- Landing Page shows all five tools consistently");
  await viewport(1440, 900);
  await send("Page.navigate", { url: "http://localhost:3123/" });
  await waitFor(`!!document.querySelector('#features')`, 60000, "landing");
  const tools = ["Career Finder", "Skill Gap", "Roadmap", "CV Workspace", "Interview"];
  check("hero example preview: one tile per tool (5), in one row at 1440px",
    await js(`(() => { const tiles = [...document.querySelectorAll('#home .cl-badge')].filter(b => b.closest('[aria-hidden="true"]'));
      const names = tiles.map(b => b.textContent.trim()); const tops = new Set(tiles.map(b => Math.round(b.closest('.rounded-control').getBoundingClientRect().top)));
      return names.join('|') === ${JSON.stringify(tools.join("|"))} && tops.size === 1; })()`),
    await js(`[...document.querySelectorAll('#home .cl-badge')].map(b => b.textContent.trim())`));
  check("feature cards: 5, one per tool, each with its own button", (await js(`document.querySelectorAll('#features [aria-label^="Open "]').length`)) === 5 && (await has('[aria-label="Open Interview Preparation"]')), null);
  check("how it works: 5 steps in one row at 1440px, the last about interviews",
    await js(`(() => { const s = [...document.querySelectorAll('#how-it-works ol > li')]; return s.length === 5 && new Set(s.map(li => Math.round(li.getBoundingClientRect().top))).size === 1 && s[4].textContent.includes('Practice for your interviews'); })()`), null);
  check("Landing Page fits without horizontal overflow at 1440px", await noOverflow(), null);
  for (const [w, h] of [[1024, 800], [768, 900], [390, 844]] as const) {
    await viewport(w, h, w < 768); await sleep(250);
    check(`Landing Page with five tools fits at ${w}px`, await noOverflow(), null);
  }
  check("viewing the Landing Page sent no AI request", aiCalls() === 0, api);

  await viewport(1280, 900);
  await send("Page.navigate", { url: APP });
  await waitFor(`!!document.querySelector('#student-name')`, 60000, "app");
  await js(`sessionStorage.clear()`); await reload();

  console.log("--- opening the tool sends no AI request");
  await nav("Interview Preparation");
  // Interview Preparation opens on the mode selection screen; this file tests
  // the Test Yourself mode (Get Suggestions: interview-guide.browser.mts).
  check("Interview Preparation opens on the mode selection screen", (await has('[data-testid="iv-modes"]')) && (await text("Start Mock Interview")) && (await text("Explore Interview Guide")), null);
  await js(`document.querySelector('#iv-mode-test').click()`); await sleep(250);
  check("sidebar opens Interview Preparation with its own form and empty state", (await title()) === "Interview Preparation" && (await js(`!!document.querySelector('#iv-role')?.offsetParent`)) && (await has('[data-testid="iv-empty"]')), await title());
  check("no request was sent by opening it", aiCalls() === 0, api);
  check("Mixed is selected by default; experience level optional", (await js(`document.querySelector('#iv-type-Mixed').checked`)) && (await js(`document.querySelector('#iv-level').value`)) === "", null);

  console.log("--- form validation (no request)");
  await js(`${submit}.click()`); await sleep(200);
  check("empty role: message on the field, focus moved there, no request",
    (await text("Please enter the job role you are preparing for.")) && (await js(`document.activeElement?.id`)) === "iv-role" &&
    (await js(`document.querySelector('#iv-role').getAttribute('aria-invalid')`)) === "true" && count("/api/interview") === 0, null);

  console.log("--- request 1: generating questions");
  await type("#iv-role", "Frontend Developer");
  await choose("#iv-level", "Entry level or graduate");
  await js(`document.querySelector('#iv-type-Technical').click()`); await sleep(100);
  check("typing clears the error; the draft is saved in this tab", !(await text("Please enter the job role")) && (await stored()).includes("Frontend Developer"), null);
  await js(`${submit}.click(); ${submit}.click();`); await sleep(150);
  check("loading: status shown, Generate busy, form disabled", (await has('[aria-busy="true"]')) && (await text("Preparing interview questions for Frontend Developer")) &&
    (await disabled("#iv-role")) && (await js(`${submit}.disabled`)), null);
  await waitFor(questionsReady, 15000, "questions");
  check("double click sent exactly one request", count("/api/interview") === 1 && lastBody().mode === "questions", count("/api/interview"));
  check("6 questions with answer boxes and ONE Evaluate My Interview button (no per-answer AI buttons)",
    (await js(`document.querySelectorAll('textarea[id^="iv-answer-"]').length`)) === 6 && (await text("Mock question 1 for Frontend Developer?")) &&
    (await js(`document.querySelectorAll('${EVAL}').length`)) === 1 && !(await has('[data-testid^="iv-feedback-"]')) && (await text("Evaluate My Interview")), null);
  check("page subtitle and sidebar status updated", (await subtitle()) === "Frontend Developer" && (await js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes('Interview Preparation')).textContent.includes('Ready')`)), await subtitle());

  console.log("--- answering sends nothing; empty and short answers are checked locally");
  await js(`document.querySelector('${EVAL}').click()`); await sleep(200);
  check("no answers: clear message, focus on the first answer, no request", (await text("Please answer at least one question before evaluating your interview.")) &&
    (await js(`document.activeElement?.id`)) === "iv-answer-q1" && count("/api/interview") === 1, null);
  const beforeTyping = api.length;
  await type("#iv-answer-q1", answer(1));
  await type("#iv-answer-q2", "Too short.");
  await type("#iv-answer-q3", answer(3) + " MOCK_PARTIAL");
  await sleep(400);
  check("typing answers in three boxes sent zero requests", api.length === beforeTyping, api.slice(beforeTyping));
  check("answers are saved in this tab as they are typed", (await stored()).includes("Answer 1: in my capstone"), null);
  check("progress counts answered questions", await text("3 of 6 answered"), null);
  await js(`document.querySelector('${EVAL}').click()`); await sleep(200);
  check("a too-short answer: message on that question, focus moved there, no request",
    (await js(`!!document.querySelector('#iv-answer-error-q2')`)) && (await js(`document.activeElement?.id`)) === "iv-answer-q2" &&
    (await text("Some answers need a little more detail")) && count("/api/interview") === 1, null);
  await clearField("#iv-answer-q2");
  check("clearing the short answer removes its error (that question will be skipped)", !(await has("#iv-answer-error-q2")) && (await text("2 of 6 answered")), null);

  console.log("--- request 2: evaluating a partial interview (one request)");
  await js(`document.querySelector('${EVAL}').click(); document.querySelector('${EVAL}').click();`); await sleep(150);
  check("evaluating: status, every answer box read-only, Generate and Evaluate busy",
    (await text("Evaluating your interview (2 answers)...")) && (await disabled("#iv-answer-q1")) && (await disabled("#iv-answer-q6")) && (await js(`${submit}.disabled`)) && (await disabled(EVAL)), null);
  await waitFor(reportReady, 15000, "report");
  check("double click sent exactly one evaluation request", count("/api/interview") === 2, count("/api/interview"));
  const partialBody = lastBody();
  check("the request carried only the answered questions (q1, q3), never the empty ones",
    partialBody.mode === "evaluate" && partialBody.details.items.map((i: any) => i.id).join() === "q1,q3" && partialBody.details.items.every((i: any) => i.answer.length >= 20), partialBody.details?.items?.map((i: any) => i.id));
  check("report: summary, priorities, feedback for q1; focus moved to the report heading", (await text("Mock summary across 2 answers.")) && (await text("Mock priority one")) &&
    (await text("Mock overall feedback for q1")) && (await js(`document.activeElement?.id`)) === "iv-report-title", await js(`document.activeElement?.id`));
  check("partial AI reply: q3 shown as not evaluated (nothing invented); 1 of 6 evaluated", (await has('[data-testid="iv-not-evaluated-q3"]')) && !(await text("Mock overall feedback for q3")) &&
    (await text("1 of 6 answers evaluated")), null);
  check("unanswered questions listed as skipped", (await has('[data-testid="iv-skipped-q2"]')) && (await has('[data-testid="iv-skipped-q6"]')), null);
  check("feedback shows every section with rubric ratings in words", (await text("How your answer measures up")) && (await text("Areas to improve")) && (await text("Missing points")) &&
    (await text("Communication and clarity")) && (await text("A stronger sample answer")) && (await text("Needs work")), null);
  check("Re-evaluate stays available because an answer was not evaluated", !(await disabled(EVAL)) && (await text("Re-evaluate My Interview")) && (await has('[data-testid="iv-report-outdated"]')), null);

  console.log("--- editing answers, then request 3: evaluating all six together");
  await type("#iv-answer-q3", answer(3));
  check("an evaluated answer stays evaluated until edited", await has('[data-testid="iv-evaluated-q1"]'), null);
  await js(`(() => { const el = document.querySelector('#iv-answer-q1'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); })()`);
  await send("Input.insertText", { text: " We shipped it." }); await sleep(100);
  check("editing an evaluated answer marks it changed on the question and in the report", (await has('[data-testid="iv-changed-q1"]')) && (await has('[data-testid="iv-outdated-q1"]')), null);
  for (const n of [2, 4, 5, 6]) await type(`#iv-answer-q${n}`, answer(n));
  check("answers added after the report are marked as not included yet", await has('[data-testid="iv-new-answer-q2"]'), null);
  check("still no request from editing and typing", count("/api/interview") === 2, count("/api/interview"));
  await js(`document.querySelector('${EVAL}').click()`);
  await waitFor(`${reportReady} && document.body.innerText.includes('6 of 6 answers evaluated')`, 15000, "full report");
  const fullBody = lastBody();
  check("all six answers sent together in ONE request", count("/api/interview") === 3 && fullBody.details.items.map((i: any) => i.id).join() === "q1,q2,q3,q4,q5,q6" &&
    fullBody.details.items[0].answer.endsWith("We shipped it."), fullBody.details?.items?.length);
  check("full report: six feedback panels, no outdated notes, Evaluate disabled until something changes",
    (await js(`document.querySelectorAll('[data-testid="interview-feedback"]').length`)) === 6 && !(await has('[data-testid^="iv-outdated-"]')) &&
    !(await has('[data-testid="iv-report-outdated"]')) && (await disabled(EVAL)) && (await text("Your report below is up to date")), null);

  console.log("--- refresh restores everything, without requests");
  const before = api.length;
  await reload();
  await nav("Interview Preparation");
  check("questions, answers and the full report restored", (await js(`document.querySelectorAll('[data-question]').length`)) === 6 &&
    (await js(`document.querySelector('#iv-answer-q1').value`)) === answer(1) + " We shipped it." && (await js(`document.querySelectorAll('[data-testid="interview-feedback"]').length`)) === 6 &&
    (await text("6 of 6 answers evaluated")) && (await disabled(EVAL)), null);
  check("no AI request on refresh or navigation (questions are reused, nothing re-evaluated)", api.slice(before).filter((p) => p !== "/api/health").length === 0, api.slice(before));
  check("kept in sessionStorage only (nothing in localStorage)", (await stored()).includes("Mock question 1") && (await stored()).includes("Mock summary") && (await js(`localStorage.length`)) === 0, null);

  console.log("--- Dashboard and Landing Page entry points");
  await nav("Dashboard");
  check("Dashboard card shows the real status", await text("Report ready: 6/6 answers evaluated · Frontend Developer"), null);
  const b2 = api.length;
  await js(`document.querySelector('[data-tool="interview"]').click()`); await sleep(300);
  check("Dashboard card opens the tool without a request", (await title()) === "Interview Preparation" && api.length === b2, api.slice(b2));
  await js(`location.hash = ''`); await sleep(400);
  await waitFor(`!!document.querySelector('[aria-label="Open Interview Preparation"]')`, 10000, "landing");
  await js(`document.querySelector('[aria-label="Open Interview Preparation"]').click()`); await sleep(400);
  check("Landing Page card opens the tool without a request", (await title()) === "Interview Preparation" && api.slice(b2).filter((p) => p !== "/api/health").length === 0, api.slice(b2));

  console.log("--- other tools unaffected");
  await nav("Skill Gap Analyzer");
  check("Skill Gap Analyzer still opens its own form, no request", (await has("#sg-target-role")) && api.slice(b2).filter((p) => p !== "/api/health").length === 0, null);
  await nav("Interview Preparation");

  console.log("--- quota and busy-model errors (shared cooldown)");
  await type("#iv-answer-q2", "MOCK_DAILY answer long enough to be evaluated by the mock.");
  await js(`document.querySelector('${EVAL}').click()`);
  await waitFor(`!!document.querySelector('[data-testid="iv-evaluate-error"]')`, 15000, "daily error");
  check("daily quota: message, answers and the previous report kept, both buttons say the daily limit is reached",
    (await text("Our free AI capacity has reached its limit for today")) && (await text("as soon as the daily limit resets")) &&
    (await js(`document.querySelector('${EVAL}').textContent.includes('Daily AI limit reached')`)) && (await js(`${submit}.textContent.includes('Daily AI limit reached')`)) &&
    (await js(`document.querySelector('#iv-answer-q2').value.startsWith('MOCK_DAILY')`)) && (await js(`document.querySelectorAll('[data-testid="interview-feedback"]').length`)) === 6, null);
  check("cooldown: every AI button disabled", (await js(`${submit}.disabled`)) && (await disabled(EVAL)), null);
  check("the failed evaluation was a single request", count("/api/interview") === 4, count("/api/interview"));
  await waitFor(`!${submit}.disabled`, 20000, "cooldown end");
  await type("#iv-role", "MOCK_503 Tester");
  await js(`${submit}.click()`);
  await waitFor(`!!document.querySelector('[data-testid="iv-generate-error"]')`, 15000, "503 error");
  check("busy model: error card, details kept, countdown on the button", (await text("The questions weren't generated")) && (await text("Your details are kept")) &&
    (await js(`${submit}.textContent.includes('Try again in')`)) && (await js(`document.querySelector('#iv-role').value`)) === "MOCK_503 Tester", null);
  check("the previous questions and report stay (a failed request replaces nothing), shown as made for other details",
    (await js(`document.querySelectorAll('[data-question]').length`)) === 6 && (await has('[data-testid="iv-stale-note"]')) && (await has('[data-testid="iv-report"]')), null);

  console.log("--- Clear all");
  await js(`document.querySelector('[data-testid="iv-clear"]').click()`); await sleep(300);
  check("Clear all: form, questions, answers and report removed (and from storage)", (await js(`document.querySelector('#iv-role').value`)) === "" &&
    !(await has("[data-question]")) && !(await has('[data-testid="iv-report"]')) && (await has('[data-testid="iv-empty"]')) && (await stored()) === "" && (await js(`document.activeElement?.id`)) === "iv-role", await stored());

  console.log("--- mobile layout");
  await viewport(390, 844, true); await sleep(300);
  await type("#iv-role", "Data Analyst");
  await waitFor(`!${submit}.disabled`, 20000, "cooldown end (mobile)");
  await js(`${submit}.click()`);
  await waitFor(questionsReady, 15000, "questions (mobile)");
  check("390px: no horizontal overflow with questions shown", await noOverflow(), null);
  await type("#iv-answer-q1", answer(1));
  await js(`document.querySelector('${EVAL}').click()`);
  await waitFor(reportReady, 15000, "report (mobile)");
  check("390px: no horizontal overflow with the report shown", await noOverflow(), null);
  await nav("Dashboard"); await nav("Interview Preparation");
  check("mobile menu opens Interview Preparation", (await has("#iv-role")) && (await js(`document.querySelector('header')?.textContent.includes('Interview Preparation')`)), null);

  check("no console errors", errors.length === 0, errors);
} catch (e) {
  check("browser flow completed", false, (e as Error).message);
}
console.log(`\n${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail ? 1 : 0);
