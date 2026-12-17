// Real-browser check of Interview Preparation: opening it never sends an AI
// request (sidebar, Dashboard card, Landing Page, mobile menu); form
// validation; generating questions (loading state, duplicate clicks); answer
// validation; feedback (one review at a time, outdated feedback after edits);
// refresh restore from sessionStorage only; busy-model and daily-quota errors
// with the shared cooldown; Clear all; mobile layout. Run with MOCK_DELAY_MS so
// loading states are observable. Gemini is mocked (tests/browser/mock-server.mts);
// every API request is counted.
const APP = "http://localhost:3123/#/app";
const page = (await (await fetch("http://127.0.0.1:9333/json/list")).json()).find((t: any) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map<number, (m: any) => void>(); const api: string[] = []; const errors: string[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/")) api.push(new URL(m.params.request.url).pathname);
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
const stored = () => js(`sessionStorage.getItem('careerlens:interview:v1') ?? ''`);
const disabled = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.disabled === true`);
const submit = `document.querySelector('#iv-role').closest('form').querySelector('button[type=submit]')`;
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
const choose = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
async function reload() {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('#app-page-title')`, 30000, "reload");
}
const questionsReady = `document.querySelectorAll('[data-question]').length === 6 && !document.querySelector('[aria-busy="true"]')`;
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
const ANSWER = "In my capstone project I built a React dashboard with two classmates and handled the charts.";

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
try {
  await viewport(1280, 900);
  await send("Page.navigate", { url: APP });
  await waitFor(`!!document.querySelector('#student-name')`, 60000, "app");
  await js(`sessionStorage.clear()`); await reload();

  console.log("--- opening the tool sends no AI request");
  await nav("Interview Preparation");
  check("sidebar opens Interview Preparation with its own form and empty state", (await title()) === "Interview Preparation" && (await has("#iv-role")) && (await has('[data-testid="iv-empty"]')), await title());
  check("no request was sent by opening it", api.filter((p) => p !== "/api/health").length === 0, api);
  check("Mixed is selected by default; experience level optional", (await js(`document.querySelector('#iv-type-Mixed').checked`)) && (await js(`document.querySelector('#iv-level').value`)) === "", null);

  console.log("--- form validation (no request)");
  await js(`${submit}.click()`); await sleep(200);
  check("empty role: message on the field, focus moved there, no request",
    (await text("Please enter the job role you are preparing for.")) && (await js(`document.activeElement?.id`)) === "iv-role" &&
    (await js(`document.querySelector('#iv-role').getAttribute('aria-invalid')`)) === "true" && count("/api/interview") === 0, null);

  console.log("--- generating questions");
  await type("#iv-role", "Frontend Developer");
  await choose("#iv-level", "Entry level or graduate");
  await js(`document.querySelector('#iv-type-Technical').click()`); await sleep(100);
  check("typing clears the error; the draft is saved in this tab", !(await text("Please enter the job role")) && (await stored()).includes("Frontend Developer"), null);
  await js(`${submit}.click(); ${submit}.click();`); await sleep(150);
  check("loading: status shown, Generate busy, form disabled", (await has('[aria-busy="true"]')) && (await text("Preparing interview questions for Frontend Developer")) &&
    (await disabled("#iv-role")) && (await js(`${submit}.disabled`)), null);
  await waitFor(questionsReady, 15000, "questions");
  check("double click sent exactly one request", count("/api/interview") === 1, count("/api/interview"));
  check("6 questions shown with categories, tips and answer boxes", (await js(`document.querySelectorAll('textarea[id^="iv-answer-"]').length`)) === 6 &&
    (await text("Mock question 1 for Frontend Developer?")) && (await text("Technical")) && (await js(`document.querySelectorAll('[data-question] details').length`)) === 6, null);
  check("page subtitle and sidebar status updated", (await subtitle()) === "Frontend Developer" && (await js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes('Interview Preparation')).textContent.includes('Ready')`)), await subtitle());
  check("Generate now offers new questions, with the replace warning", (await js(`${submit}.textContent.includes('Generate new questions')`)) && (await has("#iv-replace-note")), null);

  console.log("--- answering and feedback");
  await js(`document.querySelector('[data-testid="iv-feedback-q1"]').click()`); await sleep(200);
  check("empty answer: message on that answer, no request", (await text("Please write your answer before asking for feedback.")) && count("/api/interview") === 1, count("/api/interview"));
  await type("#iv-answer-q1", "Too short.");
  await js(`document.querySelector('[data-testid="iv-feedback-q1"]').click()`); await sleep(200);
  check("too-short answer: message, no request", (await text("at least 20 characters")) && count("/api/interview") === 1, null);
  await type("#iv-answer-q1", ANSWER);
  await js(`document.querySelector('[data-testid="iv-feedback-q1"]').click(); document.querySelector('[data-testid="iv-feedback-q1"]').click();`); await sleep(150);
  check("reviewing: status shown; this answer locked; other questions wait their turn",
    (await text("Reviewing your answer...")) && (await disabled("#iv-answer-q1")) && (await disabled('[data-testid="iv-feedback-q2"]')) && (await text("Another answer is being reviewed")), null);
  await waitFor(`!!document.querySelector('[data-testid="interview-feedback"]') && !document.querySelector('#iv-answer-q1').disabled`, 15000, "feedback");
  check("one feedback request despite the double click", count("/api/interview") === 2, count("/api/interview"));
  check("feedback shows every section and the rubric ratings in words", (await text("How your answer measures up")) && (await text("Areas to improve")) && (await text("Missing points")) &&
    (await text("Communication and clarity")) && (await text("A stronger sample answer")) && (await text("Needs work")) && (await text("1 of 6 answers reviewed")), null);
  check("feedback up to date: Get feedback disabled until the answer changes", (await disabled('[data-testid="iv-feedback-q1"]')) && (await text("Edit your answer to get new feedback")), null);
  await js(`(() => { const el = document.querySelector('#iv-answer-q1'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); })()`);
  await send("Input.insertText", { text: " We shipped it." }); await sleep(100);
  check("editing the answer marks the feedback outdated and re-enables the button", (await has('[data-testid="iv-outdated-q1"]')) && !(await disabled('[data-testid="iv-feedback-q1"]')), null);

  console.log("--- refresh restores everything, without requests");
  const before = api.length;
  await reload();
  await nav("Interview Preparation");
  check("questions, the edited answer and its feedback restored", (await js(`document.querySelectorAll('[data-question]').length`)) === 6 &&
    (await js(`document.querySelector('#iv-answer-q1').value`)) === ANSWER + " We shipped it." && (await has('[data-testid="interview-feedback"]')) && (await has('[data-testid="iv-outdated-q1"]')), null);
  check("no AI request on refresh or navigation", api.slice(before).filter((p) => p !== "/api/health").length === 0, api.slice(before));
  check("kept in sessionStorage only (nothing in localStorage)", (await stored()).includes("Mock question 1") && (await js(`localStorage.length`)) === 0, null);

  console.log("--- Dashboard and Landing Page entry points");
  await nav("Dashboard");
  check("Dashboard card shows the real status", await text("1/6 answers reviewed · Frontend Developer"), null);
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
  await type("#iv-answer-q2", "MOCK_DAILY answer long enough to be reviewed by the mock.");
  await js(`document.querySelector('[data-testid="iv-feedback-q2"]').click()`);
  await waitFor(`!!document.querySelector('[data-testid="iv-feedback-error-q2"]')`, 15000, "daily error");
  check("daily quota: message on that question, answer kept, button says the daily limit is reached",
    (await text("Our free AI capacity has reached its limit for today")) && (await text("as soon as the daily limit resets")) &&
    (await js(`document.querySelector('[data-testid="iv-feedback-q2"]').textContent.includes('Daily AI limit reached')`)) &&
    (await js(`document.querySelector('#iv-answer-q2').value.startsWith('MOCK_DAILY')`)), null);
  check("cooldown: every AI button disabled", (await js(`${submit}.disabled`)) && (await disabled('[data-testid="iv-feedback-q3"]')), null);
  await waitFor(`!${submit}.disabled`, 20000, "cooldown end");
  await type("#iv-role", "MOCK_503 Tester");
  await js(`${submit}.click()`);
  await waitFor(`!!document.querySelector('[data-testid="iv-generate-error"]')`, 15000, "503 error");
  check("busy model: error card, details kept, countdown on the button", (await text("The questions weren't generated")) && (await text("Your details are kept")) &&
    (await js(`${submit}.textContent.includes('Try again in')`)) && (await js(`document.querySelector('#iv-role').value`)) === "MOCK_503 Tester", null);
  check("the previous questions stay (a failed request replaces nothing), shown as made for other details",
    (await js(`document.querySelectorAll('[data-question]').length`)) === 6 && (await has('[data-testid="iv-stale-note"]')), null);

  console.log("--- Clear all");
  await js(`document.querySelector('[data-testid="iv-clear"]').click()`); await sleep(300);
  check("Clear all: form, questions, answers and feedback removed (and from storage)", (await js(`document.querySelector('#iv-role').value`)) === "" &&
    !(await has("[data-question]")) && (await has('[data-testid="iv-empty"]')) && (await stored()) === "" && (await js(`document.activeElement?.id`)) === "iv-role", await stored());

  console.log("--- mobile layout");
  await viewport(390, 844, true); await sleep(300);
  await type("#iv-role", "Data Analyst");
  await waitFor(`!${submit}.disabled`, 20000, "cooldown end (mobile)");
  await js(`${submit}.click()`);
  await waitFor(questionsReady, 15000, "questions (mobile)");
  check("390px: no horizontal overflow with questions shown", await noOverflow(), null);
  await type("#iv-answer-q1", ANSWER);
  await js(`document.querySelector('[data-testid="iv-feedback-q1"]').click()`);
  await waitFor(`!!document.querySelector('[data-testid="interview-feedback"]')`, 15000, "feedback (mobile)");
  check("390px: no horizontal overflow with feedback shown", await noOverflow(), null);
  await nav("Dashboard"); await nav("Interview Preparation");
  check("mobile menu opens Interview Preparation", (await has("#iv-role")) && (await js(`document.querySelector('header')?.textContent.includes('Interview Preparation')`)), null);

  check("no console errors", errors.length === 0, errors);
} catch (e) {
  check("browser flow completed", false, (e as Error).message);
}
console.log(`\n${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail ? 1 : 0);
