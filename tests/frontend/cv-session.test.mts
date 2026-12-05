// CV Workspace persistence (src/features/cv/cvSession.ts and the workspace
// using it): sessionStorage only, own key, no expiry, text-based work only,
// never the file or consent, size guard, safe restore. sessionStorage is a stub.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const { readFileSync, readdirSync } = await import("node:fs");
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const S = await import(`${root}/src/features/cv/cvSession.ts`);
const P = await import(`${root}/src/features/cv/cvPage.ts`);
const Lazy = await import(`${root}/src/features/cv/LazyCvWorkspace.tsx`);
const CvImprover = (await import(`${root}/src/features/cv/CvImprover.tsx`)).default;
const CvAnalyzer = (await import(`${root}/src/features/cv/CvAnalyzer.tsx`)).default;
const CvSuggestions = (await import(`${root}/src/features/cv/CvSuggestions.tsx`)).default;
const CvWorkspace = (await import(`${root}/src/features/cv/CvWorkspace.tsx`)).default;

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)?.slice(0, 400)}`); };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const h = React.createElement;
const noop = () => {};

const mem = new Map<string, string>();
const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
(globalThis as any).sessionStorage = storage;

const DOC = { sections: [
  { id: "s1", kind: "summary", heading: "Profile", entries: [{ id: "s1e1", title: "", organization: "", dates: "", location: "", lines: [{ id: "s1e1l1", text: "Student interested in mobile apps." }] }] },
  { id: "s2", kind: "projects", heading: "Projects", entries: [{ id: "s2e1", title: "Attendance App", organization: "", dates: "2024", location: "", lines: [
    { id: "s2e1l1", text: "Built an attendance app." }, { id: "s2e1l2", text: "Presented it to classmates." }] }] },
] };
const RESULT = {
  items: [
    { id: "s1e1l1", original: "Student interested in mobile apps.", improved: "Computing student focused on mobile apps.", reason: "Clearer.", status: "improved", placeholders: [] },
    { id: "s2e1l1", original: "Built an attendance app.", improved: "Developed an attendance app for [add number of users] students.", reason: "Stronger.", status: "improved", placeholders: ["[add number of users]"] },
    { id: "s2e1l2", original: "Presented it to classmates.", reason: "Fine.", status: "unchanged", placeholders: [] },
  ],
  counts: { improved: 2, unchanged: 1, blocked: 0 },
};
const ANALYSIS = {
  candidateStage: "Student", overallScore: 72, overallSummary: "A solid start.",
  categoryScores: { contentQuality: { score: 70, explanation: "ok" }, completeness: { score: 60, explanation: "ok" }, careerRelevance: { score: 75, explanation: "ok" }, professionalPresentation: { score: 80, explanation: "ok" } },
  strengths: ["Clear projects"], weaknesses: ["Few numbers"], missingSections: [], languageIssues: [], weakDescriptions: [{ excerpt: "Built an attendance app.", problem: "Vague", suggestion: "Add scope" }],
  formattingIssues: [], ats: { estimatedScore: 65, summary: "Readable", parsingRisks: [] }, keywords: { present: ["Flutter"], missing: ["Git"] },
  improvements: [{ priority: "High", action: "Quantify results", reason: "Impact" }],
};
const CONTACT = { name: "Amina Tariq", headline: "", email: "amina@example.com", phone: "0300 1234567", location: "Lahore", links: "" };
const IMPROVER = {
  extraction: { document: DOC, unverified: ["s2e1l2"], verified: true, removedContactDetails: 1, sourceId: "u-abc", sourceName: "my-cv.pdf" },
  targetRole: "Junior mobile developer", useAnalysis: false,
  suggestions: { document: DOC, result: RESULT, usedAnalysis: true },
  decisions: { s1e1l1: { choice: "accepted" } }, edits: { s2e1l1: "Developed an attendance app for 40 stud" },
  contact: CONTACT, finalView: "compare",
};
const SAVED = {
  tab: "improve", improveOpened: true, pageOpen: true, jobDescription: "Junior Flutter developer role",
  source: { id: "u-abc", kind: "pdf", name: "my-cv.pdf" },
  analysis: { result: ANALYSIS, uploadId: "u-abc" },
  improver: IMPROVER,
};

console.log("--- key, storage and no expiry");
check("key is careerlens:cv:v1", S.CV_SESSION_KEY === "careerlens:cv:v1", S.CV_SESSION_KEY);
check("size guard is about 1.5 MB", S.CV_SESSION_MAX_CHARS === 1_500_000, S.CV_SESSION_MAX_CHARS);
mem.set("careerlens:session:v1", "SESSION"); mem.set("careerlens:tools:v1", "TOOLS"); mem.set("careerlens:finder-draft:v1", "DRAFT");
check("save writes the CV key", S.saveCvSession(SAVED) === "saved" && mem.has(S.CV_SESSION_KEY), [...mem.keys()]);
const raw = JSON.parse(mem.get(S.CV_SESSION_KEY)!);
check("stored as { version: 1, ... } with no time stamp or expiry", raw.version === 1 && !("savedAt" in raw) && !("expires" in raw), Object.keys(raw));
const back = S.loadCvSession();
check("round trip restores every saved part", eq(back, S.parseCvSession({ version: 1, ...SAVED })) && back?.tab === "improve" && back?.jobDescription === SAVED.jobDescription &&
  back?.analysis?.uploadId === "u-abc" && back?.analysis?.result.overallScore === 72 && back?.improver?.extraction?.document.sections[1].entries[0].lines[1].text === "Presented it to classmates." &&
  eq(back?.improver?.decisions, IMPROVER.decisions) && eq(back?.improver?.edits, IMPROVER.edits) && eq(back?.improver?.contact, CONTACT) && back?.improver?.targetRole === IMPROVER.targetRole &&
  back?.improver?.suggestions?.result.items.length === 3 && back?.improver?.finalView === "compare" && back?.improver?.useAnalysis === false, back);
check("consent and the 'I've checked this content' tick are not part of the saved data",
  !/consent|reviewed/i.test(mem.get(S.CV_SESSION_KEY)!), Object.keys(raw.improver));
check("the daily-limit lock is not part of the saved data", !/daily|quota|"locked"/i.test(mem.get(S.CV_SESSION_KEY)!), null);
S.clearCvSession();
check("Clear CV data removes only the CV key (Career Finder, draft and tool data untouched)",
  !mem.has(S.CV_SESSION_KEY) && mem.get("careerlens:session:v1") === "SESSION" && mem.get("careerlens:tools:v1") === "TOOLS" && mem.get("careerlens:finder-draft:v1") === "DRAFT", [...mem.keys()]);
check("nothing saved -> null", S.loadCvSession() === null, null);
const empty = { tab: "analyze", improveOpened: false, pageOpen: true, jobDescription: "  ", source: null, analysis: null, improver: null };
check("empty work is never written (a fresh tab stays empty)", S.saveCvSession(empty) === "cleared" && !mem.has(S.CV_SESSION_KEY), null);
const emptyImprover = { ...empty, improver: { extraction: null, targetRole: "", useAnalysis: true, suggestions: null, decisions: {}, edits: {}, contact: { name: "", headline: "", email: "", phone: "", location: "", links: "" }, finalView: "updated" } };
check("an untouched Improve tab counts as empty too", S.isEmptyCv(emptyImprover) === true, null);
S.saveCvSession(SAVED);
check("emptying the work later removes the saved copy (storage follows the screen)", S.saveCvSession(empty) === "cleared" && !mem.has(S.CV_SESSION_KEY), null);
const cvSrc = readFileSync(new URL("../../src/features/cv/cvSession.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
check("cvSession.ts uses sessionStorage only (never localStorage or IndexedDB) and has no expiry", cvSrc.includes("sessionStorage") && !/localStorage|indexedDB|savedAt|MAX_AGE|expire/i.test(cvSrc), null);

console.log("--- the original file is never saved");
{
  const withFile = { ...SAVED, source: { id: "u-abc", kind: "pdf", name: "my-cv.pdf", data: "JVBERi0xLjQK", previewUrl: "blob:x", text: "Amina's DOCX text", pages: [{ image: { data: "iVBOR" } }] } };
  S.saveCvSession(S.parseCvSession({ version: 1, ...withFile })!);
  const stored = mem.get(S.CV_SESSION_KEY)!;
  check("file data, preview URLs, DOCX text and page images are dropped (only id, kind and name kept)",
    !/JVBERi0|blob:|DOCX text|iVBOR|"data"|"pages"|previewUrl/.test(stored) && eq(JSON.parse(stored).source, { id: "u-abc", kind: "pdf", name: "my-cv.pdf" }), JSON.parse(stored).source);
  const wsSrc = readFileSync(new URL("../../src/features/cv/workspaceState.ts", import.meta.url), "utf8");
  check("the workspace saves only a description of the file (random id, kind, name)",
    /return \{ id: uploadIdOf\(upload\), kind: upload\.kind, name: describeUpload\(upload\) \};/.test(wsSrc), null);
  S.clearCvSession();
}

console.log("--- upload ids");
{
  const a = { kind: "pdf" }, b = { kind: "pdf" };
  check("the same upload object always has the same id", S.uploadIdOf(a) === S.uploadIdOf(a), null);
  check("a different upload (even with the same content) gets a different id", S.uploadIdOf(a) !== S.uploadIdOf(b), null);
  check("ids are random, not derived from the file", /^u-[0-9a-f]{24}$/.test(S.uploadIdOf(a)) && S.randomUploadId() !== S.randomUploadId(), S.uploadIdOf(a));
}

console.log("--- invalid data handled safely");
const load = (v: unknown) => { mem.set(S.CV_SESSION_KEY, typeof v === "string" ? v : JSON.stringify(v)); return S.loadCvSession(); };
check("corrupt JSON -> null and removed, no throw", load("{nope") === null && !mem.has(S.CV_SESSION_KEY), null);
check("wrong version -> null and removed", load({ ...SAVED, version: 2 }) === null && !mem.has(S.CV_SESSION_KEY), null);
const badAnalysis = load({ version: 1, ...SAVED, analysis: { result: { overallScore: "high" }, uploadId: "u-abc" } });
check("a broken analysis is dropped; the rest is kept", badAnalysis?.analysis === null && badAnalysis?.improver?.extraction !== null && badAnalysis?.jobDescription === SAVED.jobDescription, badAnalysis);
const badDoc = load({ version: 1, ...SAVED, improver: { ...IMPROVER, extraction: { ...IMPROVER.extraction, document: { sections: [{ id: 5 }] } } } });
check("broken CV content is dropped together with suggestions based on it", badDoc?.improver?.extraction === null && badDoc?.improver?.suggestions === null && badDoc?.improver?.contact.name === "Amina Tariq", badDoc?.improver);
const odd = load({ version: 1, ...SAVED, tab: "settings", improver: { ...IMPROVER, decisions: { s1e1l1: { choice: "maybe" }, nope: { choice: "accepted" }, s2e1l2: { choice: "edited", text: "  " }, s2e1l1: { choice: "removed" } },
  edits: { nope: "x", s2e1l2: 7, s1e1l1: "Typing" }, finalView: "grid", contact: { ...CONTACT, name: "n".repeat(500), email: 42 } } });
check("unknown tab -> Analyze; unknown view -> Updated CV", odd?.tab === "analyze" && odd?.improver?.finalView === "updated", [odd?.tab, odd?.improver?.finalView]);
check("invalid or unknown decisions and edits are skipped; valid ones kept",
  eq(odd?.improver?.decisions, { s2e1l1: { choice: "removed" } }) && eq(odd?.improver?.edits, { s1e1l1: "Typing" }), [odd?.improver?.decisions, odd?.improver?.edits]);
check("contact details: wrong types emptied, text clipped to the PDF form's limits", odd?.improver?.contact.name.length === 80 && odd?.improver?.contact.email === "", odd?.improver?.contact);
const partial = load({ version: 1, jobDescription: "Only a job description" });
check("partial data: missing parts restore as empty", partial?.jobDescription === "Only a job description" && partial?.analysis === null && partial?.source === null && partial?.improver === null && partial?.tab === "analyze", partial);
(globalThis as any).sessionStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("quota"); }, removeItem: () => { throw new Error("x"); } };
let threw = false, outcome = "";
try { outcome = S.saveCvSession(SAVED); S.clearCvSession(); check("load with failing storage -> null", S.loadCvSession() === null, null); } catch { threw = true; }
check("failing storage (private mode, quota): never throws, reported as 'failed'", !threw && outcome === "failed", outcome);
(globalThis as any).sessionStorage = storage;
mem.clear();

console.log("--- size guard");
{
  mem.set("careerlens:session:v1", "SESSION"); mem.set("careerlens:tools:v1", "TOOLS");
  S.saveCvSession(SAVED);
  const big = { ...SAVED, jobDescription: "x".repeat(S.CV_SESSION_MAX_CHARS) };
  check("over the guard: reported as 'too-large', nothing written", S.saveCvSession(big) === "too-large", null);
  check("over the guard: the older copy is removed too (a refresh never brings back outdated work)", !mem.has(S.CV_SESSION_KEY), null);
  check("over the guard: other CareerLens data untouched", mem.get("careerlens:session:v1") === "SESSION" && mem.get("careerlens:tools:v1") === "TOOLS", [...mem.keys()]);
  check("back under the guard: saved again", S.saveCvSession(SAVED) === "saved" && mem.has(S.CV_SESSION_KEY), null);
  mem.clear();
}

console.log("--- the CV page reopens after a refresh");
S.saveCvSession({ ...SAVED, pageOpen: true });
check("CV page was open -> reopened", P.cvPageWasOpen() === true, null);
S.saveCvSession({ ...SAVED, pageOpen: false });
check("another page was open -> not forced", P.cvPageWasOpen() === false, null);
mem.clear();
check("nothing saved -> not forced", P.cvPageWasOpen() === false, null);
const appSrc = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
check("App: a Career Finder session's page wins; otherwise the CV page reopens if it was open",
  appSrc.includes('restored?.activeTab ?? (cvPageWasOpen() ? "cv" : "finder")') && appSrc.includes('pageOpen={activeTab === "cv"}'), null);

console.log("--- restoring fills the screen and sends nothing");
const mustNotSend = () => { throw new Error("must not send"); };
const restoredWs = (improver: unknown, extra: object = {}) => ({
  cv: { upload: null, processing: false, error: null, redact: true, redaction: null, prepared: null, handleFiles: async () => {}, removePage: noop, movePage: noop, clear: noop, setRedact: noop },
  analysis: { result: ANALYSIS, uploadId: "u-abc" }, setAnalysis: noop, jobDescription: SAVED.jobDescription, setJobDescription: noop,
  dailyQuotaReached: false, setDailyQuotaReached: noop, sourceId: "u-abc", restoredSource: SAVED.source,
  restored: { ...SAVED, improver }, reportImprover: noop, epoch: { current: 0 }, ...extra,
});
{
  const page = renderToStaticMarkup(h(CvImprover, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs(IMPROVER) }));
  const t = text(page);
  check("suggestions step restored: counts, progress and the accepted decision", t.includes("Review each suggestion") && t.includes("1 of 2 suggested changes reviewed") && t.includes("Accepted"), t.slice(0, 300));
  check("an open suggestion edit is restored with its half-typed text", page.includes("Developed an attendance app for 40 stud</textarea>"), null);
  check("contact details for the PDF restored", page.includes('value="Amina Tariq"') && page.includes('value="amina@example.com"'), null);
  check("the chosen final view (compare) restored", /aria-pressed="true"[^>]*>Compare before and after/.test(page), null);
  const step2 = renderToStaticMarkup(h(CvImprover, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs({ ...IMPROVER, suggestions: null, decisions: {}, edits: {} }) }));
  check("content step restored: edited content, target role, flagged line", text(step2).includes("Check your CV content") && step2.includes('value="Junior mobile developer"') && step2.includes("Presented it to classmates.") && step2.includes('aria-describedby="cv-edit-s2e1l2-flag"'), null);
  check("the 'I've checked this content' tick starts unticked (Suggest button disabled)",
    /id="cv-improve-reviewed"(?![^>]*checked)/.test(step2) && /<button[^>]*disabled=""[^>]*>[^]*?Suggest improvements/.test(step2), null);
  check("the same CV's analysis stays linked after a refresh (random upload id)", step2.includes('id="cv-improve-use-analysis"'), null);
  const otherSource = renderToStaticMarkup(h(CvImprover, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs({ ...IMPROVER, suggestions: null }, { analysis: { result: ANALYSIS, uploadId: "u-other" } }) }));
  check("an analysis of a different upload is not linked", !otherSource.includes('id="cv-improve-use-analysis"'), null);
  const step1 = renderToStaticMarkup(h(CvImprover, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs(null) }));
  const t1 = text(step1);
  check("Read again needs the file: re-upload note naming the earlier file; Read button disabled",
    step1.includes('data-testid="cv-improve-reupload-note"') && t1.includes("please upload it again") && t1.includes("my-cv.pdf") && t1.includes("Upload your CV again to continue.") &&
    /<button[^>]*disabled=""[^>]*>[^]*?Read my CV/.test(step1), t1.slice(0, 400));
  check("Improve consent starts unticked", /id="cv-improve-consent"(?![^>]*checked)/.test(step1), null);
}
{
  const withResult = text(renderToStaticMarkup(h(CvAnalyzer, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs(null) })));
  check("Analyze: the saved analysis is shown again (no request)", withResult.includes("72") && withResult.includes("A solid start.") && withResult.includes("Analyze another CV"), withResult.slice(0, 300));
  const noResult = renderToStaticMarkup(h(CvAnalyzer, { runShared: mustNotSend, cooldownSeconds: 0, workspace: restoredWs(null, { analysis: null }) }));
  const tn = text(noResult);
  check("Analyze again needs the file: re-upload note, job description kept, Analyze disabled, consent unticked",
    noResult.includes('data-testid="cv-reupload-note"') && tn.includes("please upload it again") && tn.includes("Your job description was kept.") && noResult.includes("Junior Flutter developer role</textarea>") &&
    /<button[^>]*disabled=""[^>]*>[^]*?Analyze my CV/.test(noResult) && /id="cv-consent"(?![^>]*checked)/.test(noResult), tn.slice(0, 400));
}

console.log("--- privacy explanation and Clear CV data");
{
  const KEPT = "Your CV's text, results and edits are kept in this browser tab so a refresh or interruption doesn't lose your work. They are removed when you close the tab or use Clear CV data. Your original file is never saved.";
  check("the approved privacy explanation, word for word", S.CV_KEPT_IN_TAB_TEXT === KEPT, S.CV_KEPT_IN_TAB_TEXT);
  const ws = renderToStaticMarkup(h(CvWorkspace, { runShared: mustNotSend, cooldownSeconds: 0 }));
  const tw = text(ws);
  check("CV page shows the explanation and a Clear CV data button", tw.includes(KEPT) && ws.includes('data-testid="cv-clear-data"') && tw.includes("Clear CV data"), null);
  check("both consent notices include it and still say CareerLens doesn't permanently store the CV",
    (tw.match(/does not permanently store your CV\. Your CV's text, results and edits are kept in this browser tab/g) ?? []).length >= 1, null);
  const improverPage = text(renderToStaticMarkup(h(CvImprover, { runShared: mustNotSend, cooldownSeconds: 0 })));
  check("Improve consent notice includes it", improverPage.includes(`does not permanently store your CV. ${KEPT}`), null);
  check("old 'until you start over' wording is gone", !/until you start over or close it/.test(tw + improverPage), null);
  const wsSrc = readFileSync(new URL("../../src/features/cv/CvWorkspace.tsx", import.meta.url), "utf8");
  check("Clear asks for confirmation first and names what stays (Career Finder, Skill Gap, Roadmap)",
    wsSrc.includes("Clear your CV data from this tab?") && wsSrc.includes("Yes, clear CV data") && wsSrc.includes("Career Finder, Skill Gap and Roadmap work aren't affected"), null);
  check("Clear removes the saved copy, resets both tabs (new keys) and returns to Analyze",
    /workspace\.clearAll\?\.\(\);[\s\S]*setTab\("analyze"\);[\s\S]*setResetKey\(\(k\) => k \+ 1\)/.test(wsSrc) && wsSrc.includes("key={`a${resetKey}`}") && wsSrc.includes("key={`i${resetKey}`}"), null);
}

console.log("--- saving: when, what, and where");
{
  const ws = readFileSync(new URL("../../src/features/cv/workspaceState.ts", import.meta.url), "utf8");
  check("saved about 300 ms after a change", ws.includes("export const CV_SAVE_DELAY_MS = 300;") && ws.includes("setTimeout(flush, CV_SAVE_DELAY_MS)"), null);
  check("written at once when the tab is hidden or the page is left", ws.includes('document.visibilityState === "hidden") flush()') && ws.includes('window.addEventListener("pagehide", flush)'), null);
  check("clearAll removes the saved copy, cancels a pending save and blocks late responses (epoch)",
    /const clearAll = useCallback\(\(\) => \{\s*epoch\.current \+= 1;\s*if \(timer\.current\) \{ clearTimeout/.test(ws) && ws.includes("clearCvSession();"), null);
  check("the daily-limit lock stays memory-only (not in the saved data)", ws.includes("useState(false)") && !/dailyQuotaReached[^\n]*latest|latest[^\n]*dailyQuotaReached/.test(ws), null);
  const workspaceSrc = readFileSync(new URL("../../src/features/cv/CvWorkspace.tsx", import.meta.url), "utf8");
  const analyzerSrc = readFileSync(new URL("../../src/features/cv/CvAnalyzer.tsx", import.meta.url), "utf8");
  const improverSrc = readFileSync(new URL("../../src/features/cv/CvImprover.tsx", import.meta.url), "utf8");
  check("only the CV Workspace saves (standalone Analyzer/Improver keep memory-only state)",
    workspaceSrc.includes("useCvWorkspaceState({ persist: true })") && analyzerSrc.includes("const own = useCvWorkspaceState();") && improverSrc.includes("const own = useCvWorkspaceState();"), null);
  check("late responses after Clear CV data are ignored in both tabs",
    analyzerSrc.includes("if (ws.epoch?.current !== epoch) return;") && improverSrc.includes("if (ws.epoch?.current !== epoch) return;"), null);
  check("consent and the checked-content tick always start unticked (not restored)",
    improverSrc.includes("const [consent, setConsent] = useState(false);") && improverSrc.includes("const [reviewed, setReviewed] = useState(false);") && analyzerSrc.includes("const [consent, setConsent] = useState(false);"), null);
  check("loading, errors and the PDF preview are not restored", improverSrc.includes("useState<Stage | null>(null)") && improverSrc.includes("useState<Failure | null>(null)") &&
    readFileSync(new URL("../../src/features/cv/CvPdfPanel.tsx", import.meta.url), "utf8").includes("useState<Preview | null>(null)"), null);
  const cvDir = new URL("../../src/features/cv/", import.meta.url);
  const others = readdirSync(cvDir, { recursive: true }).filter((p: any) => /\.(ts|tsx)$/.test(String(p)) && !/(cvSession|cvPage)\.ts$/.test(String(p)))
    .map((p: any) => readFileSync(new URL(String(p).replace(/\\/g, "/"), cvDir), "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  check("no other CV file touches browser storage (cvPage.ts only reads: checked above)", !/localStorage|sessionStorage|indexedDB/.test(others), null);
}

console.log("--- suggestion edits: held by the parent when given");
{
  const held = renderToStaticMarkup(h(CvSuggestions, { document: DOC, result: RESULT, decisions: {}, disabled: false, onDecide: noop, onUndo: noop, edits: { s1e1l1: "My own wording" }, onEditChange: noop }));
  check("an open edit given by the parent is shown in its text box", held.includes('id="cv-sug-s1e1l1-edit"') && held.includes("My own wording</textarea>"), null);
  const plain = renderToStaticMarkup(h(CvSuggestions, { document: DOC, result: RESULT, decisions: {}, disabled: false, onDecide: noop, onUndo: noop }));
  check("without them it works as before (no edit open)", !plain.includes("<textarea"), null);
}

console.log("--- the CV page reopens without loading the CV Workspace code");
{
  check("cvPage.ts and cvSession.ts share one key", P.CV_SESSION_KEY === S.CV_SESSION_KEY && P.CV_SESSION_KEY === "careerlens:cv:v1", null);
  mem.set(S.CV_SESSION_KEY, "{broken");
  check("corrupt data -> not forced, no throw", P.cvPageWasOpen() === false, null);
  mem.set(S.CV_SESSION_KEY, JSON.stringify({ version: 2, pageOpen: true }));
  check("another version -> not forced", P.cvPageWasOpen() === false, null);
  mem.clear();
  const pageSrc = readFileSync(new URL("../../src/features/cv/cvPage.ts", import.meta.url), "utf8");
  check("cvPage.ts imports nothing (so App.tsx loads no CV code with it)", !/^\s*import\b/m.test(pageSrc), null);
  const app = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
  const appImports = app.match(/^import[^;]*;/gm)!.join("\n");
  check("App.tsx imports the CV page only through LazyCvWorkspace and cvPage (no eager CV Workspace code)",
    appImports.includes('from "./features/cv/LazyCvWorkspace"') && appImports.includes('from "./features/cv/cvPage"') &&
    (appImports.match(/features\/cv\//g) ?? []).length === 2, appImports.match(/.*features\/cv.*/g));
  const lazySrc = readFileSync(new URL("../../src/features/cv/LazyCvWorkspace.tsx", import.meta.url), "utf8");
  const lazyImports = lazySrc.match(/^import[^;]*;/gm)!.join("\n");
  check("LazyCvWorkspace downloads CvWorkspace on demand (dynamic import only; only a type import otherwise)",
    lazySrc.includes('lazy(() => import("./CvWorkspace"))') && !/from "\.\/CvWorkspace"/.test(lazyImports) && /import type \{ RunShared \} from "\.\/workspaceState"/.test(lazyImports) &&
    (lazyImports.match(/from "\.\//g) ?? []).length === 1, lazyImports);
  check("each retry gets a fresh download (React keeps a failed lazy import) and resets the error boundary",
    lazySrc.includes("useMemo(() => lazy(() => import(\"./CvWorkspace\")), [attempt])") && lazySrc.includes("<LoadBoundary key={attempt}"), null);
  const loading = renderToStaticMarkup(h(Lazy.CvWorkspaceLoading));
  check("loading state: announced status with visible text", /role="status"/.test(loading) && /aria-live="polite"/.test(loading) && text(loading).includes("Loading CV Workspace"), loading);
  check("loading state: spinner hidden from screen readers and still under reduced motion", loading.includes('aria-hidden="true"') && loading.includes("motion-safe:animate-spin"), null);
  let retried = 0;
  const errorHtml = renderToStaticMarkup(h(Lazy.CvWorkspaceLoadError, { onRetry: () => { retried++; } }));
  const te = text(errorHtml);
  check("error state: an alert with a heading, plain advice, and that saved work is kept",
    /role="alert"/.test(errorHtml) && /<h2[^>]*>The CV Workspace couldn&#x27;t be loaded<\/h2>|<h2[^>]*>The CV Workspace couldn't be loaded<\/h2>/.test(errorHtml) && te.includes("check your internet connection") && te.includes("Any CV work saved in this tab is kept"), te);
  check("error state: 'Try again' and 'Reload page' buttons", /<button[^>]*>[^]*?Try again<\/button>/.test(errorHtml) && /<button[^>]*>[^]*?Reload page<\/button>/.test(errorHtml), null);
  const tryAgain = Lazy.CvWorkspaceLoadError({ onRetry: () => { retried++; } });
  const findButton = (node: any, label: string): any => {
    if (!node || typeof node !== "object") return null;
    const kids = ([] as any[]).concat(node.props?.children ?? []);
    if (node.type === "button" && kids.some((k: any) => k === label || (typeof k === "string" && k.includes(label)))) return node;
    for (const k of kids) { const f = findButton(k, label); if (f) return f; }
    return null;
  };
  findButton(tryAgain, "Try again")?.props.onClick();
  check("'Try again' calls the retry", retried === 1, retried);
}

console.log("--- Clear CV data waits for a running CV request");
{
  const ws = readFileSync(new URL("../../src/features/cv/workspaceState.ts", import.meta.url), "utf8");
  const workspaceSrc = readFileSync(new URL("../../src/features/cv/CvWorkspace.tsx", import.meta.url), "utf8");
  const analyzerSrc = readFileSync(new URL("../../src/features/cv/CvAnalyzer.tsx", import.meta.url), "utf8");
  const improverSrc = readFileSync(new URL("../../src/features/cv/CvImprover.tsx", import.meta.url), "utf8");
  check("the workspace combines both tabs' request state", ws.includes("requestBusy: busy.analyze || busy.improve") && ws.includes("setBusy((b) => (b[tab] === value ? b : { ...b, [tab]: value }))"), null);
  check("Analyze reports its request state (the same flag every send path sets and every ending clears) and clears it on unmount",
    analyzerSrc.includes('useEffect(() => { reportBusy?.("analyze", loading); }, [reportBusy, loading]);') && analyzerSrc.includes('useEffect(() => () => reportBusy?.("analyze", false), [reportBusy]);') &&
    /finally \{\s*sending\.current = false;\s*setLoading\(false\);/.test(analyzerSrc), null);
  check("Improve reports its read/suggest request state and clears it on unmount",
    improverSrc.includes('useEffect(() => { reportBusy?.("improve", loading !== null); }, [reportBusy, loading]);') && improverSrc.includes('useEffect(() => () => reportBusy?.("improve", false), [reportBusy]);') &&
    /\.finally\(\(\) => \{\s*sending\.current = false;\s*setLoading\(null\);/.test(improverSrc), null);
  const sendPaths = (src: string) => (src.match(/runShared</g) ?? []).length;
  check("every CV request goes through those two paths (one runShared call in each tab)", sendPaths(analyzerSrc) === 1 && sendPaths(improverSrc) === 1, [sendPaths(analyzerSrc), sendPaths(improverSrc)]);
  check("Clear CV data and its 'Yes' button are disabled while a request runs (or a file is being read), with an explanation",
    workspaceSrc.includes("const clearBlocked = workspace.cv.processing || workspace.requestBusy === true;") && (workspaceSrc.match(/disabled=\{clearBlocked\}/g) ?? []).length === 2 &&
    workspaceSrc.includes("if (clearBlocked) return;") && workspaceSrc.includes("You can clear your CV data when the current request finishes.") && workspaceSrc.includes('aria-describedby={clearBlocked ? "cv-clear-wait" : undefined}'), null);
  check("the reset counter still ignores a late response (second safeguard)", analyzerSrc.includes("if (ws.epoch?.current !== epoch) return;") && improverSrc.includes("if (ws.epoch?.current !== epoch) return;"), null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
