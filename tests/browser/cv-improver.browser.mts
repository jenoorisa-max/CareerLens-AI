// Stage 5B: CV Improver in a real browser (production build, Gemini mocked).
// Analyze -> Improve reuse, consent before extraction, content review/editing,
// comparison and approval (blocked never accepted), quota messages, layout.
const BASE = "http://localhost:3123/#/app";
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const JSZip = (await import(`${root}/node_modules/jszip/lib/index.js`)).default;

const page = (await (await fetch("http://127.0.0.1:9333/json/list")).json()).find((t: any) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let seq = 0; const pending = new Map<number, (m: any) => void>(); const errors: string[] = [];
const api: { path: string; id: string }[] = [];
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  if (m.method === "Network.requestWillBeSent" && m.params.request.url.includes("/api/")) api.push({ path: new URL(m.params.request.url).pathname, id: m.params.requestId });
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(" "));
  if (m.method === "Runtime.exceptionThrown") errors.push(`${m.params.exceptionDetails?.text} ${m.params.exceptionDetails?.exception?.description ?? ""}`);
};
const send = (method: string, params: object = {}) => new Promise<any>((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e: string) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(e: string, ms: number, label: string) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return; await sleep(120); } throw new Error("timeout: " + label); }
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${!ok && d !== undefined ? "  [" + JSON.stringify(d).slice(0, 500) + "]" : ""}`); };
const viewport = (w: number, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile });
const PANEL = "#cv-panel-improve";
const panelText = () => js(`document.querySelector('${PANEL}').innerText`);
const has = async (t: string) => ((await panelText()) as string).includes(t);
const btnIn = (scope: string, t: string) => `[...document.querySelectorAll('${scope} button')].find(b => b.offsetParent !== null && b.textContent.trim().includes(${JSON.stringify(t)}))`;
const btn = (t: string) => btnIn(PANEL, t);
const nav = (t: string) => js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
const reqs = (p: string) => api.filter((a) => a.path === p);
const postData = async (id: string) => JSON.parse((await send("Network.getRequestPostData", { requestId: id })).result.postData);
const alertText = () => js(`[...document.querySelectorAll('${PANEL} [role=alert]')].map(a => a.innerText).join(' | ')`);
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
const setValue = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const card = (status: string, n = 0) => `[...document.querySelectorAll('${PANEL} li[data-status=${status}]')][${n}]`;
const cardWith = (t: string) => `[...document.querySelectorAll('${PANEL} li[data-status]')].find(li => li.innerText.includes(${JSON.stringify(t)}))`;
const cardBtn = (cardExpr: string, t: string) => `[...${cardExpr}.querySelectorAll('button')].find(b => b.textContent.trim().includes(${JSON.stringify(t)}))`;
const finalText = () => js(`document.querySelector('[data-testid=cv-final-content]').innerText`);
const progress = () => js(`document.querySelector('[data-testid=cv-review-progress]').innerText`);

const MSG = {
  daily: "Our free AI capacity has reached its limit for today. Please come back tomorrow and try again. Thank you for your patience!",
  minute: "We're experiencing high AI traffic right now. Please wait a moment and try again. Your CV is safe!",
};

async function makeDocx(paras: string[]): Promise<string> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "base64" });
}
const DOCX = await makeDocx(["Amina Tariq", "amina.tariq@example.com | +92 300 1234567", "Profile", "Computer science student interested in mobile development.",
  "Education", "BS Computer Science", "University of Lahore", "2021 - 2025", "Projects", "Attendance App", "Built a student attendance app using Flutter and Firebase.",
  "Presented the app to classmates.", "Volunteering", "Volunteer", "Computing Society", "2023", "Helped with various tasks in the computing society.",
  "Contact: amina.tariq@example.com", "Skills", "Python", "SQL", "Flutter"]);
const UNREADABLE_DOCX = await makeDocx(["MOCK_UNREADABLE", "This page is a faint scan of a CV with some words that cannot be read properly at all."]);
const SETUP = String.raw`window.__cv = {
  fromBase64(b64, name) { const s = atob(b64); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new File([b], name); },
  give(sel, files) { const input = document.querySelector(sel); const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); },
};`;

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
try {
  await viewport(1280);
  await send("Page.navigate", { url: BASE });
  await waitFor(`!!document.querySelector('aside nav')`, 60000, "app");
  await js(`sessionStorage.clear(); localStorage.clear(); window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('aside nav')`, 30000, "reload");
  await nav("CV Workspace");
  await waitFor(`!!document.querySelector('#cv-file-input')`, 5000, "cv page");
  await js(SETUP);

  console.log("--- tabs");
  check("Analyze and Improve tabs; Analyze selected; Improve panel empty until opened",
    (await js(`document.querySelector('#cv-tab-analyze').getAttribute('aria-selected') === 'true' && document.querySelector('#cv-tab-improve').getAttribute('aria-selected') === 'false' && document.querySelector('${PANEL}').hidden && document.querySelector('${PANEL}').children.length === 0`)));
  await js(`document.querySelector('#cv-tab-analyze').focus()`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await sleep(300);
  check("keyboard: ArrowRight selects and focuses the Improve tab (roving tabindex)",
    await js(`document.activeElement.id === 'cv-tab-improve' && document.activeElement.getAttribute('aria-selected') === 'true' && document.activeElement.tabIndex === 0 && !document.querySelector('${PANEL}').hidden && document.querySelector('#cv-panel-analyze').hidden`));
  check("Improve without a CV: asks for an upload; Read disabled; capacity note visible; one visible h1",
    (await has("Upload your CV to continue.")) && (await js(`${btn("Read my CV")}.disabled`)) && (await js(`!!document.querySelector('${PANEL} [data-testid=cv-capacity-note]').offsetParent`)) &&
    (await js(`[...document.querySelectorAll('h1')].filter(h => h.offsetParent !== null).length`)) === 1);
  check("consent shown BEFORE any extraction: PDF/photo sent as original file incl. contact details, not removed before upload",
    (await has("PDF and photo uploads are sent as the original file, including any contact details in it")) && (await has("They are not removed from PDF or image files before upload")) && reqs("/api/cv-extract").length === 0);

  console.log("--- Analyze first, then Improve reuses the same CV and analysis");
  await js(`document.querySelector('#cv-tab-analyze').click()`); await sleep(200);
  await js(`__cv.give('#cv-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "amina-cv.docx")])`);
  await waitFor(`!!document.querySelector('#cv-panel-analyze [aria-label="Text that will be sent for analysis"]')`, 15000, "docx preview");
  await js(`document.querySelector('#cv-consent').click()`); await sleep(100);
  await js(`${btnIn("#cv-panel-analyze", "Analyze my CV")}.click()`);
  await waitFor(`document.querySelector('#cv-panel-analyze').innerText.includes('Your CV analysis')`, 30000, "analysis");
  check("Analyze tab still works as before (one analysis request)", reqs("/api/cv-analyze").length === 1);
  await js(`${btnIn("#cv-panel-analyze", "Improve this CV's wording")}.click()`); await sleep(300);
  check("'Improve this CV's wording' opens the Improve tab", await js(`document.querySelector('#cv-tab-improve').getAttribute('aria-selected') === 'true'`));
  check("the uploaded CV is reused (no second upload) and its analysis will focus the suggestions",
    (await has("Using the CV you already uploaded (amina-cv.docx)")) && (await has("Its analysis will be used")) && (await js(`!!document.querySelector('${PANEL} [aria-label="Text that will be sent for reading"]')`)));
  check("Analyze consent does not carry over: Improve needs its own consent", (await js(`${btn("Read my CV")}.disabled`)) && !(await js(`document.querySelector('#cv-improve-consent').checked`)));

  console.log("--- reading the CV (one request, after consent)");
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  await js(`${btn("Read my CV")}.click(); ${btn("Read my CV")}?.click();`);
  await waitFor(`document.querySelector('${PANEL} [role=status]')?.innerText.includes('reading your CV')`, 5000, "extract loading");
  await waitFor(`document.querySelector('${PANEL}').innerText.includes('Check your CV content')`, 30000, "content");
  check("double click sent exactly one extraction request", reqs("/api/cv-extract").length === 1, reqs("/api/cv-extract"));
  const ex = await postData(reqs("/api/cv-extract")[0].id);
  check("extraction request: DOCX text with contact details removed, consent flags, no job description",
    ex.source.kind === "text" && !ex.source.text.includes("example.com") && !ex.source.text.includes("1234567") && ex.consent.geminiFreeTier === true && ex.consent.noPermanentStorage === true && !("jobDescription" in ex));
  check("focus moves to the new step heading", await js(`document.activeElement?.id === 'cv-content-title'`));
  const flags = await js(`document.querySelectorAll('${PANEL} [id$="-flag"]').length`);
  check("items not found word for word are flagged for checking (2) with a summary", flags === 2 && (await has("2 items don't match your file word for word")), flags);
  check("server-removed contact details reported; skills marked never rewritten",
    (await has("1 contact detail was found in the content and removed.")) && (await has("They are never rewritten.")) && !(await has("amina.tariq@example.com")));
  check("Suggest is disabled until the student confirms they checked the content", await js(`${btn("Suggest improvements")}.disabled`));

  console.log("--- editing the content");
  await setValue("#cv-edit-s4e1l2", "Organised weekly coding meetups for students.");
  check("editing a flagged line clears its flag", (await js(`document.querySelectorAll('${PANEL} [id$="-flag"]').length`)) === 1);
  await js(`${btn("Add line to Volunteer")}.click()`); await sleep(150);
  const newId = await js(`[...document.querySelectorAll('${PANEL} textarea[id^="cv-edit-s4e1l"]')].pop().id`);
  check("'Add line' adds a labelled, empty line with a valid id", newId === "cv-edit-s4e1l4" && (await js(`document.querySelector('label[for="${newId}"]')?.textContent === 'Bullet point 4'`)), newId);
  await setValue(`#${newId}`, "Reach me at me.private@test.com for details.");
  await sleep(150);
  check("contact details typed into the content are announced as left out of the request", await js(`document.querySelector('[data-testid=cv-improve-contact-note]')?.innerText.includes('1 contact detail in the content will be left out')`));
  await setValue("#cv-improve-role", "Junior mobile developer");
  await js(`document.querySelector('#cv-improve-reviewed').click()`); await sleep(100);
  check("confirming the review enables Suggest", !(await js(`${btn("Suggest improvements")}.disabled`)));

  console.log("--- suggestions: one request, contact details excluded, hints reused");
  await js(`${btn("Suggest improvements")}.click(); ${btn("Suggest improvements")}?.click();`);
  await waitFor(`!!document.querySelector('#cv-suggestions-title')`, 30000, "suggestions");
  check("double click sent exactly one improvement request", reqs("/api/cv-improve").length === 1);
  const imp = await postData(reqs("/api/cv-improve")[0].id);
  const impJson = JSON.stringify(imp);
  check("improvement request: no name, email or phone; contact markers instead; consent flags; target role; analysis hints",
    !/Amina|example\.com|test\.com|1234567/.test(impJson) && impJson.includes("[email removed]") && imp.consent.geminiFreeTier === true && imp.targetRole === "Junior mobile developer" &&
    Array.isArray(imp.hints?.weakDescriptions) && imp.hints.improvements.length > 0, impJson.slice(0, 400));
  check("improvement request: text content only (no files)", !("source" in imp) && !/"data":"[A-Za-z0-9+/]{200,}/.test(impJson));
  check("summary: counts for suggested / blocked / no change; 0 of 3 reviewed",
    (await progress()) === "0 of 3 suggested changes reviewed." && (await has("Suggested changes\n3")) && (await has("Blocked\n1")), await progress());

  console.log("--- blocked suggestion: clearly shown, can never be accepted");
  const blocked = await js(`${card("blocked")}.innerText`);
  check("blocked card: labelled, explains what was added (responsibility 'Led', number '20'), keeps the original",
    blocked.includes("Suggestion blocked") && blocked.includes("can't be accepted") && blocked.includes("a higher level of responsibility than your original wording: “Led”") &&
    blocked.includes("a number that isn't in your CV: “20”") && blocked.includes("Helped with various tasks in the computing society.") && blocked.includes("Your original wording is kept"), blocked);
  check("blocked card has NO Accept button and never shows the blocked text",
    (await js(`![...${card("blocked")}.querySelectorAll('button')].some(b => /^Accept$/.test(b.textContent.trim()))`)) && !blocked.includes("events team of 20 members"));
  check("the blocked wording is not anywhere on the page", !(await has("events team of 20 members")));

  console.log("--- accept / keep original / edit / undo");
  const attendance = cardWith("Built a student attendance app");
  check("improved card: original and suggestion side by side, placeholder highlighted",
    (await js(`/your original/i.test(${attendance}.innerText) && /suggested/i.test(${attendance}.innerText) && ${attendance}.querySelector('mark')?.textContent === '[add number of users]'`)));
  await js(`${cardBtn(attendance, "Accept")}.click()`); await sleep(150);
  check("Accept: decision shown, progress 1 of 3, final content uses the suggestion",
    (await js(`${attendance}.innerText.includes('Accepted')`)) && (await progress()) === "1 of 3 suggested changes reviewed." && ((await finalText()) as string).includes("used by [add number of users] students"));
  check("final content flags the placeholder still to fill in", await has("1 highlighted detail still needs your real value"));
  const summary = cardWith("Computer science student interested in mobile development.");
  await js(`${cardBtn(summary, "Keep original")}.click()`); await sleep(150);
  check("Keep original: final content keeps the original summary", ((await finalText()) as string).includes("Computer science student interested in mobile development.") && (await progress()) === "2 of 3 suggested changes reviewed.");
  const meetups = cardWith("Organised weekly coding meetups for students.");
  await js(`${cardBtn(meetups, "Edit")}.click()`); await sleep(150);
  const editId = await js(`${meetups}.querySelector('textarea').id`);
  await setValue(`#${editId}`, "Organised weekly coding meetups for 30 society members.");
  await sleep(150);
  check("an edit that adds a number is pointed out (not blocked): the student double-checks it is true",
    await js(`${meetups}.innerText.includes("Your edit adds details that aren't in your original wording") && ${meetups}.innerText.includes('“30”')`));
  await js(`${cardBtn(meetups, "Save edit")}.click()`); await sleep(150);
  check("Edit: saved as 'Edited by you', final content uses it, 3 of 3 reviewed",
    (await js(`${meetups}.innerText.includes('Edited by you')`)) && ((await finalText()) as string).includes("for 30 society members") && (await progress()) === "3 of 3 suggested changes reviewed.");
  await js(`${cardBtn(attendance, "Edit")}.click()`); await sleep(150);
  const attEdit = await js(`${attendance}.querySelector('textarea').id`);
  await setValue(`#${attEdit}`, "Developed a student attendance app with Flutter and Firebase, used by 120 students.");
  await js(`${cardBtn(attendance, "Save edit")}.click()`); await sleep(150);
  check("filling in the placeholder with a real value removes the warning", !(await has("still needs your real value")) && ((await finalText()) as string).includes("used by 120 students"));
  await js(`${cardBtn(summary, "Undo decision")}.click()`); await sleep(150);
  check("Undo: back to undecided (2 of 3)", (await progress()) === "2 of 3 suggested changes reviewed.");
  const finalT = (await finalText()) as string;
  check("final content: titles, organisations, dates and skills unchanged",
    finalT.includes("BS Computer Science — University of Lahore · 2021 - 2025") && finalT.includes("Volunteer — Computing Society · 2023") && finalT.includes("Python, SQL, Flutter"), finalT);
  check("no 'accept all' control", !(await has("Accept all")));
  await js(`[...document.querySelectorAll('${PANEL} [aria-label="Show suggestions"] button')].find(b => b.textContent.startsWith('Blocked')).click()`); await sleep(150);
  check("filter 'Blocked' shows only blocked suggestions", (await js(`document.querySelectorAll('${PANEL} li[data-status]').length`)) === 1 && (await js(`!!${card("blocked")}`)));
  await js(`[...document.querySelectorAll('${PANEL} [aria-label="Show suggestions"] button')].find(b => b.textContent.startsWith('All')).click()`); await sleep(150);

  console.log("--- before/after comparison (read-only toggle)");
  {
    const requestsBefore = api.length;
    const viewBtn = (t: string) => btnIn(`${PANEL} [aria-label="How to show your updated content"]`, t);
    check("'Updated CV' is the default view", (await js(`${viewBtn("Updated CV")}.getAttribute('aria-pressed')`)) === "true" && (await js(`!!document.querySelector('[data-testid=cv-final-content]')`)));
    await js(`${viewBtn("Compare before and after")}.click()`); await sleep(200);
    const cmpText = (await js(`document.querySelector('[data-testid=cv-compare]')?.innerText ?? ''`)) as string;
    check("compare view: labelled as the checked content from step 2 (not the uploaded file), with change counts",
      cmpText.includes("confirmed it in step 2") && cmpText.includes("not the original uploaded file") && /\d+ lines? changed · \d+ removed · \d+ unchanged/.test(cmpText), cmpText.slice(0, 300));
    check("compare view: changed lines marked; facts shown once as context",
      (await js(`document.querySelectorAll('${PANEL} [data-testid=cv-compare] li[data-change=changed]').length`)) >= 1 && cmpText.includes("Volunteer — Computing Society · 2023"));
    check("compare view is read-only and sends no request", (await js(`document.querySelectorAll('${PANEL} [data-testid=cv-compare] button, ${PANEL} [data-testid=cv-compare] input').length`)) === 0 && api.length === requestsBefore);
    for (const w of [390, 360]) { await viewport(w, true); await sleep(200); if (!(await noOverflow())) check(`${w}px compare view: no horizontal overflow`, false); }
    check("compare view: no horizontal overflow at 390/360", true);
    await viewport(1280); await sleep(150);
    await js(`${viewBtn("Updated CV")}.click()`); await sleep(150);
    check("back to 'Updated CV': decisions unchanged", (await progress()) === "2 of 3 suggested changes reviewed." && !!(await finalText()));
  }

  console.log("--- kept across tabs and pages; only text-based work kept in this tab, never the file");
  const before = api.length;
  await js(`document.querySelector('#cv-tab-analyze').click()`); await sleep(200);
  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(200);
  await nav("Dashboard"); await sleep(300); await nav("CV Workspace"); await sleep(300);
  check("switching tabs and pages keeps the decisions; no new requests", (await progress()) === "2 of 3 suggested changes reviewed." && api.length === before);
  await sleep(450); // saved about 300 ms after a change
  const stored = JSON.parse(await js(`JSON.stringify({ cv: sessionStorage.getItem('careerlens:cv:v1') ?? '', other: Object.keys(sessionStorage).filter(k => k !== 'careerlens:cv:v1').map(k => sessionStorage.getItem(k)).join(' | '), l: Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' | ') })`));
  check("CV content, suggestions and decisions kept only under careerlens:cv:v1; no CV content in other keys or in localStorage",
    stored.cv.includes("Organised weekly coding meetups for students.") && stored.cv.includes('"decisions":{') && !/attendance|meetups|Computing Society|example\.com|cv-improve|cv-extract|Flutter/i.test(stored.other + stored.l), { other: stored.other.slice(0, 200), l: stored.l.slice(0, 200) });
  check("never saved: the DOCX file or its text, contact details from the file, consent or the checked-content tick",
    !/UEsDB|data:|example\.com|1234567|consent|reviewed/i.test(stored.cv), stored.cv.slice(0, 300));
  for (const w of [1440, 1024, 768, 390, 360]) { await viewport(w, w < 1024); await sleep(200); if (!(await noOverflow())) check(`${w}px suggestions: no horizontal overflow`, false); }
  check("suggestions layout: no horizontal overflow at 1440/1024/768/390/360", true);
  await viewport(1280);
  check("no skipped heading levels in the Improve tab", await js(`(() => { const l = [...document.querySelectorAll('main h1, main h2, main h3, main h4')].filter(h => h.offsetParent !== null).map(h => +h.tagName[1]); return l.length > 3 && l.every((v, i) => i === 0 || v <= l[i - 1] + 1); })()`));

  console.log("--- quota messages (exact wording); per-minute first");
  await js(`${btn("Edit content again")}.click()`); await sleep(100);
  await js(`${btn("Yes, edit content")}.click()`); await sleep(300);
  check("'Edit content again' (after confirming) returns to the content with the student's edits kept",
    (await has("Check your CV content")) && (await js(`document.querySelector('#cv-edit-s4e1l2').value === 'Organised weekly coding meetups for students.'`)));
  await setValue("#cv-improve-role", "MOCK_MINUTE"); await sleep(100);
  await js(`${btn("Suggest improvements")}.click()`);
  await waitFor(`document.querySelector('${PANEL} [role=alert]')?.innerText.includes('high AI traffic')`, 30000, "minute");
  check("per-minute limit: exact message ('Your CV is safe!') and a retry once the shared cooldown ends",
    (await alertText()).includes(MSG.minute) && (await js(`(() => { const b = document.querySelector('${PANEL} [role=alert] button'); return !!b && /Try again in \\d+s/.test(b.textContent) && b.disabled; })()`)), await alertText());
  await nav("Career Finder"); await sleep(300);
  check("the same shared cooldown blocks Career Finder", await js(`/Try again in \\d+s/.test(document.querySelector('button[type=submit]').textContent)`));
  await nav("CV Workspace"); await sleep(200);
  await waitFor(`(() => { const b = ${btn("Suggest improvements")}; return !!b && !b.disabled; })()`, 20000, "cooldown over");
  check("after a per-minute limit, requests are possible again once the cooldown ends", true);

  console.log("--- start over keeps the uploaded CV; unreadable file");
  await js(`${btn("Start over")}.click()`); await sleep(300);
  check("Start over: back to step 1, same CV still loaded, consent cleared", (await has("Using the CV you already uploaded (amina-cv.docx)")) && !(await js(`document.querySelector('#cv-improve-consent').checked`)));
  await js(`${btn("Remove file")}.click()`); await sleep(200);
  await js(`__cv.give('#cv-improve-file-input', [__cv.fromBase64(${JSON.stringify(UNREADABLE_DOCX)}, "faint.docx")])`);
  await waitFor(`!!document.querySelector('${PANEL} [aria-label="Text extracted from your DOCX file"]')`, 15000, "docx 2");
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  await js(`${btn("Read my CV")}.click()`);
  await waitFor(`document.querySelector('${PANEL}').innerText.includes("We couldn't read your CV")`, 30000, "unreadable");
  check("unreadable CV: clear message with the detail, no retry for a file problem", (await has("The text is too faint to read.")) && (await js(`!document.querySelector('${PANEL} [role=alert] button')`)));

  console.log("--- daily quota: exact message, and no further requests this session");
  await js(`${btn("Remove file")}.click()`); await sleep(200);
  await js(`__cv.give('#cv-improve-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "amina-cv.docx")])`);
  await waitFor(`!!document.querySelector('${PANEL} [aria-label="Text extracted from your DOCX file"]')`, 15000, "docx 3");
  await js(`${btn("Read my CV")}.click()`);
  await waitFor(`!!document.querySelector('#cv-content-title')`, 30000, "content 2");
  await js(`document.querySelector('#cv-improve-reviewed').click()`);
  await setValue("#cv-improve-role", "MOCK_DAILY"); await sleep(100);
  await js(`${btn("Suggest improvements")}.click()`);
  await waitFor(`!!document.querySelector('${PANEL} [role=alert]')`, 30000, "daily");
  check("daily quota: exact message, no 'Try again' button, no 'moment/minutes' advice",
    (await alertText()).includes(MSG.daily) && (await js(`!document.querySelector('${PANEL} [role=alert] button')`)) && !/moment|minute/i.test(await alertText()), await alertText());
  const sentBefore = reqs("/api/cv-improve").length + reqs("/api/cv-extract").length;
  await sleep(16_500); // longer than the 15s shared cooldown
  check("after the cooldown ends, Suggest STAYS disabled ('Daily limit reached')", await js(`(() => { const b = ${btn("Daily limit reached")}; return !!b && b.disabled; })()`) && !(await js(`!!${btn("Suggest improvements")}`)));
  await setValue("#cv-improve-role", "Another role"); await js(`${btn("Daily limit reached")}.click()`); await sleep(500);
  check("clicking sends nothing", reqs("/api/cv-improve").length + reqs("/api/cv-extract").length === sentBefore);
  await js(`${btn("Start over")}.click()`); await sleep(300);
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  check("Start over does not reset the lock: Read is disabled too, with the daily message",
    (await js(`(() => { const b = ${btn("Daily limit reached")}; return !!b && b.disabled; })()`)) && (await js(`document.querySelector('[data-testid=cv-daily-locked]')?.innerText.includes('reached its limit for today')`)));
  await sleep(450);
  const stored2 = await js(`JSON.stringify([Object.keys(sessionStorage).map(k => sessionStorage.getItem(k)), Object.keys(localStorage).map(k => localStorage.getItem(k))])`);
  // (A target role the student typed, such as "MOCK_DAILY", may be kept with the CV work; the lock itself never is.)
  check("the lock is memory-only: nothing about it in browser storage", !/dailyQuota|daily_quota|reached its limit|"locked"/i.test(stored2), stored2.slice(0, 200));
  check("no console errors or exceptions", errors.length === 0, errors.slice(0, 3));
} catch (e) { fail++; console.log("FAIL  " + (e as Error).message); }
console.log(`\napi requests: ${JSON.stringify(api.map((a) => a.path))}\n${pass} passed, ${fail} failed`);
ws.close(); process.exit(fail ? 1 : 0);
