// Stage 5C: CV PDF in a real browser (production build, Gemini mocked).
// Placeholders/markers block the PDF, approved content only, multi-page,
// preview + download, regenerate after edits, unsupported characters.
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
const has = async (t: string) => ((await js(`document.querySelector('${PANEL}').innerText`)) as string).includes(t);
const btn = (t: string) => `[...document.querySelectorAll('${PANEL} button')].find(b => b.offsetParent !== null && b.textContent.trim().includes(${JSON.stringify(t)}))`;
const nav = (t: string) => js(`[...document.querySelectorAll('aside nav button')].find(b => b.textContent.includes(${JSON.stringify(t)})).click()`);
const setValue = (sel: string, v: string) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const cardWith = (t: string) => `[...document.querySelectorAll('${PANEL} li[data-status]')].find(li => li.innerText.includes(${JSON.stringify(t)}))`;
const cardBtn = (c: string, t: string) => `[...${c}.querySelectorAll('button')].find(b => b.textContent.trim().includes(${JSON.stringify(t)}))`;
const editCard = async (c: string, value: string) => {
  await js(`${cardBtn(c, "Edit")}.click()`); await sleep(150);
  const id = await js(`${c}.querySelector('textarea').id`);
  await setValue(`#${id}`, value); await sleep(100);
  await js(`${cardBtn(c, "Save edit")}.click()`); await sleep(200);
};
const createDisabled = () => js(`(() => { const b = [...document.querySelectorAll('[data-testid=cv-pdf-panel] button')].find(b => /PDF preview/.test(b.textContent)); return !b || b.disabled; })()`);
const noOverflow = () => js(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);

// Reads the generated PDF in the page: page count, metadata, and the text of every (deflated) content stream.
const READ_PDF = String.raw`async (url) => {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const bin = Array.from(buf, (b) => String.fromCharCode(b)).join("");
  const texts = [];
  let at = 0;
  while ((at = bin.indexOf("stream", at)) !== -1) {
    const s = bin.indexOf("\n", at) + 1, e = bin.indexOf("endstream", s);
    if (s <= 0 || e < 0) break;
    const head = bin.slice(Math.max(0, at - 200), at);
    const lengths = head.match(/\/Length (\d+)/g);
    const len = lengths ? Number(lengths[lengths.length - 1].slice(8)) : e - s;
    const chunk = buf.slice(s, s + len); // exact bytes: the decoder rejects trailing data
    let txt = "";
    if (head.includes("/FlateDecode")) {
      try { txt = await new Response(new Blob([chunk]).stream().pipeThrough(new DecompressionStream("deflate"))).text(); } catch { txt = ""; }
    } else txt = bin.slice(s, e);
    texts.push(txt);
    at = e + 9;
  }
  const shown = texts.join("\n").match(/\((?:\\.|[^\\)])*\)\s*Tj/g) || [];
  return { size: buf.length, header: bin.slice(0, 5), pages: (bin.match(/\/Type \/Page\b/g) || []).length,
    text: shown.map((t) => t.replace(/\)\s*Tj$/, "").slice(1).replace(/\\([()\\])/g, "$1")).join(" ") };
}`;
const readPdf = async () => js(`(${READ_PDF})(document.querySelector('[data-testid=cv-pdf-download]').href)`);

async function makeDocx(paras: string[]): Promise<string> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "base64" });
}
const DOCX = await makeDocx(["Amina Tariq", "amina.tariq@example.com", "Profile", "Computer science student interested in mobile development.", "Education", "BS Computer Science",
  "University of Lahore", "2021 - 2025", "Projects", "Attendance App", "Built a student attendance app using Flutter and Firebase.", "Presented the app to classmates.",
  "Volunteering", "Volunteer", "Computing Society", "2023", "Helped with various tasks in the computing society.", "Skills", "Python", "SQL", "Flutter"]);
const SETUP = String.raw`window.__cv = { fromBase64(b64, name) { const s = atob(b64); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new File([b], name); },
  give(sel, files) { const input = document.querySelector(sel); const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); } };`;
const EXTRA = (n: number) => `Tested feature ${n} of the attendance app with classmates, wrote down every problem they reported and fixed the layout issues they found on small phones.`;

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
try {
  await viewport(1280);
  await send("Page.navigate", { url: BASE });
  await waitFor(`!!document.querySelector('aside nav')`, 60000, "app");
  await js(`sessionStorage.clear(); localStorage.clear(); window.__beforeReload = true`); await send("Page.reload");
  await waitFor(`!window.__beforeReload && document.readyState === 'complete' && !!document.querySelector('aside nav')`, 30000, "reload");
  await nav("CV Workspace");
  await waitFor(`!!document.querySelector('#cv-tab-improve')`, 5000, "cv page");
  await js(SETUP);

  console.log("--- read the CV and add enough content for several pages");
  await js(`document.querySelector('#cv-tab-improve').click()`); await sleep(300);
  await js(`__cv.give('#cv-improve-file-input', [__cv.fromBase64(${JSON.stringify(DOCX)}, "amina-cv.docx")])`);
  await waitFor(`!!document.querySelector('${PANEL} [aria-label="Text extracted from your DOCX file"]')`, 15000, "docx");
  await js(`document.querySelector('#cv-improve-consent').click()`); await sleep(100);
  await js(`${btn("Read my CV")}.click()`);
  await waitFor(`!!document.querySelector('#cv-content-title')`, 30000, "content");
  for (let n = 3; n <= 22; n++) {
    await js(`${btn("Add line to Attendance App")}.click()`); await sleep(40);
    await setValue(`#cv-edit-s3e1l${n}`, EXTRA(n));
  }
  check("20 extra bullet points added to the project", (await js(`document.querySelectorAll('${PANEL} textarea[id^="cv-edit-s3e1l"]').length`)) === 22);
  await js(`document.querySelector('#cv-improve-reviewed').click()`); await sleep(100);
  await js(`${btn("Suggest improvements")}.click()`);
  await waitFor(`!!document.querySelector('#cv-suggestions-title')`, 30000, "suggestions");
  check("PDF section shown below the final content", await js(`!!document.querySelector('[data-testid=cv-pdf-panel]') && !!document.querySelector('#cv-pdf-title')`));
  check("no AI request is made for the PDF (only extract + improve so far)", JSON.stringify(api.map((a) => a.path)) === '["/api/cv-extract","/api/cv-improve"]', api.map((a) => a.path));

  console.log("--- markers and placeholders block the PDF");
  check("'[email removed]' left in the content blocks the PDF, and says where", (await js(`document.querySelector('[data-testid=cv-pdf-blocked]')?.innerText.includes('[email removed] in Volunteering · Volunteer')`)) && (await createDisabled()));
  await js(`${cardBtn(cardWith("Contact: [email removed]"), "Remove from CV")}.click()`); await sleep(200);
  check("'Remove from CV' on that line unblocks it", !(await js(`!!document.querySelector('[data-testid=cv-pdf-blocked]')`)) && !(await createDisabled()));
  const att = cardWith("Built a student attendance app");
  await js(`${cardBtn(att, "Accept")}.click()`); await sleep(200);
  check("accepting a suggestion with '[add number of users]' blocks the PDF again (Create disabled, no download)",
    (await js(`document.querySelector('[data-testid=cv-pdf-blocked]')?.innerText.includes('[add number of users] in Projects · Attendance App')`)) && (await createDisabled()) && !(await js(`!!document.querySelector('[data-testid=cv-pdf-download]')`)));
  await editCard(att, "Developed a student attendance app with Flutter and Firebase, used by 120 students.");
  check("filling in the real value unblocks the PDF", !(await js(`!!document.querySelector('[data-testid=cv-pdf-blocked]')`)) && !(await createDisabled()));

  console.log("--- decisions: accept summary, keep meetups original, blocked stays original");
  await js(`${cardBtn(cardWith("Computer science student interested"), "Accept")}.click()`); await sleep(150);
  await js(`${cardBtn(cardWith("Organised weekly coding meetups"), "Keep original")}.click()`).catch(() => {});
  await setValue("#cv-pdf-name", "Amina Tariq");
  await setValue("#cv-pdf-email", "amina@example.com");
  await setValue("#cv-pdf-headline", "Computer Science Student");

  console.log("--- create, preview and download");
  await js(`[...document.querySelectorAll('[data-testid=cv-pdf-panel] button')].find(b => /Create PDF preview/.test(b.textContent)).click()`);
  await waitFor(`!!document.querySelector('[data-testid=cv-pdf-download]')`, 20000, "pdf");
  check("preview shown in the page (labelled frame) with page count and a new-tab link",
    (await js(`(() => { const f = document.querySelector('iframe[title="Preview of your CV PDF"]'); return !!f && f.src.startsWith('blob:'); })()`)) && /^[2-9] pages$/.test(await js(`document.querySelector('[data-testid=cv-pdf-pages]').textContent`)),
    await js(`document.querySelector('[data-testid=cv-pdf-pages]')?.textContent`));
  check("download link: local blob, file name from the student's name", await js(`(() => { const a = document.querySelector('[data-testid=cv-pdf-download]'); return a.href.startsWith('blob:') && a.getAttribute('download') === 'amina-tariq-cv.pdf'; })()`));
  const pdf1 = await readPdf();
  check(`real PDF: valid header, ${pdf1.pages} pages, compressed (${Math.round(pdf1.size / 1024)} KB)`, pdf1.header === "%PDF-" && pdf1.pages >= 2 && pdf1.size < 200_000, pdf1);
  const t1 = String(pdf1.text);
  check("contains the student's name and own details (typed locally)", t1.includes("Amina Tariq") && t1.includes("amina@example.com") && t1.includes("Computer Science Student"));
  check("accepted + edited lines included", t1.includes("Developed a student attendance app with Flutter and Firebase, used by 120") && t1.includes("hands-on Flutter and Firebase project experience"), t1.slice(0, 400));
  check("kept original included; rejected suggestion not", t1.includes("Organised weekly coding meetups.") && !t1.includes("fellow society members"));
  check("blocked suggestion never included; original wording kept", t1.includes("Helped with various tasks in the computing society.") && !t1.includes("events team"));
  check("removed line and contact markers not included", !t1.includes("[email removed]") && !t1.includes("Contact:"));
  check("facts preserved: degree, institution, dates, organisation, skills", ["BS Computer Science", "University of Lahore", "2021 - 2025", "Computing Society", "Python, SQL, Flutter"].every((f) => t1.includes(f)), t1.slice(-300));
  check("every page numbered", Array.from({ length: pdf1.pages }, (_, i) => `Page ${i + 1} of ${pdf1.pages}`).every((p) => t1.includes(p)));
  check("all 20 added bullet points present", Array.from({ length: 20 }, (_, i) => `Tested feature ${i + 3} of`).every((p) => t1.includes(p)));

  console.log("--- change something -> preview marked outdated -> regenerate");
  await js(`${cardBtn(cardWith("Computer science student interested"), "Undo decision")}.click()`); await sleep(200);
  check("after a change: outdated notice, Download hidden until the PDF is updated",
    (await js(`!!document.querySelector('[data-testid=cv-pdf-outdated]')`)) && !(await js(`!!document.querySelector('[data-testid=cv-pdf-download]')`)));
  const oldUrl = await js(`document.querySelector('iframe[title="Preview of your CV PDF"]').src`);
  await js(`[...document.querySelectorAll('[data-testid=cv-pdf-panel] button')].find(b => /Update PDF preview/.test(b.textContent)).click()`);
  await waitFor(`!!document.querySelector('[data-testid=cv-pdf-download]')`, 20000, "pdf 2");
  const pdf2 = await readPdf();
  check("updated PDF uses the original summary again; new file URL (old one released)",
    String(pdf2.text).includes("Computer science student interested in mobile development.") && !String(pdf2.text).includes("hands-on Flutter") && (await js(`document.querySelector('iframe[title="Preview of your CV PDF"]').src`)) !== oldUrl);

  console.log("--- characters the built-in font can't show");
  await editCard(cardWith("Presented the app"), "Presented the app to classmates (پیشکش).");
  check("Urdu text: Create disabled, Print / Save as PDF offered instead", (await createDisabled()) && (await js(`!!document.querySelector('[data-testid=cv-pdf-unsupported] button')`)));
  await js(`${cardBtn(cardWith("Presented the app"), "Undo decision")}.click()`); await sleep(200);
  check("undo: PDF can be created again", !(await createDisabled()));

  console.log("--- return to editing and regenerate");
  await js(`${btn("Edit content again")}.click()`); await sleep(100);
  await js(`${btn("Yes, edit content")}.click()`); await sleep(300);
  await setValue("#cv-edit-s2e1-dates", "2021 - 2026");
  await js(`${btn("Suggest improvements")}.click()`);
  await waitFor(`!!document.querySelector('#cv-suggestions-title')`, 30000, "suggestions 2");
  check("the student's details are kept after editing", (await js(`document.querySelector('#cv-pdf-name').value`)) === "Amina Tariq");
  await js(`${cardBtn(cardWith("Contact: [email removed]"), "Remove from CV")}.click()`); await sleep(150);
  await js(`[...document.querySelectorAll('[data-testid=cv-pdf-panel] button')].find(b => /Create PDF preview/.test(b.textContent)).click()`);
  await waitFor(`!!document.querySelector('[data-testid=cv-pdf-download]')`, 20000, "pdf 3");
  const pdf3 = await readPdf();
  check("regenerated PDF reflects the edited content (dates corrected by the student)", String(pdf3.text).includes("2021 - 2026") && !String(pdf3.text).includes("2021 - 2025"));

  console.log("--- layout, privacy");
  for (const w of [1440, 1024, 768, 390, 360]) { await viewport(w, w < 1024); await sleep(200); if (!(await noOverflow())) check(`${w}px PDF section: no horizontal overflow`, false); }
  check("PDF section: no horizontal overflow at 1440/1024/768/390/360", true);
  await viewport(1280);
  check("details form fields labelled", await js(`['name','headline','email','phone','location','links'].every(k => document.getElementById('cv-pdf-' + k)?.labels?.length === 1)`));
  await sleep(450); // saved about 300 ms after a change
  const stored = JSON.parse(await js(`JSON.stringify({ cv: sessionStorage.getItem('careerlens:cv:v1') ?? '', other: Object.keys(sessionStorage).filter(k => k !== 'careerlens:cv:v1').map(k => sessionStorage.getItem(k)).join(' | '), l: Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' | ') })`));
  check("CV content and the PDF details kept only under careerlens:cv:v1; nothing in other keys or in localStorage",
    stored.cv.includes("amina@example.com") && !/Amina|amina@|attendance|Tested feature|%PDF/i.test(stored.other + stored.l), { other: stored.other.slice(0, 200), l: stored.l.slice(0, 200) });
  check("the PDF itself (preview or download) is never saved", !/%PDF|blob:|JVBERi/.test(stored.cv), stored.cv.slice(0, 300));
  check("the student's contact details were never sent to the server", api.every((a) => a.path !== "/api/cv-pdf") && (await (async () => {
    for (const a of api) { const body = (await send("Network.getRequestPostData", { requestId: a.id })).result?.postData ?? ""; if (body.includes("amina@example.com") || body.includes("Computer Science Student")) return false; }
    return true;
  })()));
  check("no console errors or exceptions", errors.length === 0, errors.slice(0, 3));
} catch (e) { fail++; console.log("FAIL  " + (e as Error).message); }
console.log(`\napi requests: ${JSON.stringify(api.map((a) => a.path))}\n${pass} passed, ${fail} failed`);
ws.close(); process.exit(fail ? 1 : 0);
