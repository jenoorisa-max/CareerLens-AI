// Stage 5C: CV PDF generation (src/features/cv/lib/pdf.ts), with the real
// jsPDF in Node. Covers: only approved content (accepted / kept / edited /
// removed), blocked suggestions never included, nothing invented, placeholders
// block the PDF, multi-page layout without clipping or awkward breaks, missing
// content, unsupported characters, and the daily-quota lock.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const { readFileSync, readdirSync } = await import("node:fs");
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const { jsPDF } = await import(`${root}/node_modules/jspdf/dist/jspdf.node.js`);
const pdfLib = await import(`${root}/src/features/cv/lib/pdf.ts`);
const imp = await import(`${root}/src/features/cv/lib/improve.ts`);
const CvPdfPanel = (await import(`${root}/src/features/cv/CvPdfPanel.tsx`)).default;
const CvImprover = (await import(`${root}/src/features/cv/CvImprover.tsx`)).default;
const { buildCvPdf, findUnresolved, unsupportedCharacters, layoutCv, wrapText, fileNameFor, cvToPrintHtml, PdfNotReadyError, EMPTY_CONTACT, PDF_PAGE } = pdfLib;

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)?.slice(0, 500)}`); };
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const h = React.createElement;
const noop = () => {};

const entry = (id: string, title: string, organization: string, dates: string, lines: string[], location = "") =>
  ({ id, title, organization, dates, location, lines: lines.map((t, i) => ({ id: `${id}l${i + 1}`, text: t })) });
const DOC = { sections: [
  { id: "s1", kind: "summary", heading: "Profile", entries: [entry("s1e1", "", "", "", ["Computer science student interested in mobile development."])] },
  { id: "s2", kind: "education", heading: "Education", entries: [entry("s2e1", "BS Computer Science", "University of Lahore", "2021 - 2025", [], "Lahore")] },
  { id: "s3", kind: "projects", heading: "Projects", entries: [entry("s3e1", "Attendance App", "", "", ["Built a student attendance app using Flutter and Firebase.", "Presented the app to classmates.", "Wrote a short user guide for teachers."])] },
  { id: "s4", kind: "experience", heading: "Volunteering", entries: [entry("s4e1", "Volunteer", "Computing Society", "2023", ["Helped with various tasks in the computing society.", "Organised weekly coding meetups."])] },
  { id: "s5", kind: "certifications", heading: "Certifications", entries: [entry("s5e1", "Google Data Analytics Certificate", "Coursera", "Mar 2024", [])] },
  { id: "s6", kind: "skills", heading: "Skills", entries: [entry("s6e1", "Languages", "", "", ["Python", "SQL"]), entry("s6e2", "", "", "", ["Flutter", "Git"])] },
] };
const RESULT = {
  items: [
    { id: "s1e1l1", original: "Computer science student interested in mobile development.", improved: "Computer science student with Flutter project experience, interested in mobile development.", reason: "r", status: "improved", placeholders: [] },
    { id: "s3e1l1", original: "Built a student attendance app using Flutter and Firebase.", improved: "Developed a student attendance app with Flutter and Firebase.", reason: "r", status: "improved", placeholders: [] },
    { id: "s3e1l2", original: "Presented the app to classmates.", improved: "Demonstrated the app to classmates.", reason: "r", status: "improved", placeholders: [] },
    { id: "s3e1l3", original: "Wrote a short user guide for teachers.", improved: "Wrote a concise user guide that helped [add number of teachers] teachers.", reason: "r", status: "improved", placeholders: ["[add number of teachers]"] },
    { id: "s4e1l1", original: "Helped with various tasks in the computing society.", reason: "Not applied.", status: "blocked", placeholders: [], violations: [{ type: "responsibility", token: "Led" }] },
    { id: "s4e1l2", original: "Organised weekly coding meetups.", reason: "Already clear.", status: "unchanged", placeholders: [] },
  ],
  counts: { improved: 4, unchanged: 1, blocked: 1 },
};
const item = (id: string): any => RESULT.items.find((i: any) => i.id === id);
const CONTACT = { name: "Amina Tariq", headline: "Computer Science Student", email: "amina@example.com", phone: "+92 300 1234567", location: "Lahore, Pakistan", links: "linkedin.com/in/amina" };
const BLOCKED_AI_TEXT = "Led the computing society's events team of 20 members."; // what the AI proposed; the server never returns it

// Real jsPDF, uncompressed so the content streams can be read.
const make = (doc: any, contact: any = CONTACT) => buildCvPdf(jsPDF, doc, contact, { compress: false });
const bytesOf = (pdf: any) => Buffer.from(pdf.output("arraybuffer")).toString("latin1");
const textOps = (layout: any) => layout.ops.filter((o: any) => o.type === "text");
const bodyOps = (layout: any) => textOps(layout).filter((o: any) => !/^Page \d+ of \d+$/.test(o.text));
const joined = (layout: any) => bodyOps(layout).filter((o: any) => o.text !== "•").map((o: any) => o.text).join(" ").replace(/\s+/g, " ");
const flat = (doc: any) => doc.sections.flatMap((s: any) => [s.heading, ...s.entries.flatMap((e: any) => [e.title, e.organization, e.dates, e.location, ...e.lines.map((l: any) => l.text)])]).filter(Boolean);

console.log("--- only the student's approved content goes into the PDF");
{
  let d: any = {};
  d = imp.decide(d, item("s3e1l1"), { choice: "accepted" });                    // accepted improvement
  d = imp.decide(d, item("s3e1l2"), { choice: "original" });                    // rejected: original kept
  d = imp.decide(d, item("s3e1l3"), { choice: "removed" });                     // removed by the student
  d = imp.decide(d, item("s4e1l1"), { choice: "accepted" });                    // blocked: refused
  d = imp.decide(d, item("s4e1l2"), { choice: "edited", text: "Organised weekly coding meetups for society members." });
  // s1e1l1 left undecided -> original wording.
  const final = imp.applyDecisions(DOC, RESULT, d);
  const { pdf, layout } = make(final);
  const t = joined(layout), bytes = bytesOf(pdf);
  check("accepted improvement included", t.includes("Developed a student attendance app with Flutter and Firebase."), t);
  check("rejected suggestion NOT included; original kept", !t.includes("Demonstrated the app") && t.includes("Presented the app to classmates."));
  check("undecided suggestion: original wording used", t.includes("Computer science student interested in mobile development.") && !t.includes("with Flutter project experience"));
  check("edited line included as the student wrote it", t.includes("Organised weekly coding meetups for society members."));
  check("removed line left out (and its suggestion too)", !t.includes("user guide"));
  check("blocked suggestion never included; the original line is", !t.includes("events team") && !bytes.includes("events team") && t.includes("Helped with various tasks in the computing society."));
  check("blocked AI text cannot reach the PDF even through 'accepted'", imp.finalText(item("s4e1l1"), { choice: "accepted" }) === item("s4e1l1").original && !JSON.stringify(final).includes(BLOCKED_AI_TEXT));
  check("real PDF file: header, 1 page object, text selectable (Helvetica), title metadata",
    bytes.startsWith("%PDF-") && (bytes.match(/\/Type \/Page\b/g) ?? []).length === layout.pageCount && bytes.includes("/Helvetica") && bytes.includes("/Title (þÿ\u0000A\u0000m\u0000i\u0000n\u0000a"), bytes.match(/\/Title[^\n]*/)?.[0]);

  console.log("--- nothing is invented: every word comes from the CV or the student's own details");
  const allowed = new Set([...flat(final), ...Object.values(CONTACT)].join(" ").toLowerCase().match(/[\p{L}\p{N}]+/gu));
  const extra = (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w: string) => !allowed.has(w));
  check("no word in the PDF that isn't in the final content or the student's details", extra.length === 0, extra);
  const facts = flat(final);
  const squashT = t.replace(/\s+/g, " ").toLowerCase();
  check("every title, organisation, date, location, qualification, certification and skill is preserved",
    facts.every((f: string) => squashT.includes(f.toLowerCase())), facts.filter((f: string) => !squashT.includes(f.toLowerCase())));
  check("section order and content order unchanged", ["PROFILE", "EDUCATION", "PROJECTS", "VOLUNTEERING", "CERTIFICATIONS", "SKILLS"].every((s, i, a) => i === 0 || t.indexOf(s) > t.indexOf(a[i - 1])));
  check("skills shown as the student's groups ('Languages: Python, SQL'; 'Flutter, Git')", t.includes("Languages: Python, SQL") && t.includes("Flutter, Git"));
  check("dates on the right of the title; organisation · location underneath",
    bodyOps(layout).some((o: any) => o.text === "2021 - 2025" && o.align === "right") && t.includes("University of Lahore · Lahore"));
  check("same content -> same layout (deterministic)", JSON.stringify(make(final).layout.ops) === JSON.stringify(layout.ops));
}

console.log("--- placeholders and markers block the PDF");
{
  let d: any = imp.decide({}, item("s3e1l3"), { choice: "accepted" }); // accepted WITH a placeholder
  const withPh = imp.applyDecisions(DOC, RESULT, d);
  const u = findUnresolved(withPh, CONTACT);
  check("an accepted '[add …]' placeholder is found, with where it is", u.length === 1 && u[0].token === "[add number of teachers]" && u[0].where === "Projects · Attendance App", u);
  let threw: unknown = null;
  try { make(withPh); } catch (e) { threw = e; }
  check("buildCvPdf refuses to create a PDF while a placeholder remains", threw instanceof PdfNotReadyError);
  const variants = ["[insert achievement]", "[add 500 users]", "[ADD metric]", "[email removed]", "[phone removed]", "[address removed]"];
  check(`also blocked: ${variants.join(", ")}`, variants.every((v) => findUnresolved(imp.setLine(DOC, "s3e1l2", `Presented ${v} to classmates.`)).length === 1));
  check("placeholders in the student's own details are caught too", findUnresolved(DOC, { ...CONTACT, links: "[add portfolio link]" }).length === 1);
  d = imp.decide(d, item("s3e1l3"), { choice: "edited", text: "Wrote a concise user guide that helped 12 teachers." });
  check("filling it in unblocks the PDF", findUnresolved(imp.applyDecisions(DOC, RESULT, d), CONTACT).length === 0);
  check("ordinary brackets are fine (e.g. '(Remote)', '[Team of four]')", findUnresolved(imp.setLine(DOC, "s3e1l2", "Presented the app (Remote) [Team of four].")).length === 0);
}

console.log("--- multi-page layout: no clipping, no lost content, sensible breaks");
{
  const long = (n: number) => `Worked with the team on task ${n}, documenting requirements, testing each release carefully and sharing progress updates with the supervisor every week.`;
  const big = { sections: [
    DOC.sections[0],
    { id: "s2", kind: "experience", heading: "Experience", entries: Array.from({ length: 7 }, (_, e) => entry(`s2e${e + 1}`, `Intern ${e + 1}`, `Company ${e + 1}`, `Jun 202${e % 5} - Aug 202${e % 5}`, Array.from({ length: 8 }, (_, l) => long(e * 10 + l)), "Lahore")) },
    { id: "s3", kind: "projects", heading: "Projects", entries: Array.from({ length: 4 }, (_, e) => entry(`s3e${e + 1}`, `Project ${e + 1}`, "", "", [long(100 + e), long(200 + e)])) },
    DOC.sections[5],
  ] };
  const { pdf, layout } = make(big);
  const body = bodyOps(layout), top = layout.margin.top, bottom = PDF_PAGE.height - layout.margin.bottom, left = layout.margin.left, right = PDF_PAGE.width - layout.margin.right;
  check(`long CV spans several pages (${layout.pageCount})`, layout.pageCount >= 3, layout.pageCount);
  check("PDF has exactly that many pages", (bytesOf(pdf).match(/\/Type \/Page\b/g) ?? []).length === layout.pageCount);
  check("every page numbered 'Page X of N'", Array.from({ length: layout.pageCount }, (_, i) => i + 1).every((p) => textOps(layout).some((o: any) => o.page === p && o.text === `Page ${p} of ${layout.pageCount}`)));
  check("nothing clipped: all text inside the margins", body.every((o: any) => o.y > top && o.y <= bottom && (o.align === "right" ? o.x <= right + 0.01 && o.x - o.width >= left - 0.01 : o.x >= left - 0.01 && o.x + o.width <= right + 0.01)),
    body.find((o: any) => !(o.y > top && o.y <= bottom)));
  const t = joined(layout);
  // Headings are printed in capitals, so compare without case.
  const lowT = t.toLowerCase();
  check("no content lost: every heading and every line of every entry is in the PDF", flat(big).every((f: string) => lowT.includes(f.toLowerCase())), flat(big).filter((f: string) => !lowT.includes(f.toLowerCase())).slice(0, 3));
  const headingIdx = body.map((o: any, i: number) => (o.font.size === 11 && o.font.bold ? i : -1)).filter((i: number) => i >= 0);
  check("a section heading is never the last thing on a page", headingIdx.every((i: number) => body[i + 1] && body[i + 1].page === body[i].page));
  const titleIdx = body.map((o: any, i: number) => (o.font.size === 10.5 && o.font.bold ? i : -1)).filter((i: number) => i >= 0);
  check("an entry title always shares its page with its first bullet", titleIdx.every((i: number) => { const nb = body.slice(i).find((o: any) => o.text === "•"); return !nb || nb.page === body[i].page; }));
  let split = 0, bulletPage = 0;
  for (const o of body) { if (o.text === "•") bulletPage = o.page; else if (o.x === left + 12 && o.page !== bulletPage) split++; else if (o.x !== left + 12) bulletPage = 0; }
  check("no bullet point is split across pages", split === 0, split);
  check("pages are used (no near-empty page before the last)", Array.from({ length: layout.pageCount - 1 }, (_, i) => i + 1).every((p) => Math.max(...body.filter((o: any) => o.page === p).map((o: any) => o.y)) > bottom - 120));
}

console.log("--- wrapping, very long text, missing content");
{
  const measure = (s: string, f: any) => s.length * f.size * 0.5;
  check("wrapText keeps every word, in order, within the width", (() => {
    const src = "one two three four five six seven eight nine ten eleven twelve";
    const lines = wrapText(src, 60, { size: 10 }, measure);
    return lines.join(" ") === src && lines.every((l: string) => measure(l, { size: 10 }) <= 60) && lines.length > 1;
  })());
  const url = "https://example.org/" + "a".repeat(300);
  const { layout } = make(imp.setLine(DOC, "s3e1l2", `Source code: ${url}`));
  const right = PDF_PAGE.width - layout.margin.right;
  check("a very long link is broken across lines, never clipped, nothing lost",
    bodyOps(layout).every((o: any) => o.align !== "left" || o.x + o.width <= right + 0.01) && joined(layout).replace(/ /g, "").includes(url));
  const huge = { sections: [{ id: "s1", kind: "experience", heading: "Experience", entries: [entry("s1e1", "Role", "Org", "", ["word ".repeat(1400).trim()])] }] };
  const hl = make(huge, EMPTY_CONTACT).layout;
  check("a single bullet taller than a page continues on the next page without clipping",
    hl.pageCount >= 2 && bodyOps(hl).every((o: any) => o.y <= PDF_PAGE.height - hl.margin.bottom) && joined(hl).split(" ").filter((w: string) => w === "word").length === 1400);
  const sparse = { sections: [
    { id: "s1", kind: "education", heading: "", entries: [entry("s1e1", "", "Some College", "", []), entry("s1e2", "", "", "2020", [])] },
    { id: "s2", kind: "projects", heading: "Projects", entries: [] },
    { id: "s3", kind: "other", heading: "Interests", entries: [entry("s3e1", "", "", "", ["Chess"])] },
    { id: "s4", kind: "skills", heading: "Skills", entries: [entry("s4e1", "Tools", "", "", [])] },
  ] };
  const sp = make(sparse, EMPTY_CONTACT);
  const st = joined(sp.layout), sb = bytesOf(sp.pdf);
  check("missing names/dates/organisations/headings handled: no 'undefined', 'null' or empty sections",
    !/undefined|null|NaN/.test(st) && !/\((?:undefined|null)\) Tj/.test(sb) && !st.includes("PROJECTS") && st.includes("EDUCATION") && st.includes("Some College") && st.includes("2020") && st.includes("Chess") && st.includes("Tools"), st);
  check("no name: no header, content starts at the top of page 1", !textOps(sp.layout).some((o: any) => o.font.size === 20) && sp.layout.pageCount === 1);
  check("no blank text drawn", textOps(sp.layout).every((o: any) => o.text.trim().length > 0));
  check("empty CV with just a name still gives a valid 1-page PDF", (() => { const r = make({ sections: [] }, { ...EMPTY_CONTACT, name: "A B" }); return r.layout.pageCount === 1 && bytesOf(r.pdf).startsWith("%PDF-"); })());
}

console.log("--- characters the built-in font can't show -> Print / Save as PDF");
{
  check("accents, curly quotes, dashes, bullets, € are supported", unsupportedCharacters(imp.setLine(DOC, "s3e1l2", "Café “demo” – 5 € • naïve")).length === 0);
  const urdu = imp.setLine(DOC, "s3e1l2", "اردو میں پیشکش");
  check("Urdu / Arabic, Chinese and emoji detected", unsupportedCharacters(urdu).length > 0 && unsupportedCharacters(imp.setLine(DOC, "s3e1l2", "中文")).length === 2 && unsupportedCharacters(DOC, { ...CONTACT, name: "Amina 😀" }).length === 1);
  let threw = false; try { make(urdu); } catch (e) { threw = e instanceof PdfNotReadyError; }
  check("jsPDF is never used for text it would garble (refused)", threw);
  const html = cvToPrintHtml(urdu, { ...CONTACT, name: "<script>alert(1)</script>" });
  check("print version keeps the text exactly, escapes HTML, A4 with page numbers", html.includes("اردو میں پیشکش") && !html.includes("<script>alert") && html.includes("&lt;script&gt;") && html.includes("size: A4") && html.includes('counter(page) " of " counter(pages)'));
  check("print version: Urdu line marked dir=auto lang=ur; English lines dir=auto without a language; page lang=en",
    html.includes('<li dir="auto" lang="ur">اردو میں پیشکش</li>') && /<li dir="auto">[^<]+<\/li>/.test(html) && html.includes('<html lang="en">'));
  check("print version: list and entry header containers get a direction only (no language passed to English lines)",
    html.includes('<ul dir="auto">') && html.includes('<div class="head" dir="auto">') && !/<ul[^>]*lang=/.test(html));
  check("print version: Arabic without Urdu letters is lang=ar", pdfLib.printLanguageOf("مرحبا بالعالم") === "ar" && pdfLib.printLanguageOf("پاکستان ہے") === "ur" && pdfLib.printLanguageOf("Plain English") === undefined);
  check("print version: system fonts only (Nastaliq first for Urdu), no letter-spacing for Urdu/Arabic, no downloaded fonts",
    /:lang\(ur\) \{ font-family: "Noto Nastaliq Urdu"/.test(html) && html.includes("letter-spacing: 0") && !/@font-face|url\(/.test(html));
  const noHeading = cvToPrintHtml({ sections: [{ id: "s1", kind: "experience", heading: "", entries: [{ id: "s1e1", title: "Intern", organization: "Org", dates: "", location: "", lines: [] }] }] }, EMPTY_CONTACT);
  check("print version: a section without a heading uses its label ('Experience'), not the internal kind", noHeading.includes('<h2 dir="auto">Experience</h2>'));
}

console.log("--- file name and decisions");
check("file name from the student's name", fileNameFor({ ...EMPTY_CONTACT, name: "Amina Tariq" }) === "amina-tariq-cv.pdf" && fileNameFor(EMPTY_CONTACT) === "my-cv.pdf" && fileNameFor({ ...EMPTY_CONTACT, name: "Zoë O'Brien" }) === "zoe-obrien-cv.pdf");
{
  const d = imp.decide({}, item("s3e1l2"), { choice: "removed" });
  const p = imp.reviewProgress(RESULT, d);
  check("'Remove from CV' counts as a decision and drops the line", p.removed === 1 && p.reviewed === 1 && !JSON.stringify(imp.applyDecisions(DOC, RESULT, d)).includes("Presented the app"));
  check("a blocked line can be removed by the student", imp.applyDecisions(DOC, RESULT, imp.decide({}, item("s4e1l1"), { choice: "removed" })).sections[3].entries[0].lines.length === 1);
}

console.log("--- rendering: PDF panel");
{
  const blocked = renderToStaticMarkup(h(CvPdfPanel, { document: imp.applyDecisions(DOC, RESULT, imp.decide({}, item("s3e1l3"), { choice: "accepted" })), contact: CONTACT, onContactChange: noop, undecided: 3 }));
  check("placeholder: PDF blocked with the exact item listed, Create button disabled, no download",
    text(blocked).includes("Your PDF can't be created yet") && text(blocked).includes("[add number of teachers] in Projects · Attendance App") && /<button[^>]*disabled=""[^>]*>[^]*?Create PDF preview/.test(blocked) && !blocked.includes("cv-pdf-download"));
  const ready = renderToStaticMarkup(h(CvPdfPanel, { document: DOC, contact: EMPTY_CONTACT, onContactChange: noop, undecided: 2 }));
  check("ready: Create enabled; undecided changes explained", !/<button[^>]*disabled=""[^>]*>[^]*?Create PDF preview/.test(ready) && text(ready).includes("2 suggested changes haven't been reviewed yet, so your original wording is used there."));
  check("details form: labelled fields; privacy note (never sent to the AI or stored)",
    ["name", "headline", "email", "phone", "location", "links"].every((k) => ready.includes(`for="cv-pdf-${k}"`) && ready.includes(`id="cv-pdf-${k}"`)) && text(ready).includes("They are never sent to the AI or stored."));
  const intl = renderToStaticMarkup(h(CvPdfPanel, { document: imp.setLine(DOC, "s3e1l2", "اردو"), contact: EMPTY_CONTACT, onContactChange: noop, undecided: 0 }));
  check("unsupported characters: Print / Save as PDF offered instead", text(intl).includes("Print / Save as PDF") && /<button[^>]*disabled=""[^>]*>[^]*?Create PDF preview/.test(intl));
}

console.log("--- daily quota: no further Improver requests this session");
{
  const upload = { kind: "pdf", name: "cv.pdf", bytes: 10, data: "x", previewUrl: "blob:x" };
  const ws = { cv: { upload, processing: false, error: null, redact: true, redaction: null, prepared: { kind: "pdf", data: "x", bytes: 10 }, handleFiles: async () => {}, removePage: noop, movePage: noop, clear: noop, setRedact: noop },
    analysis: null, setAnalysis: noop, jobDescription: "", setJobDescription: noop, dailyQuotaReached: true, setDailyQuotaReached: noop };
  const page = renderToStaticMarkup(h(CvImprover, { runShared: () => { throw new Error("must not send"); }, cooldownSeconds: 0, workspace: ws }));
  check("Read button disabled with 'Daily limit reached' and the daily message, even with no cooldown",
    /<button[^>]*disabled=""[^>]*>[^]*?Daily limit reached/.test(page) && text(page).includes("Our free AI capacity has reached its limit for today.") && page.includes('data-testid="cv-daily-locked"'));
  const src = readFileSync(new URL("../../src/features/cv/CvImprover.tsx", import.meta.url), "utf8");
  check("request guard: nothing is sent once the daily quota is reached; set from the server's 'daily_quota' code",
    src.includes("if (sending.current || ws.dailyQuotaReached) return;") && src.includes('if (outcome.code === "daily_quota") ws.setDailyQuotaReached(true);'));
  // Code only: the file's comments rightly mention the storage it does NOT use.
  const state = readFileSync(new URL("../../src/features/cv/workspaceState.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  check("the lock lives in React memory only (no browser storage)", state.includes("useState(false)") && !/localStorage|sessionStorage|indexedDB/.test(state));
}

console.log("--- local generation only");
{
  const cvDir = new URL("../../src/features/cv/", import.meta.url);
  const src = readdirSync(cvDir, { recursive: true }).filter((p: any) => /\.(ts|tsx)$/.test(String(p))).map((p: any) => readFileSync(new URL(String(p).replace(/\\/g, "/"), cvDir), "utf8")).join("\n");
  check("jsPDF loaded on demand in the browser (not in the main bundle), no static import", src.includes('await import("jspdf")') && !/^import [^;]*from "jspdf"/m.test(src));
  check("no network call for the PDF (no fetch / API in the PDF code)", !/fetch\(|\/api\//.test(readFileSync(new URL("lib/pdf.ts", cvDir), "utf8") + readFileSync(new URL("CvPdfPanel.tsx", cvDir), "utf8")));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
