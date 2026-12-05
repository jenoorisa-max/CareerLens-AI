// Stage 5B (CV Improver frontend): content editing, request building, the
// student's decisions (blocked suggestions can never be accepted), client
// fallback wording, consent wording, and rendering of every step.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const { readFileSync, readdirSync } = await import("node:fs");
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const imp = await import(`${root}/src/features/cv/lib/improve.ts`);
const { scrubContactDetails } = await import(`${root}/src/features/cv/lib/redaction.ts`);
const serverExtract = await import(`${root}/src/server/cv/extract.ts`);
const { validateCvDocument, CV_DOCUMENT_LIMITS } = await import(`${root}/src/shared/cvDocument.ts`);
const { postJSON } = await import(`${root}/src/lib/api.ts`);
const CvWorkspace = (await import(`${root}/src/features/cv/CvWorkspace.tsx`)).default;
const CvImprover = (await import(`${root}/src/features/cv/CvImprover.tsx`)).default;
const CvSuggestions = (await import(`${root}/src/features/cv/CvSuggestions.tsx`)).default;
const CvContentEditor = (await import(`${root}/src/features/cv/CvContentEditor.tsx`)).default;
const CvResults = (await import(`${root}/src/features/cv/CvResults.tsx`)).default;
const CvAnalyzer = (await import(`${root}/src/features/cv/CvAnalyzer.tsx`)).default;
const { uploadIdOf } = await import(`${root}/src/features/cv/cvSession.ts`);

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)?.slice(0, 400)}`); };
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const noop = () => {};
const h = React.createElement;

const DOC = { sections: [
  { id: "s1", kind: "summary", heading: "Profile", entries: [{ id: "s1e1", title: "", organization: "", dates: "", location: "", lines: [{ id: "s1e1l1", text: "Computer science student interested in mobile development." }] }] },
  { id: "s2", kind: "projects", heading: "Projects", entries: [{ id: "s2e1", title: "Attendance App", organization: "", dates: "", location: "", lines: [
    { id: "s2e1l1", text: "Built a student attendance app using Flutter and Firebase." }, { id: "s2e1l2", text: "Presented the app to classmates." }] }] },
  { id: "s3", kind: "experience", heading: "Volunteering", entries: [{ id: "s3e1", title: "Volunteer", organization: "Computing Society", dates: "2023", location: "", lines: [
    { id: "s3e1l1", text: "Helped with various tasks in the computing society." }] }] },
  { id: "s4", kind: "skills", heading: "Skills", entries: [{ id: "s4e1", title: "", organization: "", dates: "", location: "", lines: [{ id: "s4e1l1", text: "Python" }, { id: "s4e1l2", text: "Flutter" }] }] },
] };
const RESULT = {
  items: [
    { id: "s1e1l1", original: DOC.sections[0].entries[0].lines[0].text, improved: "Computer science student with Flutter project experience, interested in mobile development.", reason: "Clearer.", status: "improved", placeholders: [] },
    { id: "s2e1l1", original: DOC.sections[1].entries[0].lines[0].text, improved: "Developed a Flutter and Firebase attendance app used by [add number of users] students.", reason: "Stronger verb.", status: "improved", placeholders: ["[add number of users]"] },
    { id: "s2e1l2", original: "Presented the app to classmates.", reason: "Already clear.", status: "unchanged", placeholders: [] },
    { id: "s3e1l1", original: "Helped with various tasks in the computing society.", reason: "Not applied: the suggestion added information that isn't in your CV.", status: "blocked", placeholders: [],
      violations: [{ type: "responsibility", token: "Led" }, { type: "number", token: "20" }] },
  ],
  counts: { improved: 2, unchanged: 1, blocked: 1 },
};
const item = (id: string): any => RESULT.items.find((i: any) => i.id === id);

console.log("--- editing the extracted content (immutable, ids stay valid)");
{
  const edited = imp.setLine(DOC, "s2e1l2", "Presented the app to my classmates.");
  check("setLine changes one line and leaves the original document untouched",
    edited.sections[1].entries[0].lines[1].text === "Presented the app to my classmates." && DOC.sections[1].entries[0].lines[1].text === "Presented the app to classmates.");
  const added = imp.addLine(DOC, "s2e1");
  check("addLine adds an empty line with the next valid id (s2e1l3)", added.id === "s2e1l3" && added.document.sections[1].entries[0].lines.length === 3);
  const gap = imp.addLine(imp.removeLine(DOC, "s2e1l1"), "s2e1");
  check("addLine reuses a free id after a removal (no duplicates)", gap.id === "s2e1l1" && new Set(gap.document.sections[1].entries[0].lines.map((l: any) => l.id)).size === 2);
  const full = { id: "s9e1", title: "", organization: "", dates: "", location: "", lines: Array.from({ length: CV_DOCUMENT_LIMITS.maxLinesPerEntry }, (_, i) => ({ id: `s9e1l${i + 1}`, text: "x" })) };
  check("no new line beyond the server's per-entry limit", imp.nextLineId(full) === null);
  const withNew = imp.setLine(added.document, "s2e1l3", "Wrote the user guide.");
  check("an edited document with an added line passes the SERVER's document validator", validateCvDocument(imp.prepareDocument(withNew).document).ok === true);
  check("setHeading / setEntryField / removeEntry / removeSection",
    imp.setHeading(DOC, "s2", "Academic projects").sections[1].heading === "Academic projects" &&
    imp.setEntryField(DOC, "s3e1", "dates", "2023 - 2024").sections[2].entries[0].dates === "2023 - 2024" &&
    imp.removeEntry(DOC, "s3e1").sections[2].entries.length === 0 && imp.removeSection(DOC, "s4").sections.length === 3);
}

console.log("--- the request: only confirmed content, contact details removed");
{
  const messy = imp.setLine(imp.addLine(DOC, "s2e1").document, "s2e1l3", "   ");
  const withContact = imp.setLine(messy, "s2e1l2", "Presented the app to classmates; email amina.tariq@example.com or call +92 300 1234567.");
  const prepared = imp.prepareDocument(imp.removeEntry(withContact, "s3e1"));
  const json = JSON.stringify(prepared.document);
  check("empty lines, empty entries and empty sections are dropped", !json.includes('"s2e1l3"') && !json.includes('"s3"'), json.slice(0, 300));
  check("contact details are removed from the content that will be sent, and counted", !json.includes("example.com") && !json.includes("1234567") && json.includes("[email removed]") && prepared.removed === 2, prepared.removed);
  check("the browser and the server use the SAME contact scrub", serverExtract.scrubContactDetails === scrubContactDetails);
  check("checkDocument: valid content accepted", imp.checkDocument(imp.prepareDocument(DOC).document) === null);
  check("checkDocument: skills only -> nothing to improve (same rule as the server)", imp.checkDocument({ sections: [DOC.sections[3]] }) === imp.IMPROVE_MESSAGES.nothingToImprove);
  const many = { sections: [{ id: "s1", kind: "experience", heading: "E", entries: Array.from({ length: 7 }, (_, e) => ({ id: `s1e${e + 1}`, title: "", organization: "", dates: "", location: "",
    lines: Array.from({ length: 22 }, (_, l) => ({ id: `s1e${e + 1}l${l + 1}`, text: "Did a thing." })) })) }] };
  check("checkDocument: more than 150 rewritable lines rejected before sending", imp.checkDocument(many) === imp.IMPROVE_MESSAGES.tooManyLines);
  check("options: target role over 120 / job description over 5,000 rejected",
    imp.checkImproveOptions({ targetRole: "r".repeat(121), jobDescription: "" }) === imp.IMPROVE_MESSAGES.targetRole &&
    imp.checkImproveOptions({ targetRole: "", jobDescription: "j".repeat(5001) }) === imp.IMPROVE_MESSAGES.jobDescription &&
    imp.checkImproveOptions({ targetRole: "Junior developer", jobDescription: "" }) === null);
  const req = imp.buildImproveRequest(prepared.document, { targetRole: "  Junior developer ", jobDescription: "   " });
  check("request: both consent flags, trimmed role, blank job description and missing hints omitted",
    req.consent.geminiFreeTier === true && req.consent.noPermanentStorage === true && req.targetRole === "Junior developer" && !("jobDescription" in req) && !("hints" in req), req);
}

console.log("--- analysis hints (reused from the Analyze tab)");
{
  const analysis = { weakDescriptions: [{ excerpt: "Helped with tasks", problem: "Vague", suggestion: "s" }], improvements: [{ priority: "High", action: "Quantify impact", reason: "r" }],
    keywords: { present: ["Flutter"], missing: ["Git"] } };
  const hints = imp.hintsFromAnalysis(analysis);
  check("hints carry weak descriptions, improvement actions and missing keywords only",
    JSON.stringify(hints) === JSON.stringify({ weakDescriptions: [{ excerpt: "Helped with tasks", problem: "Vague" }], improvements: ["Quantify impact"], missingKeywords: ["Git"] }), hints);
  check("no analysis -> no hints", imp.hintsFromAnalysis(null) === undefined);
  check("hints are capped like the server (12 / 12 / 25)", (() => {
    const big = imp.hintsFromAnalysis({ weakDescriptions: Array(20).fill({ excerpt: "e", problem: "p" }), improvements: Array(20).fill({ action: "a" }), keywords: { missing: Array(40).fill("k") } });
    return big.weakDescriptions.length === 12 && big.improvements.length === 12 && big.missingKeywords.length === 25;
  })());
}

console.log("--- decisions: manual approval of every suggestion");
{
  let d: any = {};
  d = imp.decide(d, item("s2e1l1"), { choice: "accepted" });
  check("an improved suggestion can be accepted", d["s2e1l1"]?.choice === "accepted");
  const before = d;
  const tried = imp.decide(d, item("s3e1l1"), { choice: "accepted" });
  check("a BLOCKED suggestion can never be accepted (decision refused)", tried === before && !tried["s3e1l1"] && imp.canAccept(item("s3e1l1")) === false);
  check("blocked suggestions carry no text to accept", item("s3e1l1").improved === undefined && imp.finalText(item("s3e1l1"), { choice: "accepted" }) === item("s3e1l1").original);
  check("an 'unchanged' item cannot be 'accepted' either", imp.decide(d, item("s2e1l2"), { choice: "accepted" }) === d);
  d = imp.decide(d, item("s3e1l1"), { choice: "edited", text: "  Helped organise   the society's events.  " });
  check("the student may edit a blocked line themselves (whitespace tidied)", d["s3e1l1"]?.choice === "edited" && d["s3e1l1"].text === "Helped organise the society's events.");
  check("empty or over-long edits are refused", imp.decide(d, item("s2e1l2"), { choice: "edited", text: "   " }) === d && imp.decide(d, item("s2e1l2"), { choice: "edited", text: "x".repeat(801) }) === d);
  let p = imp.reviewProgress(RESULT, d);
  check("progress: only suggested changes need a decision (2); 1 reviewed; placeholder still to fill", p.total === 2 && p.reviewed === 1 && p.accepted === 1 && p.edited === 1 && p.placeholdersLeft === 1, p);
  const final = imp.applyDecisions(DOC, RESULT, d);
  const lines = final.sections.flatMap((s: any) => s.entries.flatMap((e: any) => e.lines.map((l: any) => l.text)));
  check("final content: accepted text, edited text, and ORIGINAL text for undecided lines",
    lines.includes(item("s2e1l1").improved) && lines.includes("Helped organise the society's events.") && lines.includes(item("s1e1l1").original) && lines.includes("Python"), lines);
  check("final content keeps titles, organisations, dates and skills exactly", final.sections[2].entries[0].organization === "Computing Society" && final.sections[2].entries[0].dates === "2023" && final.sections[1].entries[0].title === "Attendance App" && JSON.stringify(final.sections[3]) === JSON.stringify(DOC.sections[3]));
  d = imp.undecide(d, "s2e1l1");
  p = imp.reviewProgress(RESULT, d);
  check("undo returns a line to its original wording", p.reviewed === 0 && imp.finalText(item("s2e1l1"), d["s2e1l1"]) === item("s2e1l1").original);
  d = imp.decide(d, item("s2e1l1"), { choice: "edited", text: "Developed a Flutter and Firebase attendance app used by 120 students." });
  check("filling a placeholder with the student's real number clears it", imp.reviewProgress(RESULT, d).placeholdersLeft === 0);
  check("…and the edit warns (does not block) that '120' is new, so the student double-checks it",
    imp.editWarnings(item("s2e1l1").original, d["s2e1l1"].text, imp.lineContext(DOC, "s2e1l1")).some((v: any) => v.type === "number" && v.token === "120"));
  check("context: summary may use the whole CV, a bullet only its own entry",
    imp.lineContext(DOC, "s1e1l1").includes("Computing Society") && !imp.lineContext(DOC, "s2e1l1").includes("Computing Society"));
}

console.log("--- placeholders and plain text");
check("placeholders split for highlighting", JSON.stringify(imp.splitPlaceholders("Used by [add number of users] students.")) ===
  JSON.stringify([{ text: "Used by ", placeholder: false }, { text: "[add number of users]", placeholder: true }, { text: " students.", placeholder: false }]));
check("a bracket with digits is not highlighted as a placeholder", imp.splitPlaceholders("[add 500 users]").every((p: any) => !p.placeholder));
const plain = imp.documentToPlainText(DOC);
check("plain-text copy: headings, entries and bullet points in order", /^PROFILE\nComputer science student/.test(plain) && plain.includes("Attendance App\n• Built a student") && plain.includes("Volunteer — Computing Society | 2023"), plain);

console.log("--- client fallback messages match the server's quota wording");
{
  const realFetch = globalThis.fetch;
  const respond = (status: number, body: string, type = "text/html") => { globalThis.fetch = (async () => new Response(body, { status, headers: { "content-type": type } })) as any; };
  respond(429, "Too Many Requests", "text/plain");
  const cv429 = await postJSON("/api/cv-improve", {}, "f", { cv: true });
  const gen429 = await postJSON("/api/careers", {}, "f");
  check("429 without the server's JSON: neutral quota message (never guesses minute vs day); CV adds 'Your CV is safe.'",
    cv429.message === "Our free AI capacity is under heavy demand right now. Please try again later. Your CV is safe." &&
    gen429.message === "Our free AI capacity is under heavy demand right now. Please try again later.", [cv429, gen429]);
  respond(504, "<html>timeout</html>");
  const cv504 = await postJSON("/api/cv-extract", {}, "f", { cv: true });
  check("platform 5xx page: temporary message with 'Your CV is safe.'", cv504.message === "Something went wrong while processing your request. Please try again shortly. Your CV is safe.", cv504);
  const DAILY = "Our free AI capacity has reached its limit for today. Please come back tomorrow and try again. Thank you for your patience!";
  respond(429, JSON.stringify({ error: DAILY, code: "daily_quota" }), "application/json");
  const daily = await postJSON("/api/cv-improve", {}, "f", { cv: true });
  check("server's daily-quota message and code passed through unchanged (no suffix added)", daily.message === DAILY && daily.code === "daily_quota", daily);
  globalThis.fetch = realFetch;
  const apiSrc = readFileSync(new URL("../../src/lib/api.ts", import.meta.url), "utf8");
  check("old client wording removed", !/Too many requests right now|busy right now|on our side|took too long/.test(apiSrc));
}

console.log("--- rendering: workspace tabs");
const ws = renderToStaticMarkup(h(CvWorkspace, { runShared: () => null, cooldownSeconds: 0 }));
check("tablist with Analyze (selected) and Improve tabs, wired to their panels",
  /role="tablist"[^>]*aria-label="CV tools"/.test(ws) && /id="cv-tab-analyze"[^>]*aria-selected="true"[^>]*aria-controls="cv-panel-analyze"/.test(ws) &&
  /id="cv-tab-improve"[^>]*aria-selected="false"[^>]*aria-controls="cv-panel-improve"[^>]*tabindex="-1"/.test(ws), ws.slice(0, 600));
check("Analyze panel shown first; Improve panel hidden and not mounted until opened",
  /id="cv-panel-analyze"[^>]*>/.test(ws) && !/id="cv-panel-analyze"[^>]*hidden/.test(ws) && /id="cv-panel-improve"[^>]*hidden=""[^>]*><\/div>/.test(ws));
check("Analyze tab still renders the unchanged CV Analyzer form", text(ws).includes("1. Upload your CV") && text(ws).includes("3. Privacy and consent") && ws.includes('id="cv-file-input"'));

console.log("--- rendering: Improve tab, step 1 (consent BEFORE any extraction)");
const page = renderToStaticMarkup(h(CvImprover, { runShared: () => null, cooldownSeconds: 0 }));
const pt = text(page);
check("one h1; steps shown; upload panel uses its own ids (no duplicates with the Analyze tab)",
  (page.match(/<h1\b/g) ?? []).length === 1 && pt.includes("1. Read your CV") && page.includes('id="cv-improve-file-input"') && !page.includes('id="cv-file-input"'));
check("consent says PDF/photo files are sent to Google Gemini as the original file, INCLUDING contact details",
  pt.includes("PDF and photo uploads are sent as the original file") && pt.includes("including any contact details in it") && pt.includes("Google's Gemini API (free tier)"));
check("consent says contact details are NOT removed from PDF/image files before upload",
  pt.includes("They are not removed from PDF or image files before upload"));
check("never claims contact details are never sent / removed before upload", !/contact details (are|will) never (be )?sent|never sent to Google|removed before (they are )?(upload|sent to Google)/i.test(pt.replace("They are not removed from PDF or image files before upload", "")));
check("extracted content / improvement requests: honest, with 'can miss details'", pt.includes("leaves out your name and contact details") && pt.includes("Automatic detection can miss details"));
check("consent checkbox unchecked; Read button disabled until upload + consent", /id="cv-improve-consent"(?![^>]*checked)/.test(page) && /<button[^>]*disabled=""[^>]*>[^]*?Read my CV/.test(page) && pt.includes("Upload your CV to continue."));
check("free AI capacity note: shared by everyone, limited, waits / daily limit; never 'unlimited'",
  page.includes('data-testid="cv-capacity-note"') && pt.includes("limited and shared by everyone using CareerLens") && pt.includes("daily limit") && !/unlimited/i.test(pt));
check("cooldown shows on the Read button", text(renderToStaticMarkup(h(CvImprover, { runShared: () => null, cooldownSeconds: 7 }))).includes("Try again in 7s"));

// A workspace with a CV already uploaded and analysed in the Analyze tab.
const upload = { kind: "pdf", name: "my-cv.pdf", bytes: 2000, data: "x", previewUrl: "blob:x" };
const analysisResult = { weakDescriptions: [], improvements: [{ priority: "High", action: "Quantify", reason: "r" }], keywords: { present: [], missing: [] } };
const fakeWs = (analysedUpload: any) => ({
  cv: { upload, processing: false, error: null, redact: true, redaction: null, prepared: { kind: "pdf", data: "x", bytes: 2000 }, handleFiles: async () => {}, removePage: noop, movePage: noop, clear: noop, setRedact: noop },
  analysis: { result: analysisResult, uploadId: uploadIdOf(analysedUpload) }, setAnalysis: noop, jobDescription: "", setJobDescription: noop,
});
const reused = text(renderToStaticMarkup(h(CvImprover, { runShared: () => null, cooldownSeconds: 0, workspace: fakeWs(upload) })));
check("reuses the CV uploaded in Analyze (no second upload) and says its analysis will be used",
  reused.includes("Using the CV you already uploaded ( my-cv.pdf )") && reused.includes("Its analysis will be used to focus the suggestions") && reused.includes("Please confirm the privacy notice"), reused.slice(0, 300));
const other = text(renderToStaticMarkup(h(CvImprover, { runShared: () => null, cooldownSeconds: 0, workspace: fakeWs({ kind: "pdf" }) })));
check("an analysis of a DIFFERENT upload is not reused", other.includes("Using the CV you already uploaded") && !other.includes("Its analysis will be used"));

console.log("--- rendering: content editor");
const ed = renderToStaticMarkup(h(CvContentEditor, { document: DOC, unverified: new Set(["s2e1l2", "s3e1"]), disabled: false, onChange: noop }));
const et = text(ed);
check("every field and line is labelled", (ed.match(/<label[^>]*for="cv-edit-/g) ?? []).length === (ed.match(/id="cv-edit-[^"]*"(?=[^>]*(?:class="cl-input))/g) ?? []).length && ed.includes('for="cv-edit-s2e1l1"'));
check("items not found word for word are flagged and linked to their field", (et.match(/Please check: this wasn't found word for word/g) ?? []).length === 2 && ed.includes('aria-describedby="cv-edit-s2e1l2-flag"'));
check("skills are marked as never rewritten; summary shows no title/date fields", et.includes("They are never rewritten.") && !ed.includes('id="cv-edit-s1e1-title"'));
check("editor headings are h3 (under the step's h2)", !/<h[124]\b/.test(ed) && /<h3\b/.test(ed));

console.log("--- rendering: suggestions (comparison and approval)");
const sg = renderToStaticMarkup(h(CvSuggestions, { document: DOC, result: RESULT, decisions: {}, disabled: false, onDecide: noop, onUndo: noop }));
// One chunk per suggestion card (cards may contain nested lists).
const card = (status: string) => sg.split(/(?=<li class="cl-card)/).filter((c: string) => c.includes(`data-status="${status}"`));
const improvedCard = card("improved")[1] ?? "", blockedCard = card("blocked")[0] ?? "", unchangedCard = card("unchanged")[0] ?? "";
check("improved: original AND suggested side by side, with Accept, Keep original and Edit",
  text(improvedCard).includes("Your original") && text(improvedCard).includes("Suggested") && ["Accept", "Keep original", "Edit"].every((b) => new RegExp(`<button[^>]*>(?:<svg[^]*?</svg>)?${b}</button>`).test(improvedCard)), text(improvedCard));
check("placeholders highlighted, with a 'never guess' note", improvedCard.includes("<mark") && improvedCard.includes("[add number of users]</mark>") && text(improvedCard).includes("Never guess."));
check("blocked: clearly labelled, reasons listed in plain words, NO Accept button, NO suggested text",
  text(blockedCard).includes("Suggestion blocked") && text(blockedCard).includes("can't be accepted") && text(blockedCard).includes("a higher level of responsibility than your original wording: “Led”") &&
  text(blockedCard).includes("a number that isn't in your CV: “20”") && !/>Accept</.test(blockedCard) && !text(blockedCard).includes("Suggested ") && text(blockedCard).includes("Edit it yourself"), text(blockedCard));
check("unchanged: no Accept button; can still be edited", text(unchangedCard).includes("No change needed") && !/>Accept</.test(unchangedCard) && />Edit</.test(unchangedCard));
check("no 'accept all' shortcut anywhere (every suggestion needs its own decision)", !/accept all/i.test(text(sg)) && !/accept all/i.test(readFileSync(new URL("../../src/features/cv/CvImprover.tsx", import.meta.url), "utf8")));
check("filters with counts and aria-pressed", /aria-pressed="true"[^>]*>All <span[^>]*>\(4\)/.test(sg) && sg.includes("Blocked <span") && /To review <span[^>]*>\(2\)/.test(sg));
const decided = text(renderToStaticMarkup(h(CvSuggestions, { document: DOC, result: RESULT, decisions: { s2e1l1: { choice: "accepted" }, s3e1l1: { choice: "edited", text: "Helped organise events." } }, disabled: false, onDecide: noop, onUndo: noop })));
check("decisions shown (Accepted / Edited by you) with Undo", decided.includes("Accepted") && decided.includes("Edited by you") && decided.includes("Your edited version Helped organise events.") && decided.includes("Undo decision"));

console.log("--- Analyze tab unchanged; results offer the Improve tab");
const withImprove = text(renderToStaticMarkup(h(CvResults, { analysis: { candidateStage: "Student", overallScore: 70, overallSummary: "s", categoryScores: { contentQuality: { score: 1, explanation: "" }, completeness: { score: 1, explanation: "" }, careerRelevance: { score: 1, explanation: "" }, professionalPresentation: { score: 1, explanation: "" } },
  strengths: [], weaknesses: [], missingSections: [], languageIssues: [], weakDescriptions: [], formattingIssues: [], ats: { estimatedScore: 1, summary: "", parsingRisks: [] }, keywords: { present: [], missing: [] }, improvements: [] }, onStartOver: noop, onImprove: noop })));
check("results offer 'Improve this CV's wording' next to 'Analyze another CV'", withImprove.includes("Improve this CV's wording") && withImprove.includes("Analyze another CV"));
const standalone = renderToStaticMarkup(h(CvAnalyzer, { runShared: () => null, cooldownSeconds: 0 }));
check("CV Analyzer still renders standalone with its own state (same ids and steps)", standalone.includes('id="cv-file-input"') && standalone.includes('id="cv-consent"') && text(standalone).includes("Analyze my CV"));
const analyzerSrc = readFileSync(new URL("../../src/features/cv/CvAnalyzer.tsx", import.meta.url), "utf8");
check("Analyzer: no retry offered when the free DAILY quota is used up", analyzerSrc.includes('failure.code !== "daily_quota"'));

console.log("--- scope and privacy");
const cvDir = new URL("../../src/features/cv/", import.meta.url);
const sources = readdirSync(cvDir, { recursive: true }).filter((p: any) => /\.(ts|tsx)$/.test(String(p)))
  .map((p: any) => readFileSync(new URL(String(p).replace(/\\/g, "/"), cvDir), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
check("no permanent storage in CV code: never localStorage or IndexedDB; sessionStorage only through cvSession.ts (and cvPage.ts's read-only page check)",
  !/localStorage|indexedDB/.test(sources) && (sources.match(/sessionStorage/g) ?? []).length === ["cvSession.ts", "cvPage.ts"].reduce((n, f) => n + (readFileSync(new URL(f, cvDir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").match(/sessionStorage/g) ?? []).length, 0));
check("PDF (Stage 5C): jsPDF only loaded on demand in lib/pdf.ts, never statically imported", (sources.match(/jspdf/gi) ?? []).length >= 1 && !/^import [^;]*from "jspdf"/m.test(sources));
check("only the existing CV endpoints are called", [...sources.matchAll(/"\/api\/[a-z-]+"/g)].map((m) => m[0]).every((u) => ['"/api/cv-analyze"', '"/api/cv-extract"', '"/api/cv-improve"'].includes(u)));
const app = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
check("App mounts the CV workspace (kept mounted, hidden) with the shared coordinator", app.includes('<div hidden={activeTab !== "cv"}>') && app.includes("<CvWorkspace runShared={requests.runShared}"));
check("Landing Page not touched by Stage 5B", !/CvWorkspace|CV Improver|cv-improve/.test(readFileSync(new URL("../../src/components/LandingPage.tsx", import.meta.url), "utf8")));

console.log("--- before/after comparison (read-only)");
{
  const cmp = await import(`${root}/src/features/cv/lib/compare.ts`);
  const CvCompare = (await import(`${root}/src/features/cv/CvCompare.tsx`)).default;
  const d = imp.decide(imp.decide(imp.decide({}, item("s2e1l1"), { choice: "accepted" }), item("s1e1l1"), { choice: "original" }), item("s3e1l1"), { choice: "removed" });
  const after = imp.applyDecisions(DOC, RESULT, d);
  const c = cmp.compareDocuments(DOC, after);
  const lines = c.sections.flatMap((s: any) => s.entries.flatMap((e: any) => e.lines));
  const byId = (id: string) => lines.find((l: any) => l.id === id);
  check("accepted line: changed, with the student's checked text as 'before'",
    byId("s2e1l1").change === "changed" && byId("s2e1l1").before === DOC.sections[1].entries[0].lines[0].text && byId("s2e1l1").after.includes("[add number of users]"));
  check("kept original: unchanged; removed line: removed (after = null); undecided line: unchanged",
    byId("s1e1l1").change === "unchanged" && byId("s3e1l1").change === "removed" && byId("s3e1l1").after === null && byId("s2e1l2").change === "unchanged");
  check("skills compared as one joined line; titles/organisations/dates shown once as context",
    byId("s4e1-skills").before === "Python, Flutter" && byId("s4e1-skills").change === "unchanged" &&
    c.sections.find((s: any) => s.id === "s3").entries[0].heading === "Volunteer — Computing Society" && c.sections.find((s: any) => s.id === "s3").entries[0].meta === "2023");
  check("counts and summary text", c.counts.changed === 1 && c.counts.removed === 1 && c.counts.unchanged === 3 &&
    cmp.describeComparison(c.counts) === "1 line changed · 1 removed · 3 unchanged", c.counts);
  check("no decisions: everything unchanged", cmp.compareDocuments(DOC, imp.applyDecisions(DOC, RESULT, {})).counts.changed === 0);
  const view = renderToStaticMarkup(h(CvCompare, { before: DOC, after }));
  check("comparison labels 'before' as the checked content from step 2, not the uploaded file",
    text(view).includes("as you confirmed it in step 2") && text(view).includes("It is not the original uploaded file") && text(view).includes("Before · checked content (step 2)"));
  check("comparison marks changed and removed lines, highlights placeholders, text direction automatic",
    view.includes('data-change="changed"') && view.includes('data-change="removed"') && text(view).includes("Removed from your CV") && view.includes("<mark") && view.includes('dir="auto"'));
  check("comparison is read-only (no buttons, inputs or decisions)", !/<button|<input|<textarea/.test(view));
  const src = readFileSync(new URL("../../src/features/cv/CvImprover.tsx", import.meta.url), "utf8");
  check("Improver: 'Updated CV' stays the default view; compare is an extra toggle; line-by-line review unchanged",
    src.includes('useState<"updated" | "compare">(() => saved?.finalView ?? "updated")') && src.includes('"Compare before and after"') && src.includes("<CvSuggestions document={suggestions.document}"));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
