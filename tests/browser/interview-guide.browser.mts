// Real-browser check of the Interview Preparation modes: the mode selection
// screen (mouse and keyboard), Get Suggestions (validation, no request while
// typing or choosing, exactly ONE request per guide, loading, 5-6 questions
// with suggested answers / why it works / pro tips, all four tip sections,
// stale note, duplicate-click protection, malformed reply, busy model, daily
// quota, Clear guide), switching modes without losing Test Yourself progress,
// refresh restore (sessionStorage only), Dashboard status, Landing Page entry,
// and the layout at 1440, 1024, 768 and 390px. Run with MOCK_DELAY_MS so the
// loading state is observable. Gemini is mocked; every API request is counted.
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
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${d !== undefined && !ok ? "  [" + JSON.stringify(d) + "]" : ""}`); };
const viewport = (w: number, h: number, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
const has = (sel: string) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
const visible = (sel: string) => js(`!!document.querySelector(${JSON.stringify(sel)})?.offsetParent`);
const text = (t: string) => js(`document.body.innerText.includes(${JSON.stringify(t)})`);
const title = () => js(`document.querySelector('#app-page-title')?.textContent`);
const focused = () => js(`document.activeElement?.id`);
const interviewCalls = () => api.filter((x) => x === "/api/interview").length;
const aiCalls = () => api.filter((p) => p !== "/api/health").length;
const storedGuide = () => js(`sessionStorage.getItem('careerlens:interview-guide:v1') ?? ''`);
const storedTest = () => js(`sessionStorage.getItem('careerlens:interview:v1') ?? ''`);
const disabled = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.disabled === true`);
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
const lastBody = () => JSON.parse(bodies[bodies.length - 1] || "{}");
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
async function key(k: string, code: string, vk: number) {
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: k, code, windowsVirtualKeyCode: vk });
  if (k === "Enter") await send("Input.dispatchKeyEvent", { type: "char", key: k, code, text: "\r", windowsVirtualKeyCode: vk });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); await sleep(150);
}
async function reload() {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('#app-page-title')`, 30000, "reload");
}
const generate = () => js(`document.querySelector('#ig-generate').click()`);
const guideReady = `document.querySelectorAll('[data-testid^="ig-question-"]').length >= 5 && !document.querySelector('[data-testid="ig-loading"]')`;
const questionCount = () => js(`document.querySelectorAll('[data-testid^="ig-question-"]').length`);
const settled = `!document.querySelector('[data-testid="ig-loading"]')`;

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
try {
  await viewport(1440, 900);
  await send("Page.navigate", { url: APP });
  await waitFor(`!!document.querySelector('#student-name')`, 60000, "app");
  await js(`sessionStorage.clear()`); await reload();

  console.log("--- mode selection screen");
  await nav("Interview Preparation");
  check("Interview Preparation opens on the mode selection screen", (await title()) === "Interview Preparation" && (await visible('[data-testid="iv-modes"]')), await title());
  check("Test Yourself card: title, description and Start Mock Interview", (await text("Test Yourself")) && (await text("Practice a real interview, answer AI-generated questions and receive personalized feedback to improve your performance.")) && (await text("Start Mock Interview")));
  check("Get Suggestions card: title, description and Explore Interview Guide", (await text("Get Suggestions")) && (await text("Explore role-specific interview questions, professionally suggested answers and expert tips to prepare with confidence.")) && (await text("Explore Interview Guide")));
  check("no mode form visible yet", !(await visible("#iv-role")) && !(await visible("#ig-role")));
  check("opening it sent no request", aiCalls() === 0, api);
  check("cards side by side at 1440px", await js(`(() => { const [a, b] = document.querySelectorAll('[data-testid^="iv-mode-card-"]'); return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2 && a.getBoundingClientRect().right <= b.getBoundingClientRect().left; })()`));
  check("no horizontal overflow at 1440px", await noOverflow());

  console.log("--- keyboard: choose Get Suggestions, switch tabs with arrow keys, go back");
  await js(`document.querySelector('#iv-mode-guide').focus()`);
  check("CTA reachable by keyboard and shows a focus ring", (await focused()) === "iv-mode-guide" && (await js(`getComputedStyle(document.activeElement).outlineStyle !== 'none' || getComputedStyle(document.activeElement).boxShadow !== 'none'`)));
  await key("Enter", "Enter", 13);
  check("Enter on Explore Interview Guide opens Get Suggestions, focus on its tab", (await visible("#ig-role")) && (await focused()) === "iv-tab-guide" && !(await visible('[data-testid="iv-modes"]')), await focused());
  check("Get Suggestions form: Beginner and Mixed selected by default, empty state", (await js(`document.querySelector('#ig-level-Beginner').checked && document.querySelector('#ig-category-Mixed').checked`)) && (await visible('[data-testid="ig-empty"]')));
  await key("ArrowLeft", "ArrowLeft", 37);
  check("ArrowLeft switches to Test Yourself (focus follows the tab)", (await visible("#iv-role")) && !(await visible("#ig-role")) && (await focused()) === "iv-tab-test", await focused());
  await key("ArrowRight", "ArrowRight", 39);
  check("ArrowRight switches back to Get Suggestions", (await visible("#ig-role")) && (await focused()) === "iv-tab-guide");
  await js(`document.querySelector('[data-testid="iv-back-to-modes"]').click()`); await sleep(250);
  check("All interview modes returns to the selection screen, focus on the card just left", (await visible('[data-testid="iv-modes"]')) && (await focused()) === "iv-mode-guide", await focused());
  check("switching modes sent no request", aiCalls() === 0, api);
  await js(`document.querySelector('#iv-mode-guide').click()`); await sleep(250);

  console.log("--- Get Suggestions: validation and no request while typing");
  await generate(); await sleep(200);
  check("empty role -> message, focus on the role, aria-invalid, no request",
    (await text("Please enter the job role you are preparing for.")) && (await focused()) === "ig-role" && (await js(`document.querySelector('#ig-role').getAttribute('aria-invalid')`)) === "true" && interviewCalls() === 0);
  await type("#ig-role", "Junior Web Developer");
  check("typing clears the message", !(await text("Please enter the job role you are preparing for.")));
  await js(`document.querySelector('#ig-level-Intermediate').click()`); await sleep(80);
  await js(`document.querySelector('#ig-category-Technical').click()`); await sleep(80);
  await type("#ig-focus", "React and REST APIs");
  check("typing and choosing options sent no request", interviewCalls() === 0, api);
  check("the draft is kept in sessionStorage (no localStorage)", (await storedGuide()).includes("Junior Web Developer") && (await js(`localStorage.length`)) === 0);

  console.log("--- one request per guide");
  await generate(); await sleep(120); await generate(); await sleep(50); await generate();
  await waitFor(`!!document.querySelector('[data-testid="ig-loading"]')`, 5000, "loading");
  check("loading: status with the role, form and button disabled", (await text("Preparing your interview guide for Junior Web Developer")) && (await disabled("#ig-role")) && (await disabled("#ig-generate")) && (await disabled("#ig-level-Advanced")));
  await waitFor(guideReady, 20000, "guide");
  check("repeated clicks sent exactly ONE request", interviewCalls() === 1, api);
  const body = lastBody();
  check("request body: mode guide with the validated details", body.mode === "guide" && body.details.role === "Junior Web Developer" && body.details.experienceLevel === "Intermediate"
    && body.details.category === "Technical" && body.details.focus === "React and REST APIs", body);
  check("6 questions shown", (await questionCount()) === 6);
  check("every question has a suggested answer, why it works and a pro tip", await js(`[1,2,3,4,5,6].every(n => ['answer','why','tip'].every(p => document.querySelector('[data-testid="ig-' + p + '-g' + n + '"]')?.textContent.length > 5))`));
  check("placeholders highlighted in suggested answers", await js(`[...document.querySelectorAll('[data-testid^="ig-answer-"] mark')].some(m => m.textContent === '[your university project]')`));
  check("Interview Success Tips with all four sections", (await text("Interview Success Tips")) && (await js(`['before','during','after','mistakes'].every(s => document.querySelector('[data-testid="ig-tips-' + s + '"] li'))`))
    && (await text("Before the Interview")) && (await text("During the Interview")) && (await text("After the Interview")) && (await text("Common Interview Mistakes to Avoid")));
  check("focus moved to the guide title", (await focused()) === "ig-result-title", await focused());
  check("page subtitle shows the role", await js(`document.querySelector('#app-page-title')?.nextElementSibling?.textContent === 'Junior Web Developer'`));
  check("no horizontal overflow with a guide at 1440px", await noOverflow());

  console.log("--- stale note (no automatic request)");
  await js(`document.querySelector('#ig-category-HR').click()`); await sleep(150);
  check("changing the category shows a stale note, keeps the guide, sends nothing", (await visible('[data-testid="ig-stale-note"]')) && (await questionCount()) === 6 && interviewCalls() === 1);
  await js(`document.querySelector('#ig-category-Technical').click()`); await sleep(150);
  check("changing it back removes the note", !(await has('[data-testid="ig-stale-note"]')));

  console.log("--- switching modes keeps Test Yourself progress");
  await js(`document.querySelector('#iv-tab-test').click()`); await sleep(250);
  await type("#iv-role", "Data Analyst");
  await js(`document.querySelector('#iv-role').closest('form').querySelector('button[type=submit]').click()`);
  await waitFor(`document.querySelectorAll('[data-question]').length === 6 && !document.querySelector('[aria-busy="true"]')`, 20000, "questions");
  await type("#iv-answer-q1", "In my final-year project I cleaned a sales dataset in Python and built a dashboard.");
  check("Test Yourself still works: questions generated with one request (2 interview requests so far)", interviewCalls() === 2, api);
  await js(`document.querySelector('#iv-tab-guide').click()`); await sleep(250);
  check("Get Suggestions guide still there", (await questionCount()) === 6 && (await js(`document.querySelector('#ig-role').value`)) === "Junior Web Developer");
  await js(`document.querySelector('#iv-tab-test').click()`); await sleep(250);
  check("Test Yourself questions and answer kept", (await js(`document.querySelectorAll('[data-question]').length`)) === 6
    && (await js(`document.querySelector('#iv-answer-q1').value`)).startsWith("In my final-year project"));
  await js(`document.querySelector('[data-testid="iv-back-to-modes"]').click()`); await sleep(250);
  check("selection cards show each mode's progress", (await visible('[data-testid="iv-mode-status-test"]')) && (await text("6 questions ready · Data Analyst"))
    && (await text("Interview guide ready: 6 questions · Junior Web Developer")) && (await text("Continue: Explore Interview Guide")));
  check("no request from switching", interviewCalls() === 2, api);

  console.log("--- refresh restores the open mode and the guide (no request)");
  await js(`document.querySelector('#iv-mode-guide').click()`); await sleep(250);
  const before = api.length;
  await reload(); await nav("Interview Preparation");
  check("after a refresh: Get Suggestions open with the guide and the form", (await visible("#ig-role")) && (await questionCount()) === 6 && (await js(`document.querySelector('#ig-level-Intermediate').checked`)));
  check("Test Yourself answers also restored", (await storedTest()).includes("final-year project"));
  check("restoring sent no AI request", api.slice(before).filter((p) => p !== "/api/health").length === 0, api.slice(before));

  console.log("--- Dashboard and Landing Page");
  await nav("Dashboard");
  check("Dashboard Interview card shows progress", await text("6 questions ready · Data Analyst"));
  const b2 = api.length;
  await send("Page.navigate", { url: "http://localhost:3123/" });
  await waitFor(`!!document.querySelector('[aria-label="Open Interview Preparation"]')`, 10000, "landing");
  await js(`document.querySelector('[aria-label="Open Interview Preparation"]').click()`); await sleep(500);
  check("Landing Page card opens Interview Preparation (last mode) without a request", (await title()) === "Interview Preparation" && (await visible("#ig-role")) && api.slice(b2).filter((p) => p !== "/api/health").length === 0, api.slice(b2));

  console.log("--- 5-question guide, malformed reply, busy model, daily quota");
  await type("#ig-role", "MOCK_FIVE Designer"); await generate();
  await waitFor(guideReady, 20000, "five");
  check("a 5-question guide renders all 5 with every part", (await questionCount()) === 5 && (await js(`document.querySelectorAll('[data-testid^="ig-tip-g"]').length`)) === 5);
  const callsBefore = interviewCalls();
  await type("#ig-role", "MOCK_MALFORMED Role"); await generate();
  await waitFor(`!!document.querySelector('[data-testid="ig-error"]')`, 30000, "malformed");
  check("malformed AI reply -> one request from the page, safe message, details and previous guide kept",
    interviewCalls() === callsBefore + 1 && (await text("Something went wrong while processing your request. Please try again shortly.")) && (await js(`document.querySelector('#ig-role').value`)) === "MOCK_MALFORMED Role"
    && (await questionCount()) === 5 && (await text("Your previous guide is still shown below.")), api.slice(-3));
  await type("#ig-role", "MOCK_503 Role"); await generate();
  await waitFor(`document.querySelector('#ig-generate').textContent.includes('Try again in')`, 30000, "503");
  check("busy model -> safe error, shared cooldown on the button", (await visible('[data-testid="ig-error"]')) && (await text("Something went wrong while processing your request")) && (await js(`document.querySelector('#ig-generate').textContent.includes('Try again in')`)) && (await disabled("#ig-generate")));
  await js(`document.querySelector('#iv-tab-test').click()`); await sleep(200);
  check("the cooldown is shared with Test Yourself", await js(`document.querySelector('#iv-role').closest('form').querySelector('button[type=submit]').textContent.includes('Try again in')`));
  await js(`document.querySelector('#iv-tab-guide').click()`); await sleep(200);
  await waitFor(`!document.querySelector('#ig-generate').disabled`, 25000, "cooldown end");
  await type("#ig-role", "MOCK_DAILY Role"); await generate();
  await waitFor(`!!document.querySelector('[data-testid="ig-error"]') && document.body.innerText.includes('limit for today')`, 30000, "daily");
  check("daily quota -> clear message and 'Daily AI limit reached'", (await text("as soon as the daily limit resets")) && (await js(`document.querySelector('#ig-generate').textContent.includes('Daily AI limit reached')`)));
  await waitFor(`!document.querySelector('#ig-generate').disabled`, 25000, "cooldown end 2");

  console.log("--- Clear guide (Test Yourself unaffected)");
  await js(`document.querySelector('[data-testid="ig-clear"]').click()`); await sleep(250);
  check("Clear guide empties the form and the guide, focus on the role", (await js(`document.querySelector('#ig-role').value`)) === "" && (await questionCount()) === 0
    && (await visible('[data-testid="ig-empty"]')) && (await focused()) === "ig-role");
  check("Test Yourself progress untouched", (await storedTest()).includes("final-year project") && (await js(`document.querySelectorAll('[data-question]').length`)) === 6);
  check("the open mode is still remembered (nothing else in the guide entry)", JSON.parse((await storedGuide()) || "{}").view === "guide" && !(await storedGuide()).includes("MOCK_FIVE"));

  console.log("--- responsive layout: 1024, 768, 390");
  await type("#ig-role", "Junior Web Developer"); await generate(); await waitFor(guideReady, 20000, "guide again");
  for (const [w, h] of [[1024, 768], [768, 1024], [390, 844]] as const) {
    await viewport(w, h, w < 768); await sleep(300);
    check(`guide page fits at ${w}px (no horizontal overflow)`, await noOverflow(), await js(`document.documentElement.scrollWidth`));
    check(`tip sections ${w >= 768 ? "in two columns" : "stacked"} at ${w}px`, await js(`(() => { const a = document.querySelector('[data-testid="ig-tips-before"]').getBoundingClientRect(), b = document.querySelector('[data-testid="ig-tips-during"]').getBoundingClientRect(); return ${w >= 768 ? "Math.abs(a.top - b.top) < 2" : "b.top >= a.bottom"}; })()`));
  }
  check("390px: mode tabs fill the width and stay tappable (>= 40px tall)", await js(`(() => { const t = document.querySelector('[role="tablist"][aria-label="Interview modes"]').getBoundingClientRect(); const b = document.querySelector('#iv-tab-guide').getBoundingClientRect(); return t.width > 300 && b.height >= 40; })()`));
  check("390px: category options stack in one column", await js(`(() => { const a = document.querySelector('label[for="ig-category-Technical"]').getBoundingClientRect(), b = document.querySelector('label[for="ig-category-HR"]').getBoundingClientRect(); return b.top >= a.bottom; })()`));
  await js(`document.querySelector('[data-testid="iv-back-to-modes"]').click()`); await sleep(300);
  check("390px: selection cards stack in one column and fit", (await noOverflow()) && (await js(`(() => { const [a, b] = document.querySelectorAll('[data-testid^="iv-mode-card-"]'); return b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom; })()`)));
  await viewport(768, 1024, false); await sleep(300);
  check("768px: selection cards side by side and fit", (await noOverflow()) && (await js(`(() => { const [a, b] = document.querySelectorAll('[data-testid^="iv-mode-card-"]'); return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2; })()`)));
  await viewport(1024, 768, false); await sleep(300);
  check("1024px: selection screen fits", await noOverflow());
  await viewport(390, 844, true); await sleep(300);
  await nav("Dashboard"); await nav("Interview Preparation");
  check("mobile menu opens Interview Preparation on the selection screen it was left on", await visible('[data-testid="iv-modes"]'));

  check("no console errors or exceptions", errors.length === 0, errors);
} catch (e) {
  check("browser check completed", false, (e as Error).message);
}
console.log(`\n${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail ? 1 : 0);
