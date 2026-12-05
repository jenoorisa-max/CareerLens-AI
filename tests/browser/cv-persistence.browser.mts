// Stage 1, Step 4: CV Workspace persistence in a real browser (production
// build, Gemini mocked). Text-based CV work survives a refresh with zero API
// requests; consent is never restored; the original file is never stored;
// Clear CV data removes only CV data; the size guard; a new tab starts empty.
// Also: the CV Workspace code is downloaded only when the CV page opens (with
// loading and recoverable error states), and Clear CV data waits for a
// running CV request (requests are held with DevTools request interception).
const BASE = "http://localhost:3123/#/app";
const KEY = "careerlens:cv:v1";
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const JSZip = (await import(`${root}/node_modules/jszip/lib/index.js`)).default;

const page = (await (await fetch("http://127.0.0.1:9333/json/list")).json()).find((t: any) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map<number, (m: any) => void>(); const errors: string[] = [];
const paused: Array<{ requestId: string; url: string }> = [];
const api: { path: string; id: string }[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/")) api.push({ path: new URL(m.params.request.url).pathname, id: m.params.requestId });
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(" "));
  if (m.method === "Fetch.requestPaused") paused.push({ requestId: m.params.requestId, url: m.params.request.url });
  if (m.method === "Runtime.exceptionThrown") errors.push(`${m.params.exceptionDetails?.text} ${m.params.exceptionDetails?.exception?.description ?? ""}`);
};
const send = (method: string, params: object = {}) => new Promise<any>((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e: string) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(e: string, ms: number, label: string) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return; await sleep(120); } throw new Error("timeout: " + label); }
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${!ok && d !== undefined ? "  [" + JSON.stringify(d).slice(0, 500) + "]" : ""}`); };
const IMP = "#cv-panel-improve", ANA = "#cv-panel-analyze";
const btnIn = (scope: string, t: string) => `[...document.querySelectorAll('${scope} button')].find(b => b.offsetParent !== null && b.textContent.trim().includes(${JSON.stringify(t)}))`;
const nav = (t: string) => js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
const textOf = (sel: string) => js(`document.querySelector('${sel}')?.innerText ?? ''`) as Promise<string>;
const setValue = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const card = (status: string, n = 0) => `[...document.querySelectorAll('${IMP} li[data-status=${status}]')][${n}]`;
const cardBtn = (cardExpr: string, t: string) => `[...${cardExpr}.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(t)} || b.textContent.trim().endsWith(${JSON.stringify(t)}))`;
const progress = () => js(`document.querySelector('[data-testid=cv-review-progress]')?.innerText`);
const saved = () => js(`sessionStorage.getItem('${KEY}')`) as Promise<string | null>;
const otherData = () => js(`JSON.stringify(Object.keys(sessionStorage).filter(k => k !== '${KEY}').sort().map(k => [k, sessionStorage.getItem(k)]))`) as Promise<string>;
const localData = () => js(`JSON.stringify(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))`) as Promise<string>;
const onCvPage = () => js(`!!document.querySelector('#cv-tab-analyze') && !document.querySelector('#cv-tab-analyze').closest('[hidden]')`);
const FILE_DATA = /UEsDB|JVBERi|iVBOR|data:|blob:|example\.com|1234567/;
const cvChunkLoads = () => js(`performance.getEntriesByType('resource').filter(e => e.name.includes('/assets/CvWorkspace-') && e.name.endsWith('.js')).length`) as Promise<number>;
/** Holds matching requests until released (DevTools request interception). */
async function hold(urlPattern: string) { paused.length = 0; await send("Fetch.enable", { patterns: [{ urlPattern, requestStage: "Request" }] }); }
async function heldRequest(label: string) { const t = Date.now(); while (Date.now() - t < 15000) { if (paused.length) return paused.shift()!; await sleep(50); } throw new Error("timeout: held " + label); }
const clearState = () => js(`(() => { const b = document.querySelector('[data-testid=cv-clear-data]'); return b ? (b.disabled ? 'disabled' : 'enabled') : 'absent'; })()`);
async function reload() {
  await js(`window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('aside nav')`, 30000, "reload");
}

async function makeDocx(paras: string[]): Promise<string> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "base64" });
}
const DOCX = await makeDocx(["Amina Tariq", "amina.tariq@example.com | +92 300 1234567", "Profile", "Computer science student interested in mobile development.",
  "Projects", "Attendance App", "Built a student attendance app using Flutter and Firebase.", "Presented the app to classmates.",
  "Volunteering", "Volunteer", "Computing Society", "2023", "Helped with various tasks in the computing society.", "Skills", "Python", "SQL", "Flutter"]);
const SETUP = String.raw`window.__cv = {
  fromBase64(b64, name) { const s = atob(b64); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new File([b], name); },
  give(sel, files) { const input = document.querySelector(sel); const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); },
};`;

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
let extraTab: string | null = null;
try {
  await send("Page.navigate", { url: BASE });
  await waitFor(`!!document.querySelector('aside nav')`, 60000, "app");
  await js(`sessionStorage.clear(); localStorage.clear()`); await reload();

  console.log("--- the CV Workspace code is downloaded only when the CV page opens");
  check("app start: the CV Workspace code is not downloaded (not in the main bundle, not preloaded)",
    (await cvChunkLoads()) === 0 && !(await js(`[...document.querySelectorAll('link[rel=modulepreload]')].some(l => /CvWorkspace-/.test(l.href))`)) && !(await js(`!!document.querySelector('#cv-tab-analyze')`)));
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await hold("*/assets/CvWorkspace-*");
  await nav("CV Workspace");
  const chunk = await heldRequest("CV chunk");
  check("opening the CV page downloads it, with an announced loading state meanwhile",
    (await js(`(() => { const s = document.querySelector('[data-testid=cv-workspace-loading]'); return !!s && s.getAttribute('role') === 'status' && s.innerText.includes('Loading CV Workspace'); })()`)) === true);
  await send("Fetch.continueRequest", { requestId: chunk.requestId });
  await waitFor(`!!document.querySelector('#cv-file-input')`, 10000, "cv page after load");
  check("once downloaded: the CV page works and the loading state is gone", !(await js(`!!document.querySelector('[data-testid=cv-workspace-loading]')`)) && (await cvChunkLoads()) === 1);
  await send("Fetch.disable");
  await reload();
  await hold("*/assets/CvWorkspace-*");
  await nav("CV Workspace");
  const failing = await heldRequest("CV chunk (failing)");
  await send("Fetch.failRequest", { requestId: failing.requestId, errorReason: "InternetDisconnected" });
  await waitFor(`!!document.querySelector('[data-testid=cv-workspace-error]')`, 10000, "load error");
  check("download fails: a clear alert with 'Try again' and 'Reload page'; the rest of the app still works",
    (await js(`(() => { const e = document.querySelector('[data-testid=cv-workspace-error]'); return e.getAttribute('role') === 'alert' && e.innerText.includes("couldn't be loaded") && [...e.querySelectorAll('button')].map(b => b.textContent.trim()).join('|') === 'Try again|Reload page'; })()`)) === true &&
    (await js(`!!document.querySelector('aside nav')`)) === true);
  await send("Fetch.disable");
  await js(`[...document.querySelectorAll('[data-testid=cv-workspace-error] button')].find(b => b.textContent.includes('Try again')).click()`);
  await waitFor(`!!document.querySelector('#cv-file-input')`, 15000, "cv page after retry");
  check("'Try again' recovers: the CV page loads", !(await js(`!!document.querySelector('[data-testid=cv-workspace-error]')`)));
  await send("Network.setCacheDisabled", { cacheDisabled: false });
  // The simulated failure is logged by the browser and by React's error boundary on purpose.
  errors.length = 0;
  await reload();

  console.log("--- an empty CV Workspace writes nothing");
  await nav("CV Workspace");
  await waitFor(`!!document.querySelector('#cv-file-input')`, 5000, "cv page");
  await sleep(500);
  check("opening the CV page with no work saves nothing", (await saved()) === null);
  check("privacy explanation and the Clear CV data button are shown",
    (await textOf("[data-testid=cv-kept-note]")).includes("Your original file is never saved.") && (await js(`!!document.querySelector('[data-testid=cv-clear-data]')`)));

  console.log("--- Analyze, then refresh: results back, zero requests, file not kept");
  await js(SETUP);
  await setValue("#cv-job-description", "Junior Flutter developer role");
  await js(`__cv.give('#cv-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "amina-cv.docx")])`);
  await waitFor(`!!document.querySelector('${ANA} [aria-label="Text that will be sent for analysis"]')`, 15000, "docx preview");
  await js(`document.querySelector('#cv-consent').click()`); await sleep(100);
  await js(`${btnIn(ANA, "Analyze my CV")}.click()`);
  await waitFor(`document.querySelector('${ANA}').innerText.includes('Your CV analysis')`, 30000, "analysis");
  await sleep(500);
  const s1 = (await saved()) ?? "";
  check("results and job description saved under careerlens:cv:v1", s1.includes('"overallScore"') && s1.includes("Junior Flutter developer role"), s1.slice(0, 200));
  check("only a description of the file is saved (random id, kind, name): no file data, no DOCX text, no contact details",
    !FILE_DATA.test(s1) && /"source":\{"id":"u-[0-9a-f]{24}","kind":"docx","name":"amina-cv\.docx"\}/.test(s1), s1.slice(0, 300));
  check("consent is not saved", !/consent/i.test(s1));
  check("nothing in localStorage", (await localData()) === "[]", await localData());
  let before = api.length;
  await reload(); await sleep(1500);
  check("refresh reopens the CV page (no Career Finder session decides otherwise)", await onCvPage());
  check("refresh: the analysis is shown again", (await textOf(ANA)).includes("Your CV analysis"));
  check("refresh: zero API requests", api.length === before, api.slice(before));

  console.log("--- Improve after a refresh needs the file again");
  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(300);
  check("Read again asks for the file: note names the earlier file; Read disabled; consent unticked",
    (await js(`!!document.querySelector('[data-testid=cv-improve-reupload-note]')`)) && (await textOf("[data-testid=cv-improve-reupload-note]")).includes("amina-cv.docx") &&
    (await js(`${btnIn(IMP, "Read my CV")}.disabled`)) && !(await js(`document.querySelector('#cv-improve-consent').checked`)) && (await textOf(IMP)).includes("Upload your CV again to continue."));
  await js(SETUP);
  await js(`__cv.give('#cv-improve-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "amina-cv.docx")])`);
  await waitFor(`!!document.querySelector('${IMP} [aria-label="Text that will be sent for reading"]')`, 15000, "docx in improve");
  check("uploading again replaces the note", !(await js(`!!document.querySelector('[data-testid=cv-improve-reupload-note]')`)));
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  await js(`${btnIn(IMP, "Read my CV")}.click()`);
  await waitFor(`!!document.querySelector('#cv-content-title')`, 30000, "content");
  await setValue("#cv-edit-s4e1l2", "Organised weekly coding meetups for students.");
  await setValue("#cv-improve-role", "Junior mobile developer");
  await js(`document.querySelector('#cv-improve-reviewed').click()`); await sleep(100);
  await js(`${btnIn(IMP, "Suggest improvements")}.click()`);
  await waitFor(`!!document.querySelector('${IMP} li[data-status=improved]')`, 30000, "suggestions");
  await js(`${cardBtn(card("improved", 0), "Accept")}.click()`); await sleep(150);
  await js(`${cardBtn(card("improved", 1), "Edit")}.click()`); await sleep(150);
  await js(`(() => { const el = ${card("improved", 1)}.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'My half-typed own wording'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await setValue("#cv-pdf-name", "Amina Tariq");
  await setValue("#cv-pdf-email", "amina@example.com");
  await js(`[...document.querySelectorAll('${IMP} button')].find(b => b.textContent.trim() === 'Compare before and after').click()`); await sleep(150);
  const progressBefore = await progress();

  console.log("--- saved about 300 ms after a change; at once when hidden or left");
  await setValue("#cv-pdf-headline", "Computing student A");
  check("not written on every keystroke (about 300 ms later)", !((await saved()) ?? "").includes("Computing student A"));
  await sleep(500);
  check("written shortly after the change", ((await saved()) ?? "").includes("Computing student A"));
  await setValue("#cv-pdf-headline", "Computing student B");
  await js(`Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))`);
  check("written at once when the tab is hidden (phone call, app switch, screen lock)", ((await saved()) ?? "").includes("Computing student B"));
  await js(`delete document.visibilityState`);
  await setValue("#cv-pdf-headline", "Computing student");
  await js(`window.dispatchEvent(new Event('pagehide'))`);
  check("written at once when the page is left", ((await saved()) ?? "").includes('"headline":"Computing student"'));

  const s2 = (await saved()) ?? "";
  check("saved: edited content, target role, suggestions, decisions, open edit, contact details, view",
    s2.includes("Organised weekly coding meetups for students.") && s2.includes("Junior mobile developer") && s2.includes('"accepted"') &&
    s2.includes("My half-typed own wording") && s2.includes("amina@example.com") && s2.includes('"finalView":"compare"'), s2.slice(0, 200));
  check("never saved: file data, DOCX text, consent, the checked-content tick, loading or errors, the PDF preview",
    !/UEsDB|JVBERi|iVBOR|data:|blob:|1234567|amina\.tariq@|consent|reviewed|loading|failure|%PDF/i.test(s2), s2.slice(0, 300));

  before = api.length;
  await reload(); await sleep(1500);
  console.log("--- refresh restores the Improve work with zero requests");
  check("refresh: CV page and the Improve tab reopen", (await onCvPage()) && (await js(`document.querySelector('#cv-tab-improve').getAttribute('aria-selected') === 'true'`)));
  check("refresh: suggestions and decisions restored", (await progress()) === progressBefore && (await textOf(IMP)).includes("Accepted"), [await progress(), progressBefore]);
  check("refresh: the open edit comes back with its half-typed text", await js(`${card("improved", 1)}.querySelector('textarea')?.value === 'My half-typed own wording'`));
  check("refresh: contact details and the compare view restored",
    (await js(`document.querySelector('#cv-pdf-name').value === 'Amina Tariq' && document.querySelector('#cv-pdf-email').value === 'amina@example.com'`)) &&
    (await js(`[...document.querySelectorAll('${IMP} button')].find(b => b.textContent.trim() === 'Compare before and after').getAttribute('aria-pressed') === 'true'`)));
  check("refresh: no PDF preview is restored (rebuilt on demand)", !(await js(`!!document.querySelector('[data-testid=cv-pdf-download]')`)));
  await js(`document.querySelector('#cv-tab-analyze').click()`); await sleep(200);
  check("refresh: the Analyze results are still there", (await textOf(ANA)).includes("Your CV analysis"));
  check("refresh: zero API requests", api.length === before, api.slice(before));
  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(200);
  await js(`${btnIn(IMP, "Edit content again")}.click()`); await sleep(100);
  await js(`${btnIn(IMP, "Yes, edit content")}.click()`); await sleep(300);
  check("restored content keeps the student's edit and target role; the checked-content tick starts unticked",
    (await js(`document.querySelector('#cv-edit-s4e1l2').value === 'Organised weekly coding meetups for students.' && document.querySelector('#cv-improve-role').value === 'Junior mobile developer'`)) &&
    !(await js(`document.querySelector('#cv-improve-reviewed').checked`)) && (await js(`${btnIn(IMP, "Suggest improvements")}.disabled`)));
  check("still zero API requests", api.length === before, api.slice(before));

  console.log("--- Clear CV data removes only CV data");
  await nav("Career Finder"); await sleep(300);
  await setValue("#student-name", "Draft Person"); await sleep(200);
  await nav("CV Workspace"); await sleep(300);
  const others = await otherData();
  check("other CareerLens data exists before clearing (Career Finder form draft)", others.includes("careerlens:finder-draft:v1") && others.includes("Draft Person"), others);
  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(150);
  check("Clear CV data asks for confirmation first", (await js(`!!document.querySelector('[data-testid=cv-clear-confirm]')`)) && (await textOf("[data-testid=cv-clear-confirm]")).includes("Career Finder, Skill Gap and Roadmap work aren't affected"));
  await js(`${btnIn("[data-testid=cv-clear-confirm]", "Cancel")}.click()`); await sleep(400);
  check("Cancel keeps everything", (await saved()) !== null && (await js(`!!document.querySelector('[data-testid=cv-clear-data]')`)) && (await js(`document.activeElement?.dataset?.testid === 'cv-clear-data'`)));
  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(150);
  await js(`${btnIn("[data-testid=cv-clear-confirm]", "Yes, clear CV data")}.click()`); await sleep(150);
  check("confirmed: the CV key is removed at once", (await saved()) === null);
  check("confirmed: other CareerLens data untouched", (await otherData()) === others);
  check("confirmed: the screen is cleared (Analyze tab, empty form, no results) and focus is on the Analyze tab",
    (await js(`document.querySelector('#cv-tab-analyze').getAttribute('aria-selected') === 'true' && !!document.querySelector('#cv-file-input') && document.querySelector('#cv-job-description').value === '' && document.activeElement?.id === 'cv-tab-analyze'`)) &&
    !(await textOf(ANA)).includes("Your CV analysis") && !(await js(`!!document.querySelector('[data-testid=cv-reupload-note]')`)));
  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(200);
  check("confirmed: the Improve tab starts over too (no content, no note about an earlier file)",
    (await js(`!document.querySelector('#cv-content-title') && !document.querySelector('[data-testid=cv-improve-reupload-note]') && !document.querySelector('#cv-improve-consent').checked`)));
  await sleep(500);
  check("nothing is written back after clearing", (await saved()) === null);
  await js(`document.querySelector('#cv-tab-analyze').click()`); await sleep(100);

  console.log("--- Clear CV data waits for a running CV request");
  await js(SETUP);
  await js(`__cv.give('#cv-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "first-cv.docx")])`);
  await waitFor(`!!document.querySelector('${ANA} [aria-label="Text that will be sent for analysis"]')`, 15000, "docx (busy)");
  await js(`document.querySelector('#cv-consent').click()`); await sleep(100);
  check("idle: Clear CV data is enabled", (await clearState()) === "enabled");
  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(150);
  await hold("*/api/cv-*");
  await js(`${btnIn(ANA, "Analyze my CV")}.click()`);
  const analyzeReq = await heldRequest("analyze");
  await sleep(150);
  check("confirmation already open when Analyze starts: 'Yes, clear CV data' is disabled, with the reason shown",
    (await js(`(() => { const b = ${btnIn("[data-testid=cv-clear-confirm]", "Yes, clear CV data")}; return b.disabled && b.getAttribute('aria-describedby') === 'cv-clear-confirm-wait' && document.querySelector('#cv-clear-confirm-wait').innerText.includes('when the current request finishes'); })()`)) === true);
  await js(`${btnIn("[data-testid=cv-clear-confirm]", "Cancel")}.click()`); await sleep(150);
  check("while Analyze runs: Clear CV data is disabled and explains why",
    (await clearState()) === "disabled" && (await js(`document.querySelector('[data-testid=cv-clear-data]').getAttribute('aria-describedby') === 'cv-clear-wait' && document.querySelector('#cv-clear-wait').innerText.includes('when the current request finishes')`)));
  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(150);
  check("clicking it does nothing (no confirmation, CV work kept)", !(await js(`!!document.querySelector('[data-testid=cv-clear-confirm]')`)) && ((await saved()) ?? "") !== "");
  await send("Fetch.continueRequest", { requestId: analyzeReq.requestId });
  await waitFor(`document.querySelector('${ANA}').innerText.includes('Your CV analysis')`, 30000, "analysis (busy)");
  await sleep(150);
  check("after success: Clear CV data is enabled again", (await clearState()) === "enabled");

  await js(`${btnIn(ANA, "Analyze another CV")}.click()`); await sleep(300);
  await js(SETUP);
  await js(`__cv.give('#cv-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "second-cv.docx")])`);
  await waitFor(`!!document.querySelector('${ANA} [aria-label="Text that will be sent for analysis"]')`, 15000, "docx 2 (busy)");
  await js(`document.querySelector('#cv-consent').click()`); await sleep(100);
  await js(`${btnIn(ANA, "Analyze my CV")}.click()`);
  const dropped = await heldRequest("analyze (network failure)");
  await sleep(150);
  check("while the second Analyze runs: disabled", (await clearState()) === "disabled");
  await send("Fetch.failRequest", { requestId: dropped.requestId, errorReason: "InternetDisconnected" });
  await waitFor(`!!document.querySelector('${ANA} [role=alert]')`, 15000, "network failure");
  await sleep(150);
  check("after a network failure: enabled again", (await clearState()) === "enabled", await textOf(`${ANA} [role=alert]`));
  await js(`${btnIn(ANA, "Analyze my CV")}.click()`);
  const rejected = await heldRequest("analyze (server error)");
  await sleep(150);
  check("while a retried Analyze runs: disabled", (await clearState()) === "disabled");
  await send("Fetch.fulfillRequest", { requestId: rejected.requestId, responseCode: 400, responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    body: Buffer.from(JSON.stringify({ error: "The CV could not be processed." })).toString("base64") });
  await waitFor(`document.querySelector('${ANA} [role=alert]')?.innerText.includes("wasn't analyzed")`, 15000, "server error");
  await sleep(150);
  check("after a server error: enabled again", (await clearState()) === "enabled");

  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(300);
  check("Improve reuses the second CV", (await textOf(IMP)).includes("second-cv.docx"));
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  await js(`${btnIn(IMP, "Read my CV")}.click()`);
  const readReq = await heldRequest("read");
  await sleep(150);
  check("while Read runs (Improve tab): disabled", (await clearState()) === "disabled");
  await send("Fetch.continueRequest", { requestId: readReq.requestId });
  await waitFor(`!!document.querySelector('#cv-content-title')`, 30000, "content (busy)");
  await sleep(150);
  check("after Read: enabled again", (await clearState()) === "enabled");
  await js(`document.querySelector('#cv-improve-reviewed').click()`); await sleep(100);
  await js(`${btnIn(IMP, "Suggest improvements")}.click()`);
  const suggestReq = await heldRequest("suggest");
  await sleep(150);
  check("while Suggest improvements runs: disabled", (await clearState()) === "disabled");
  await send("Fetch.continueRequest", { requestId: suggestReq.requestId });
  await waitFor(`!!document.querySelector('${IMP} li[data-status=improved]')`, 30000, "suggestions (busy)");
  await sleep(150);
  check("after Suggest improvements: enabled again", (await clearState()) === "enabled");
  await send("Fetch.disable");
  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(100);
  await js(`${btnIn("[data-testid=cv-clear-confirm]", "Yes, clear CV data")}.click()`); await sleep(300);
  check("with nothing running, Clear CV data works (back to an empty Analyze tab)", (await saved()) === null && (await js(`!!document.querySelector('#cv-job-description') && document.querySelector('#cv-tab-analyze').getAttribute('aria-selected') === 'true'`)));
  check("no console errors or exceptions during these requests", errors.length === 0, errors.slice(0, 3));

  console.log("--- size guard (about 1.5 MB)");
  await js(`(() => { const el = document.querySelector('#cv-job-description'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'x'.repeat(1600000)); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  // Rendering and measuring 1.6 million characters can take a moment: wait for the outcome (up to 10 s).
  await waitFor(`sessionStorage.getItem('${KEY}') === null && !!document.querySelector('[data-testid=cv-save-problem]')`, 10000, "size guard").catch(() => {});
  check("over the guard: nothing saved and a clear notice is shown",
    (await saved()) === null && (await textOf("[data-testid=cv-save-problem]")).includes("too large to keep in this browser tab"), [((await saved()) ?? "").length, ((await saved()) ?? "").slice(0, 200)]);
  check("over the guard: other CareerLens data untouched and the page keeps working", (await otherData()) === others && errors.length === 0, errors.slice(0, 2));
  await setValue("#cv-job-description", "Short job description");
  await waitFor(`(sessionStorage.getItem('${KEY}') ?? '').includes('Short job description') && !document.querySelector('[data-testid=cv-save-problem]')`, 10000, "saved again").catch(() => {});
  check("back under the guard: saved again and the notice goes away",
    ((await saved()) ?? "").includes("Short job description") && !(await js(`!!document.querySelector('[data-testid=cv-save-problem]')`)));

  console.log("--- a new tab starts empty");
  const created = await (await fetch(`http://127.0.0.1:9333/json/new?${encodeURIComponent(BASE)}`, { method: "PUT" })).json();
  extraTab = created.id;
  const ws2 = new WebSocket(created.webSocketDebuggerUrl);
  await new Promise((r) => (ws2.onopen = r));
  let seq2 = 0; const pending2 = new Map<number, (m: any) => void>();
  ws2.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.id && pending2.has(m.id)) { pending2.get(m.id)!(m); pending2.delete(m.id); } };
  const js2 = (expression: string) => new Promise<any>((r) => { const id = ++seq2; pending2.set(id, (m) => r(m.result?.result?.value)); ws2.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true } })); });
  const t0 = Date.now(); while (Date.now() - t0 < 30000 && !(await js2(`!!document.querySelector('aside nav')`))) await sleep(150);
  await js2(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes('CV Workspace')).click()`); await sleep(600);
  check("new tab: no saved CV work, empty CV page", (await js2(`sessionStorage.getItem('${KEY}') === null && !!document.querySelector('#cv-file-input') && document.querySelector('#cv-job-description').value === ''`)) === true,
    await js2(`JSON.stringify({ key: sessionStorage.getItem('${KEY}')?.slice(0, 120) ?? null, keys: Object.keys(sessionStorage), input: !!document.querySelector('#cv-file-input'), jd: document.querySelector('#cv-job-description')?.value?.slice(0, 40), url: location.href, opener: !!window.opener })`));
  ws2.close();
  await fetch(`http://127.0.0.1:9333/json/close/${extraTab}`); extraTab = null;
  check("the original tab still has its own CV work", ((await saved()) ?? "").includes("Short job description"));

  await js(`document.querySelector('[data-testid=cv-clear-data]').click()`); await sleep(100);
  await js(`${btnIn("[data-testid=cv-clear-confirm]", "Yes, clear CV data")}.click()`); await sleep(200);
  check("no console errors or exceptions", errors.length === 0, errors.slice(0, 3));
} catch (e) { fail++; console.log("FAIL  " + (e as Error).message); }
if (extraTab) await fetch(`http://127.0.0.1:9333/json/close/${extraTab}`).catch(() => {});
console.log(`\napi requests: ${JSON.stringify(api.map((a) => a.path))}\n${pass} passed, ${fail} failed`);
ws.close(); process.exit(fail ? 1 : 0);
