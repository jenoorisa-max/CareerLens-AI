// Real-browser check of D4 (F5) session persistence, via CDP in headless Edge.
const APP = "http://localhost:3123/#/app"; // application view (Landing Page is at "/")
const page = (await (await fetch("http://127.0.0.1:9333/json/list")).json()).find((t: any) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map<number, (m: any) => void>(); const api: string[] = []; const errors: string[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/")) api.push(new URL(m.params.request.url).pathname);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(" "));
};
const send = (method: string, params: object = {}) => new Promise<any>((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e: string) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(e: string, ms: number, label: string) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return; await sleep(200); } throw new Error("timeout: " + label); }
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${d !== undefined ? "  [" + JSON.stringify(d) + "]" : ""}`); };
const btn = (t: string) => `[...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(t)}))`;
const navBtn = (t: string) => `[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes(${JSON.stringify(t)}))`;
const text = (t: string) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const reload = async () => { await send("Page.reload"); await waitFor(`document.readyState === 'complete' && !!document.querySelector('aside')`, 30000, "reload"); await sleep(1000); };
async function type(sel: string, v: string) {
  await js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.focus(); el.select?.(); })()`);
  await send("Input.insertText", { text: v }); await sleep(60);
}
const choose = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)});
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const val = (sel: string) => js(`document.querySelector(${JSON.stringify(sel)})?.value`);
const DRAFT_KEY = "careerlens:finder-draft:v1";
const draft = () => js(`JSON.parse(sessionStorage.getItem('${DRAFT_KEY}') || 'null')`);
const formValues = () => js(`['#student-name','#education-level','#field-of-study','#skills-input','#interests-input','#career-goals'].map(s => document.querySelector(s)?.value).join('|')`);

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
try {
  await send("Page.navigate", { url: APP });
  await waitFor(`!!${btn("Try Sample Profile")}`, 60000, "app");
  await js(`sessionStorage.clear()`); await reload();

  // Career Finder form typed but not yet searched (careerlens:finder-draft:v1).
  check("opening the Career Finder form writes no draft", (await draft()) === null);
  await type("#student-name", "Draft Student");
  await choose("#education-level", "Graduate (Master's / PhD)");
  await type("#field-of-study", "Biology");
  await type("#skills-input", "Microscopy");
  await type("#interests-input", "Wetla");
  await type("#career-goals", "Protect wetlands.");
  const typed = "Draft Student|Graduate (Master's / PhD)|Biology|Microscopy|Wetla|Protect wetlands.";
  const d0 = await draft();
  check("each change saved as typed: fields, selection and half-typed skill/interest text (sessionStorage only)",
    d0?.version === 1 && d0.draft.name === "Draft Student" && d0.draft.educationLevel === "Graduate (Master's / PhD)" && d0.draft.skillInput === "Microscopy" &&
    d0.draft.interestInput === "Wetla" && d0.draft.careerGoals === "Protect wetlands." && (await js(`localStorage.length`)) === 0, d0);
  const nd = api.length;
  await reload();
  check("after REFRESH: the whole unsubmitted form is restored, with no API request", (await formValues()) === typed && api.length === nd, [await formValues(), api.slice(nd)]);
  await js(`${navBtn("Dashboard")}.click()`); await sleep(300); await js(`${navBtn("Career Finder")}.click()`); await sleep(300);
  check("…and survives switching pages (it was lost before)", (await formValues()) === typed, await formValues());

  await js(`${btn("Try Sample Profile")}.click()`); await sleep(300);
  await js(`document.querySelector('button[type=submit]').click()`);
  await waitFor(`!!${btn("Analyze Skill Gap")}`, 30000, "careers");
  check("a successful search removes the draft (the profile now lives in the saved assessment)", (await draft()) === null);
  await js(`${btn("Analyze Skill Gap")}.click()`);
  await waitFor(text("Skills You Already Have"), 30000, "skill gap");
  await js(`${btn("Generate Learning Roadmap")}.click()`);
  await waitFor(`!!${btn("Mark Complete")}`, 30000, "roadmap");
  await js(`${btn("Mark Complete")}.click()`); await sleep(300);
  check("roadmap generated; ticking stage 1 -> '1/4 Stages'", await js(text("1/4 Stages")));
  const saved = await js(`JSON.parse(sessionStorage.getItem('careerlens:session:v1') || 'null')`);
  check("session saved to sessionStorage (v1, profile, careers, gap, roadmap, progress)",
    saved?.version === 1 && saved.profile?.name === "Amina Tariq" && saved.careerResults?.careers?.length === 3 &&
    !!saved.skillGapsByCareer?.["Mock Career 1"] && !!saved.roadmapsByCareer?.["Mock Career 1"] && saved.completedStages?.["Mock Career 1::1"] === true, saved && Object.keys(saved));

  const n0 = api.length;
  await js(`${navBtn("Career Finder")}.click()`); await sleep(400); await js(`${navBtn("Learning Roadmap")}.click()`); await sleep(400);
  check("progress survives a tab switch (was lost before D4)", await js(text("1/4 Stages")));
  check("tab switching with cached results sends no request", api.length === n0, api.slice(n0));

  const n1 = api.length;
  await reload();
  check("after REFRESH: roadmap tab, roadmap and progress restored ('1/4 Stages')", (await js(text("1/4 Stages"))) && (await js(text("Your Beginner-Friendly Action Plan"))));
  check("after REFRESH: sidebar shows the restored profile", await js(`document.querySelector('aside').innerText.includes('Amina Tariq')`));
  await js(`${navBtn("Skill Gap")}.click()`); await sleep(400);
  check("after REFRESH: skill gap restored", await js(text("Skills You Already Have")));
  check("after REFRESH: no API request (nothing regenerated, no quota used)", api.length === n1, api.slice(n1));

  await js(`${navBtn("Learning Roadmap")}.click()`); await sleep(300);
  const n2 = api.length;
  await js(`${btn("Regenerate")}.click()`);
  await waitFor(`!!${btn("Mark Complete")} && !${btn("Regenerate")}?.disabled`, 30000, "regenerated");
  check("Regenerate sends exactly 1 roadmap request and clears that career's progress ('0/4 Stages')", api.slice(n2).join() === "/api/roadmap" && (await js(text("0/4 Stages"))), api.slice(n2));

  // Restoring never sends an AI request by itself: a saved page whose result is
  // missing (e.g. its request was interrupted by the refresh) waits for a click.
  const base = await js(`sessionStorage.getItem('careerlens:session:v1')`);
  const withoutResults = (tab: string) => { const s = JSON.parse(base); s.activeTab = tab; s.skillGapsByCareer = {}; s.roadmapsByCareer = {}; s.completedStages = {}; return JSON.stringify(s); };
  const sgCard = `document.querySelector('[data-testid="sg-not-generated"]')`;
  const rmCard = `document.querySelector('[data-testid="rm-not-generated"]')`;

  await js(`sessionStorage.setItem('careerlens:session:v1', ${JSON.stringify(withoutResults("skill-gap"))})`);
  const n3 = api.length;
  await reload(); await sleep(1500);
  check("REFRESH on Skill Gap without a saved result: no API request, 'not generated yet' card with an Analyze button",
    api.length === n3 && (await js(`!!${sgCard} && ${sgCard}.querySelector('button').textContent.trim() === 'Analyze' && !document.body.innerText.includes('Skills You Already Have')`)), api.slice(n3));
  await js(`${sgCard}.querySelector('button').click()`);
  await waitFor(text("Skills You Already Have"), 30000, "skill gap after Analyze");
  check("clicking Analyze sends exactly 1 skill gap request and shows the result", api.slice(n3).join() === "/api/skill-gap" && !(await js(`!!${sgCard}`)), api.slice(n3));

  await js(`sessionStorage.setItem('careerlens:session:v1', ${JSON.stringify(withoutResults("roadmap"))})`);
  const n4 = api.length;
  await reload(); await sleep(1500);
  check("REFRESH on Learning Roadmap without a saved roadmap: no API request, card with a Generate Roadmap button",
    api.length === n4 && (await js(`!!${rmCard} && ${rmCard}.querySelector('button').textContent.trim() === 'Generate Roadmap' && !${btn("Mark Complete")}`)), api.slice(n4));
  await js(`${rmCard}.querySelector('button').click()`);
  await waitFor(`!!${btn("Mark Complete")}`, 30000, "roadmap after Generate Roadmap");
  check("clicking Generate Roadmap sends exactly 1 roadmap request and shows the roadmap", api.slice(n4).join() === "/api/roadmap" && !(await js(`!!${rmCard}`)), api.slice(n4));
  const n5 = api.length;
  await js(`${navBtn("Skill Gap")}.click()`); await sleep(1500);
  check("opening a match's page from the sidebar without a result: no request, 'not generated yet' card with Analyze",
    api.length === n5 && (await js(`!!${sgCard} && ${sgCard}.querySelector('button').textContent.trim() === 'Analyze'`)), api.slice(n5));
  await js(`${sgCard}.querySelector('button').click()`);
  await waitFor(text("Skills You Already Have"), 30000, "skill gap after Analyze (from the sidebar)");
  check("…and clicking Analyze sends exactly 1 skill gap request", api.slice(n5).join() === "/api/skill-gap", api.slice(n5));

  await js(`${navBtn("Career Finder")}.click()`); await sleep(300);
  check("opening the form with saved results writes no draft; it shows the saved profile", (await draft()) === null && (await val("#student-name")) === "Amina Tariq", await draft());
  await type("#student-name", "Amina Edited");
  const n6 = api.length;
  await reload();
  check("edited, unsearched form restored after REFRESH; saved results and saved profile untouched; no request",
    (await val("#student-name")) === "Amina Edited" && (await js(`JSON.parse(sessionStorage.getItem('careerlens:session:v1')).profile.name`)) === "Amina Tariq" &&
    (await js(text("Profile Synthesis"))) && api.length === n6, api.slice(n6));

  await js(`${btn("New Assessment")}.click()`); await sleep(400);
  check("New Assessment clears the saved session", (await js(`sessionStorage.getItem('careerlens:session:v1')`)) === null);
  check("New Assessment removes the unsubmitted Career Finder draft", (await draft()) === null, await draft());
  check("New Assessment immediately resets the open form (no refresh): empty fields, default education level, no tags, no half-typed text",
    (await formValues()) === "|Undergraduate (Bachelor's)||||" && (await js(`document.querySelectorAll('[aria-label^="Remove skill"], [aria-label^="Remove interest"]').length`)) === 0,
    await formValues());
  check("…and keyboard focus moves to Full Name", (await js(`document.activeElement?.id`)) === "student-name", await js(`document.activeElement?.id`));
  check("…and the reset form writes no draft by itself", (await draft()) === null, await draft());
  await type("#student-name", "Fresh Start");
  check("typing in the fresh form starts a new draft", (await draft())?.draft?.name === "Fresh Start", await draft());
  await reload();
  check("after New Assessment + REFRESH: empty Career Finder, nothing restored",
    (await js(`!document.body.innerText.includes('Profile Synthesis') && document.querySelector('aside').innerText.includes('Every tool works on its own') && !document.querySelector('aside').innerText.includes('3 Matches')`)));

  await js(`sessionStorage.setItem('careerlens:session:v1', '{corrupt json')`); await reload();
  check("corrupt saved session -> app loads normally with an empty assessment", await js(`!!${btn("Try Sample Profile")} && !document.body.innerText.includes('Profile Synthesis')`));
  check("no console errors in the browser", errors.length === 0, errors.slice(0, 3));
} catch (e) { fail++; console.log("FAIL  " + (e as Error).message); }
console.log(`\napi requests: ${JSON.stringify(api)}\n${pass} passed, ${fail} failed`);
ws.close(); process.exit(fail ? 1 : 0);
