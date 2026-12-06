// Real-browser check: opening Skill Gap Analyzer or Learning Roadmap never sends
// an AI request (sidebar, mobile menu, Dashboard tool cards, Landing Page
// feature cards, "Start from" switch). Without a saved result each tool shows
// its Analyze / Generate button; requests come only from buttons the user
// presses. Gemini is mocked by mock-server.mts (MOCK_SKILLGAP=ok); every
// /api/ request is counted.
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
const nav = (t: string) => js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
const text = (t: string) => js(`document.body.innerText.includes(${JSON.stringify(t)})`);
const title = () => js(`document.querySelector('#app-page-title')?.textContent`);
const sgCardBtn = `document.querySelector('[data-testid="sg-not-generated"] button')`;
const rmCardBtn = `document.querySelector('[data-testid="rm-not-generated"] button')`;
const sgShown = `document.body.innerText.includes('Skills You Already Have')`;
const rmShown = `[...document.querySelectorAll('button')].some(b => b.textContent.includes('Mark Complete') || b.textContent.includes('Completed'))`;
// Long enough for any request a page might send by itself to have started.
const SETTLE = 1200;

/** The tool opened, no request was sent, and its own Analyze / Generate button is offered. */
async function opensWithoutRequest(label: string, tool: "skill-gap" | "roadmap", before: number) {
  await sleep(SETTLE);
  const want = tool === "skill-gap" ? "Skill Gap Analyzer" : "Learning Roadmap";
  const card = tool === "skill-gap" ? sgCardBtn : rmCardBtn;
  const cardLabel = tool === "skill-gap" ? "Analyze" : "Generate Roadmap";
  const shown = await js(`(${card})?.textContent.trim()`);
  check(`${label}: ${want} opens, no request, '${cardLabel}' button shown`,
    (await title()) === want && api.length === before && shown === cardLabel && !(await js(tool === "skill-gap" ? sgShown : rmShown)),
    { title: await title(), sent: api.slice(before), button: shown });
}

async function reload(label: string) {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('#app-page-title')`, 30000, label);
  await sleep(400);
}

try {
  await send("Network.enable"); await send("Runtime.enable"); await send("Page.enable");
  await viewport(1280, 900);
  await send("Page.navigate", { url: APP });
  await waitFor(`document.readyState === 'complete' && !!document.querySelector('aside')`, 30000, "app");
  await js(`sessionStorage.clear()`); await reload("fresh");

  console.log("--- Career Finder completed, then each tool opened for the first time");
  await nav("Career Finder"); await sleep(300);
  await js(`${btn("Try Sample Profile")}.click()`); await sleep(200);
  await js(`document.querySelector('#student-name').form.querySelector('button[type=submit]').click()`);
  await waitFor(`!!document.querySelector('[aria-label="Analyze Skill Gap for Mock Career 1"]')`, 30000, "careers");
  check("Career Finder sent exactly one request", api.join() === "/api/careers", api);
  let n = api.length;

  await nav("Skill Gap Analyzer");
  await opensWithoutRequest("sidebar", "skill-gap", n);
  await nav("Learning Roadmap");
  await opensWithoutRequest("sidebar", "roadmap", n);

  console.log("--- 'Start from' switch");
  for (const [tool, label] of [["skill-gap", "Skill Gap Analyzer"], ["roadmap", "Learning Roadmap"]] as const) {
    await nav(label); await sleep(300);
    check(`${label}: opens on Career Finder matches`, (await js(`${btn("Career Finder matches")}?.getAttribute('aria-pressed')`)) === "true");
    await js(`${btn("Your own details")}.click()`); await sleep(300);
    await js(`${btn("Career Finder matches")}.click()`);
    await opensWithoutRequest(`${label} 'Start from' own details, then back to matches`, tool, n);
  }

  console.log("--- Dashboard tool cards");
  await nav("Dashboard"); await sleep(300);
  await js(`document.querySelector('main [data-tool="skill-gap"]').click()`);
  await opensWithoutRequest("Dashboard 'Your tools' card", "skill-gap", n);
  await nav("Dashboard"); await sleep(300);
  await js(`document.querySelector('main [data-tool="roadmap"]').click()`);
  await opensWithoutRequest("Dashboard 'Your tools' card", "roadmap", n);

  console.log("--- Landing Page feature cards");
  for (const [tool, feature] of [["skill-gap", "Skill Gap Analyzer"], ["roadmap", "Personalized Learning Roadmap"]] as const) {
    await js(`document.querySelector('aside [aria-label="CareerLens AI home"]').click()`);
    await waitFor(`!!document.querySelector('[aria-label="Open ${feature}"]')`, 10000, "landing");
    await js(`document.querySelector('[aria-label="Open ${feature}"]').click()`);
    await waitFor(`location.hash === '#/app' && !!document.querySelector('#app-page-title')`, 10000, "app from landing");
    await opensWithoutRequest(`Landing Page 'Open ${feature}'`, tool, n);
  }

  console.log("--- mobile menu");
  await viewport(390, 844, true); await sleep(400);
  for (const [tool, label] of [["skill-gap", "Skill Gap Analyzer"], ["roadmap", "Learning Roadmap"]] as const) {
    await js(`document.querySelector('[aria-label="Open navigation"]').click()`);
    await waitFor(`!!document.querySelector('#app-mobile-drawer')?.offsetParent`, 5000, "drawer");
    await js(`[...document.querySelectorAll('#app-mobile-drawer button')].find(b => b.textContent.includes(${JSON.stringify(label)})).click()`);
    await opensWithoutRequest("mobile menu", tool, n);
  }
  await viewport(1280, 900); await sleep(400);
  check("no request was sent by any way of opening the tools", api.join() === "/api/careers", api);

  console.log("--- explicit buttons still generate (exactly one request each)");
  await nav("Career Finder"); await sleep(300);
  await js(`document.querySelector('[aria-label="Analyze Skill Gap for Mock Career 1"]').click()`);
  await waitFor(sgShown, 30000, "skill gap from Career Finder");
  await sleep(SETTLE);
  check("Career Finder 'Analyze Skill Gap' sends exactly 1 skill gap request and shows it", api.slice(n).join() === "/api/skill-gap" && (await title()) === "Skill Gap Analyzer", api.slice(n));
  n = api.length;
  await nav("Career Finder"); await sleep(300);
  await js(`document.querySelector('[aria-label="Build Learning Roadmap for Mock Career 1"]').click()`);
  await waitFor(rmShown, 30000, "roadmap from Career Finder");
  await sleep(SETTLE);
  check("Career Finder 'Build Learning Roadmap' sends exactly 1 roadmap request and shows it", api.slice(n).join() === "/api/roadmap" && (await title()) === "Learning Roadmap", api.slice(n));
  n = api.length;
  await nav("Dashboard"); await sleep(300);
  await js(`[...[...document.querySelectorAll('main li')].find(li => li.innerText.includes('Mock Career 2') && li.innerText.includes('Build roadmap')).querySelectorAll('button')].find(b => b.textContent.includes('Analyze skill gap')).click()`);
  await waitFor(`${sgShown} && document.body.innerText.includes('Mock Career 2')`, 30000, "skill gap from Dashboard");
  await sleep(SETTLE);
  check("Dashboard 'Analyze skill gap' (Mock Career 2) sends exactly 1 request", api.slice(n).join() === "/api/skill-gap", api.slice(n));
  n = api.length;
  await nav("Learning Roadmap"); await sleep(SETTLE);
  check("Roadmap for Mock Career 2 (now selected) not generated yet: no request, Generate Roadmap shown",
    api.length === n && (await js(`(${rmCardBtn})?.textContent.trim()`)) === "Generate Roadmap", api.slice(n));
  await js(`${rmCardBtn}.click()`);
  await waitFor(rmShown, 30000, "roadmap after Generate Roadmap");
  await sleep(SETTLE);
  check("clicking Generate Roadmap sends exactly 1 roadmap request", api.slice(n).join() === "/api/roadmap", api.slice(n));
  n = api.length;

  console.log("--- in-tool career buttons still load (intended)");
  await nav("Skill Gap Analyzer"); await sleep(300);
  await js(`[...document.querySelectorAll('[aria-labelledby="skill-gap-career-label"] button')].find(b => b.textContent.trim() === 'Mock Career 3').click()`);
  await waitFor(`${sgShown} && document.body.innerText.includes('Core skills for Mock Career 3')`, 30000, "career 3");
  check("choosing Mock Career 3 inside Skill Gap Analyzer sends exactly 1 request", api.slice(n).join() === "/api/skill-gap", api.slice(n));
  await js(`[...document.querySelectorAll('[aria-labelledby="skill-gap-career-label"] button')].find(b => b.textContent.trim() === 'Mock Career 1').click()`);
  await sleep(SETTLE);
  check("back to Mock Career 1: its saved analysis, no request", (await js(sgShown)) && api.slice(n).join() === "/api/skill-gap", api.slice(n));
  n = api.length;

  console.log("--- saved results stay visible when navigating away and back");
  await nav("Dashboard"); await sleep(300);
  await nav("Career Finder"); await sleep(300);
  await nav("Skill Gap Analyzer"); await sleep(SETTLE);
  check("sidebar back to Skill Gap: saved analysis shown, no request", (await js(sgShown)) && api.length === n, api.slice(n));
  await nav("Learning Roadmap"); await sleep(SETTLE);
  await js(`[...document.querySelectorAll('[aria-labelledby="roadmap-career-label"] button')].find(b => b.textContent.trim() === 'Mock Career 1').click()`);
  await sleep(SETTLE);
  check("sidebar back to Roadmap (Mock Career 1): saved roadmap shown, no request", (await js(rmShown)) && api.length === n, api.slice(n));
  await nav("Dashboard"); await sleep(300);
  await js(`document.querySelector('main [data-tool="skill-gap"]').click()`); await sleep(SETTLE);
  check("Dashboard tool card back to Skill Gap: saved analysis shown, no request", (await js(sgShown)) && api.length === n, api.slice(n));
  await reload("refresh");
  await nav("Learning Roadmap"); await sleep(SETTLE);
  check("after a refresh: saved roadmap shown, no request", (await js(rmShown)) && api.length === n, api.slice(n));

  check("no console errors or exceptions", errors.length === 0, errors);
} catch (e) {
  check(`run aborted: ${(e as Error).message}`, false);
}
console.log(`\n${pass} passed, ${fail} failed`);
ws.close();
process.exit(fail ? 1 : 0);
