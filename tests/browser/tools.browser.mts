// Real-browser check of the independent tools: the Skill Gap Analyzer and the
// Learning Roadmap used without Career Finder; the optional Skill Gap ->
// Roadmap and Career Finder -> tool prefills; result labels; clearing saved
// data; New Assessment leaving the tools alone; switching views while loading;
// 503 cooldown and daily-quota messages; responsive layouts. Run with
// MOCK_SKILLGAP=ok and MOCK_DELAY_MS so loading states are observable. Gemini
// is mocked (tests/browser/mock-server.mts); every AI request is counted.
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
const btn = (t: string) => `[...document.querySelectorAll('button')].find(b => b.offsetParent !== null && b.textContent.trim().includes(${JSON.stringify(t)}))`;
const has = (sel: string) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
const nav = async (t: string) => {
  // Sidebar on wide screens, the mobile drawer otherwise.
  const desktop = await js(`!!document.querySelector('aside nav')?.offsetParent`);
  if (!desktop) { await js(`document.querySelector('[aria-controls="app-mobile-drawer"]').click()`); await sleep(250); }
  await js(`[...document.querySelectorAll(${JSON.stringify(desktop ? "aside nav button" : "#app-mobile-drawer button")})].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
  await sleep(300);
};
const text = (t: string) => js(`document.body.innerText.includes(${JSON.stringify(t)})`);
const title = () => js(`document.querySelector('#app-page-title')?.textContent`);
const subtitle = () => js(`document.querySelector('#app-page-title')?.nextElementSibling?.textContent ?? null`);
const value = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.value`);
const count = (p: string) => api.filter((x) => x === p).length;
const stored = () => js(`sessionStorage.getItem('careerlens:tools:v1') ?? ''`);
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
async function type(sel: string, v: string) {
  await js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.focus(); el.select?.(); })()`);
  await send("Input.insertText", { text: v }); await sleep(60);
}
const choose = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const addTags = async (id: string, v: string) => { await type(`#${id}`, v); await js(`document.querySelector('#${id}').parentElement.querySelector('button').click()`); await sleep(80); };
async function reload() {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('#app-page-title')`, 30000, "reload");
}
const LEVEL = "Some basics (coursework or self-study)";
const roadmapReady = `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Mark Complete')) && !document.querySelector('[aria-busy="true"]')`;
/** No horizontal overflow, and the given elements lie fully inside the viewport. */
const fits = (sels: string[]) => js(`(() => { const w = document.documentElement.clientWidth;
  return document.documentElement.scrollWidth <= w && ${JSON.stringify(sels)}.every(s => { const el = document.querySelector(s); if (!el) return false; const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= w + 1; }); })()`);

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
try {
  await viewport(1280, 900);
  await send("Page.navigate", { url: APP });
  await waitFor(`!!document.querySelector('#student-name')`, 60000, "app");
  await js(`sessionStorage.clear()`); await reload();

  console.log("--- Skill Gap Analyzer on its own (no Career Finder)");
  await nav("Skill Gap Analyzer");
  check("own form opens; no prerequisite or locked message; no mode switch without matches",
    (await has("#sg-target-role")) && !(await text("Complete Career Finder First")) && !(await text("unlock")) && !(await text("Start from")), await title());
  await js(`${btn("Analyze skill gap")}.click()`); await sleep(200);
  check("validation: empty role -> message linked to the field, field focused, no request",
    (await text("Please enter the career or job role you are aiming for.")) && (await js(`document.activeElement?.id === 'sg-target-role' && document.querySelector('#sg-target-role').getAttribute('aria-invalid') === 'true' && document.querySelector('#sg-target-role').getAttribute('aria-describedby') === 'sg-target-role-error'`)) && count("/api/skill-gap") === 0, api);
  await type("#sg-target-role", "UX Designer");
  await js(`${btn("Analyze skill gap")}.click()`); await sleep(200);
  check("validation: no skills -> skills message, no request", (await text("Please add at least one current skill.")) && count("/api/skill-gap") === 0, api);
  await choose("#sg-level", LEVEL);
  await addTags("sg-skills", "Figma, User research");
  await type("#sg-job", "Must know prototyping.");
  await type("#sg-skills", "Sketching");
  await nav("Dashboard"); await nav("Skill Gap Analyzer");
  check("typed (not yet added) skill and the whole form survive switching pages", (await value("#sg-skills")) === "Sketching" && (await value("#sg-target-role")) === "UX Designer" && (await value("#sg-job")) === "Must know prototyping.");
  const beforeReload = api.length;
  await reload(); await nav("Skill Gap Analyzer");
  check("…and survive a REFRESH (half-typed skill saved in careerlens:tools:v1), with no request",
    (await value("#sg-skills")) === "Sketching" && (await value("#sg-target-role")) === "UX Designer" && (await value("#sg-job")) === "Must know prototyping." &&
    (await js(`JSON.parse(sessionStorage.getItem('careerlens:tools:v1')).pendingSkills.skillGap`)) === "Sketching" && api.length === beforeReload, api.slice(beforeReload));
  await js(`(() => { const b = ${btn("Analyze skill gap")}; b.click(); b.click(); })()`);
  await waitFor(`document.querySelector('[role=status]')?.innerText.includes('Analyzing your skill gap for UX Designer')`, 5000, "loading");
  check("loading: submit and clear disabled", (await js(`${btn("Analyzing...")}?.disabled === true`)) && (await js(`document.querySelector('[data-testid="sg-clear"]').disabled`)));
  await waitFor(`document.body.innerText.includes('Skills You Already Have')`, 30000, "analysis");
  check("double submit sent exactly one skill-gap request", count("/api/skill-gap") === 1, api);
  check("the typed skill was added on submit (never dropped)", (await js(`[...document.querySelectorAll('[aria-label^="Remove skill"]')].map(b => b.textContent.trim()).join()`)) === "Figma,User research,Sketching");
  check("results: readiness, missing skills, priorities, practice projects; 'have' source describes entered details",
    (await text("60%")) && (await text("Mock readiness.")) && (await text("Practice Projects")) && (await text("Mock practice project")) &&
    (await text("Based on the skills and background you entered")) && !(await text("from your profile")));
  check("page subtitle (under the title) names the role typed", (await subtitle()) === "UX Designer", await subtitle());

  console.log("--- Skill Gap -> Roadmap (prefill only), focus, goal change detaches the analysis");
  await js(`${btn("Plan a roadmap from this")}.click()`); await sleep(400);
  check("opens the Roadmap form prefilled (goal, level), analysis attached, no request",
    (await title()) === "Learning Roadmap" && (await value("#rm-goal")) === "UX Designer" && (await value("#rm-level")) === LEVEL &&
    (await has('[data-testid="rm-attached-gap"]')) && count("/api/roadmap") === 0, api);
  check("keyboard focus moves to the roadmap form heading (the clicked button is gone)", (await js(`document.activeElement?.id`)) === "rm-form-title", await js(`document.activeElement?.id`));
  check("direct heading is not 'Beginner-Friendly' (the level may be advanced)", (await text("Your Personalized Learning Plan")) && !(await text("Beginner-Friendly")));
  await type("#rm-goal", "Product Designer");
  check("typing a different goal removes the attached analysis and says why",
    !(await has('[data-testid="rm-attached-gap"]')) && (await text("was removed because you changed the goal")), null);
  await js(`${btn("Use analysis for “UX Designer”")}.click()`); await sleep(200);
  check("'Use analysis for …' re-attaches it (goal set back to the analysis role)", (await has('[data-testid="rm-attached-gap"]')) && (await value("#rm-goal")) === "UX Designer");
  await js(`${btn("Generate roadmap")}.click()`);
  await waitFor(roadmapReady, 30000, "roadmap 1");
  check("one roadmap request; the analysis was sent as context; label names goal, level and analysis",
    count("/api/roadmap") === 1 && (await text("Overview built on your skill gap analysis.")) &&
    (await js(`document.querySelector('[data-testid="rm-result-source"]').innerText`))?.includes("built using your skill gap analysis for UX Designer"), await js(`document.querySelector('[data-testid="rm-result-source"]')?.innerText`));
  await js(`${btn("Don't use it")}.click()`); await sleep(200);
  check("'Don't use it' detaches the analysis; the result is now labelled as the previous roadmap",
    !(await has('[data-testid="rm-attached-gap"]')) && (await has('[data-testid="rm-stale-note"]')));
  await js(`${btn("Generate again")}.click()`);
  await waitFor(`${roadmapReady} && document.querySelector('[data-testid="rm-result-source"]')?.innerText.includes('without a skill gap')`, 30000, "roadmap 2");
  check("after 'Don't use it' no analysis was sent; label says so; no stale note",
    count("/api/roadmap") === 2 && (await text("Overview")) && !(await text("Overview built on")) && !(await has('[data-testid="rm-stale-note"]')), api);
  await js(`${btn("Mark Complete")}.click()`); await sleep(300);
  check("stage progress updates", await text("1/4"));

  console.log("--- persistence");
  const before = api.length;
  await reload();
  await nav("Learning Roadmap");
  check("reload keeps the roadmap and progress (no request)", (await text("Roadmap for UX Designer")) && (await text("1/4")) && api.length === before, api.slice(before));
  await nav("Skill Gap Analyzer");
  check("reload keeps the skill gap form and result (no request)", (await text("Mock practice project")) && (await value("#sg-target-role")) === "UX Designer" && api.length === before, api.slice(before));

  console.log("--- Career Finder, then optional prefills and reuse");
  await nav("Career Finder");
  await js(`${btn("Try Sample Profile")}.click()`); await sleep(200);
  await js(`document.querySelector('#student-name').form.querySelector('button[type=submit]').click()`);
  await waitFor(`!!document.querySelector('[aria-label="Analyze Skill Gap for Mock Career 1"]')`, 30000, "careers");
  const afterCareers = api.length;
  await nav("Skill Gap Analyzer");
  check("with matches: 'Start from' switch offered, matches view selected", (await text("Start from")) && (await js(`${btn("Career Finder matches")}.getAttribute('aria-pressed')`)) === "true");
  await sleep(800);
  check("matches view opened from the sidebar sends no request; it offers Analyze for the selected career",
    api.length === afterCareers && (await js(`!!document.querySelector('[data-testid="sg-not-generated"] button')`)), api.slice(afterCareers));
  await js(`document.querySelector('[data-testid="sg-not-generated"] button').click()`);
  await waitFor(`!!document.querySelector('[aria-label="Re-analyze skill gap for Mock Career 1"]') && document.body.innerText.includes('Core skills for Mock Career 1')`, 30000, "matches analysis");
  check("clicking Analyze loads exactly one analysis for the selected career, without practice projects",
    api.slice(afterCareers).join() === "/api/skill-gap" && !(await text("Practice Projects")), api.slice(afterCareers));
  await js(`document.querySelector('[aria-label="Re-analyze skill gap for Mock Career 1"]').click()`);
  await waitFor(`document.querySelector('[role=status]')?.innerText.includes('Analyzing your skill gap for Mock Career 1')`, 5000, "re-analyze loading");
  check("'Start from' switch stays usable while the matches view loads", (await js(`${btn("Your own details")}.disabled`)) === false);
  await js(`${btn("Your own details")}.click()`); await sleep(200);
  check("switching to own details mid-request shows the saved form and result", (await value("#sg-target-role")) === "UX Designer" && (await text("Mock practice project")));
  await js(`${btn("Career Finder matches")}.click()`);
  await waitFor(`document.body.innerText.includes('Core skills for Mock Career 1') && !document.querySelector('[aria-busy="true"]')`, 30000, "back to matches");
  check("switching back shows the running request's result (the switch itself sends nothing)", api.slice(afterCareers).join() === "/api/skill-gap,/api/skill-gap", api.slice(afterCareers));
  await nav("Dashboard");
  check("Dashboard skill-gap card follows the view the tool opens on (matches -> Mock Career 1)",
    (await js(`document.querySelector('main [data-tool="skill-gap"]').innerText.includes('ready for Mock Career 1')`)), await js(`document.querySelector('main [data-tool="skill-gap"]').innerText`));
  await nav("Skill Gap Analyzer"); await js(`${btn("Your own details")}.click()`); await nav("Dashboard");
  check("…and to the own result when the tool opens on its own form (-> UX Designer)",
    (await js(`document.querySelector('main [data-tool="skill-gap"]').innerText.includes('ready for UX Designer')`)), await js(`document.querySelector('main [data-tool="skill-gap"]').innerText`));

  await nav("Learning Roadmap");
  await waitFor(`!document.querySelector('[aria-busy="true"]')`, 30000, "roadmap matches settle");
  if (await js(`${btn("Your own details")}?.getAttribute('aria-pressed') === 'false'`)) { await js(`${btn("Your own details")}.click()`); await sleep(200); }
  await type("#rm-context", "I study full-time.");
  await js(`${btn("Use “Mock Career 2”")}.click()`); await sleep(200);
  const ctx = await value("#rm-context");
  check("Career Finder -> Roadmap: goal set, own context kept and background added after it",
    (await value("#rm-goal")) === "Mock Career 2" && ctx.startsWith("I study full-time.") && /\n\nBackground: .+\.$/.test(ctx), ctx);
  check("the existing roadmap is labelled as the previous roadmap for its own goal", (await has('[data-testid="rm-stale-note"]')) && (await text("Previous roadmap for UX Designer")));
  const beforeReuse = count("/api/roadmap");
  await js(`${btn("Use analysis for “Mock Career 1”")}.click()`); await sleep(200);
  check("a Career Finder match's skill gap can be reused (attached, goal from it, no request)",
    (await js(`document.querySelector('[data-testid="rm-attached-gap"]')?.innerText.includes('Mock Career 1')`)) && (await value("#rm-goal")) === "Mock Career 1" && count("/api/roadmap") === beforeReuse);
  await js(`${btn("Generate again")}.click()`);
  await waitFor(`${roadmapReady} && document.querySelector('[data-testid="rm-result-source"]')?.innerText.includes('Mock Career 1')`, 30000, "roadmap from match gap");
  check("roadmap built with the reused analysis as context and labelled accordingly",
    (await text("Overview built on your skill gap analysis.")) && (await js(`document.querySelector('[data-testid="rm-result-source"]').innerText`)).includes("built using your skill gap analysis for Mock Career 1"));

  console.log("--- responsive layouts");
  for (const [w, h, mobile] of [[375, 812, true], [768, 1024, true], [1024, 800, false], [1440, 900, false]] as const) {
    await viewport(w, h, mobile); await sleep(350);
    await nav("Skill Gap Analyzer");
    const sgOk = await fits(["#sg-target-role", "#sg-level", '[data-testid="sg-clear"]', 'form button[type=submit]']);
    const sideBySide = await js(`document.querySelector('#sg-level').getBoundingClientRect().top === document.querySelector('#sg-target-role').getBoundingClientRect().top`);
    await nav("Learning Roadmap");
    const rmOk = await fits(["#rm-goal", "#rm-timeline", '[data-testid="rm-clear"]', 'ol article']);
    await nav("Dashboard");
    // Rows = distinct card tops, allowing for sub-pixel rounding (a few px).
    const cols = await js(`[...document.querySelectorAll('main [data-tool]')].map(c => c.getBoundingClientRect().top).sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - all[i - 1] > 4).length`);
    const dashOk = await fits(['main [data-tool="cv"]']);
    check(`${w}px: Skill Gap form, Roadmap form/results and Dashboard fit without horizontal overflow`, sgOk && rmOk && dashOk, { sgOk, rmOk, dashOk });
    check(`${w}px: form fields ${w >= 768 ? "side by side" : "stacked"}; tool cards in ${w < 640 ? 4 : w < 1280 ? 2 : 1} row(s)`,
      sideBySide === (w >= 768) && cols === (w < 640 ? 4 : w < 1280 ? 2 : 1), { sideBySide, rows: cols });
  }
  await viewport(1280, 900); await sleep(300);

  console.log("--- New Assessment leaves the tools alone; clearing removes their data");
  await js(`${btn("New Assessment")}.click()`); await sleep(400);
  await nav("Skill Gap Analyzer");
  check("New Assessment did not erase the Skill Gap form or result", (await value("#sg-target-role")) === "UX Designer" && (await text("Mock practice project")));
  check("…and the saved entry still holds them", (await stored()).includes("Must know prototyping."));
  await js(`document.querySelector('[data-testid="sg-clear"]').click()`); await sleep(300);
  check("Clear (skill gap): form, job description and result gone; focus on the role field; announced",
    (await value("#sg-target-role")) === "" && (await value("#sg-job")) === "" && !(await text("Mock practice project")) && (await has('[data-testid="sg-direct-empty"]')) &&
    (await js(`document.activeElement?.id`)) === "sg-target-role" && (await text("Skill gap details and results cleared.")));
  const afterSgClear = await stored();
  check("Clear (skill gap): pasted job description and role removed from sessionStorage; roadmap kept",
    !afterSgClear.includes("Must know prototyping.") && !afterSgClear.includes("Sketching") && afterSgClear.includes("Mock Career 1"), afterSgClear.slice(0, 200));
  await reload(); await nav("Skill Gap Analyzer");
  check("cleared skill gap stays cleared after a reload", (await value("#sg-target-role")) === "" && !(await text("Mock practice project")));
  await type("#sg-skills", "Half SG skill");
  await nav("Learning Roadmap");
  await type("#rm-skills", "Half RM skill");
  await reload(); await nav("Learning Roadmap");
  check("half-typed roadmap skill survives a REFRESH", (await value("#rm-skills")) === "Half RM skill", await value("#rm-skills"));
  await js(`document.querySelector('[data-testid="rm-clear"]').click()`); await sleep(300);
  const afterRmClear = await stored();
  check("Clear (roadmap) removes the roadmap's half-typed skill only; the Skill Gap's stays (screen and sessionStorage)",
    (await value("#rm-skills")) === "" && !afterRmClear.includes("Half RM skill") && afterRmClear.includes("Half SG skill"), afterRmClear.slice(0, 200));
  check("Clear (roadmap): form, attached analysis, roadmap and progress gone (screen and sessionStorage)",
    (await value("#rm-goal")) === "" && (await value("#rm-context")) === "" && !(await has('[data-testid="rm-attached-gap"]')) && (await has('[data-testid="rm-direct-empty"]')) &&
    !afterRmClear.includes("I study full-time.") && !afterRmClear.includes("Mock Career 1"), afterRmClear.slice(0, 200));

  console.log("--- errors: 503 cooldown and daily quota (direct mode)");
  await nav("Skill Gap Analyzer");
  await type("#sg-target-role", "MOCK_503 Tester"); await choose("#sg-level", LEVEL); await addTags("sg-skills", "Excel");
  const c0 = count("/api/skill-gap");
  await js(`${btn("Analyze skill gap")}.click()`);
  await waitFor(`!!document.querySelector('[data-testid="sg-direct-error"]')`, 30000, "503 error");
  check("503: error alert with a retry time; submit shows a disabled countdown; details kept",
    (await js(`document.querySelector('[data-testid="sg-direct-error"]').getAttribute('role')`)) === "alert" && (await text("You can try again in")) &&
    (await js(`${btn("Try again in")}?.disabled === true`)) && (await value("#sg-target-role")) === "MOCK_503 Tester", await js(`document.querySelector('[data-testid="sg-direct-error"]')?.innerText`));
  check("503: exactly one request sent", count("/api/skill-gap") === c0 + 1, api.slice(-3));
  await nav("Learning Roadmap");
  await type("#rm-goal", "Learn SQL"); await choose("#rm-level", LEVEL);
  const r0 = count("/api/roadmap");
  check("the cooldown is global: the Roadmap form is paused too", (await js(`${btn("Try again in")}?.disabled === true`)));
  await js(`document.querySelector('#rm-goal').form.requestSubmit()`); await sleep(300);
  check("submitting during the cooldown sends nothing", count("/api/roadmap") === r0 && count("/api/skill-gap") === c0 + 1, api.slice(-3));
  await nav("Skill Gap Analyzer");
  await waitFor(`!!${btn("Analyze skill gap")} && !${btn("Analyze skill gap")}.disabled`, 20000, "cooldown end");
  check("after the cooldown the form is usable again", true);
  await type("#sg-target-role", "MOCK_DAILY Tester");
  await js(`${btn("Analyze skill gap")}.click()`);
  await waitFor(`document.querySelector('[data-testid="sg-direct-error"]')?.innerText.includes('limit for today')`, 30000, "daily error");
  check("daily quota: 'come back tomorrow' message, no 'try again in Ns' promise, button says the daily limit is reached",
    (await text("Please come back tomorrow")) && !(await js(`/try again in \\d+s/i.test(document.querySelector('[data-testid="sg-direct-error"]').innerText)`)) &&
    (await js(`${btn("Daily AI limit reached")}?.disabled === true`)) && !(await js(`!!${btn("Try again in")}`)), await js(`document.querySelector('[data-testid="sg-direct-error"]')?.innerText`));

  check("no console errors or exceptions (expected failed-request logs excluded)", errors.filter((e) => !/status of (503|429)/.test(e)).length === 0, errors);
} catch (e) {
  check("browser check completed", false, (e as Error).message);
}
console.log(`\n${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail ? 1 : 0);
