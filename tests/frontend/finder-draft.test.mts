// Career Finder unsubmitted-form persistence (src/lib/finderDraft.ts) and the
// form restoring it (src/components/CareerFinder.tsx). sessionStorage is a stub.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const D = await import(`${root}/src/lib/finderDraft.ts`);
const CF = (await import(`${root}/src/components/CareerFinder.tsx`)).default;
const { readFileSync } = await import("node:fs");

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const mem = new Map<string, string>();
const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
(globalThis as any).sessionStorage = storage;

const draft = {
  name: "Draft Student", educationLevel: "Graduate (Master's / PhD)", fieldOfStudy: "Biology",
  skills: ["Lab work"], skillInput: "Microscopy, Fieldwork", interests: ["Ecology"], interestInput: "Wetla", careerGoals: "Protect wetlands.",
};

console.log("--- save / load / clear (sessionStorage only, own key, no expiry)");
check("key is careerlens:finder-draft:v1", D.FINDER_DRAFT_KEY === "careerlens:finder-draft:v1", D.FINDER_DRAFT_KEY);
mem.set("careerlens:session:v1", "SESSION"); mem.set("careerlens:tools:v1", "TOOLS");
D.saveFinderDraft(draft);
const raw = JSON.parse(mem.get(D.FINDER_DRAFT_KEY)!);
check("stored as { version: 1, draft } with every field, including half-typed tag text", raw.version === 1 && eq(raw.draft, draft), raw);
check("no time stamp or expiry stored", !("savedAt" in raw) && !("expires" in raw), Object.keys(raw));
check("round trip restores the whole form", eq(D.loadFinderDraft(), draft), D.loadFinderDraft());
D.clearFinderDraft();
check("clear removes only the draft key (Career Finder results and tool data untouched)",
  !mem.has(D.FINDER_DRAFT_KEY) && mem.get("careerlens:session:v1") === "SESSION" && mem.get("careerlens:tools:v1") === "TOOLS", [...mem.keys()]);
check("nothing saved -> null", D.loadFinderDraft() === null, null);
const src = readFileSync(new URL("../../src/lib/finderDraft.ts", import.meta.url), "utf8");
check("uses sessionStorage only (never localStorage)", src.includes("sessionStorage") && !src.includes("localStorage"), null);

console.log("--- invalid data handled safely");
const load = (v: unknown) => { mem.set(D.FINDER_DRAFT_KEY, typeof v === "string" ? v : JSON.stringify(v)); return D.loadFinderDraft(); };
check("corrupt JSON -> null, no throw", load("{nope") === null, null);
check("wrong version -> null and removed", load({ version: 2, draft }) === null && !mem.has(D.FINDER_DRAFT_KEY), null);
check("draft not an object -> null", load({ version: 1, draft: "x" }) === null && load({ version: 1 }) === null, null);
const partial = load({ version: 1, draft: { name: "Only name" } });
check("missing fields restore as empty (older or partial drafts)",
  eq(partial, { name: "Only name", educationLevel: "", fieldOfStudy: "", skills: [], skillInput: "", interests: [], interestInput: "", careerGoals: "" }), partial);
const odd = load({ version: 1, draft: { name: 42, skills: ["ok", 7, "", "x".repeat(200)], interests: Array.from({ length: 40 }, (_, i) => `i${i}`),
  careerGoals: "g".repeat(3000), skillInput: "s".repeat(5000), fieldOfStudy: "f".repeat(500) } });
check("wrong types dropped; text and tags clipped to the form's limits",
  odd?.name === "" && eq(odd?.skills, ["ok", "x".repeat(80)]) && odd?.interests.length === 30 && odd?.careerGoals.length === 2000 &&
  odd?.skillInput.length === D.PENDING_TAG_TEXT_MAX && odd?.fieldOfStudy.length === 150, odd);
(globalThis as any).sessionStorage = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("quota"); }, removeItem: () => { throw new Error("x"); } };
let threw = false;
try { D.saveFinderDraft(draft); D.clearFinderDraft(); check("load with failing storage -> null", D.loadFinderDraft() === null, null); } catch { threw = true; }
check("failing storage (private mode, quota) never throws", !threw, null);
(globalThis as any).sessionStorage = storage;
mem.clear();

console.log("--- the form restores the draft (no request: restoring never submits)");
const noop = () => {};
const profile = { name: "Saved Profile", educationLevel: "High School Student", fieldOfStudy: "History", skills: ["Writing"], interests: ["Museums"], careerGoals: "Curate." };
const render = (initialProfile: unknown) => renderToStaticMarkup(React.createElement(CF, {
  initialProfile, careerResults: null, isLoading: false, onSubmitProfile: async () => { throw new Error("must not submit"); }, onSelectForSkillGap: noop, onSelectForRoadmap: noop,
}));
D.saveFinderDraft(draft);
const withDraft = render(null);
check("restored: name, field, goals", withDraft.includes('value="Draft Student"') && withDraft.includes('value="Biology"') && withDraft.includes("Protect wetlands."), null);
check("restored: education level selected", /<option value="Graduate \(Master&#x27;s \/ PhD\)" selected="">/.test(withDraft), null);
check("restored: skill and interest tags", withDraft.includes("Lab work") && withDraft.includes("Ecology"), null);
check("restored: half-typed skill and interest text stays in its input",
  /id="skills-input"[^>]*value="Microscopy, Fieldwork"|value="Microscopy, Fieldwork"[^>]*id="skills-input"/.test(withDraft) &&
  /id="interests-input"[^>]*value="Wetla"|value="Wetla"[^>]*id="interests-input"/.test(withDraft), null);
const overProfile = render(profile);
check("an unsubmitted draft wins over the saved profile (it is what the user last typed)", overProfile.includes('value="Draft Student"') && !overProfile.includes('value="Saved Profile"'), null);
D.clearFinderDraft();
const fromProfile = render(profile);
check("no draft: the form opens with the saved profile, as before", fromProfile.includes('value="Saved Profile"') && fromProfile.includes("Writing"), null);
const empty = render(null);
check("no draft and no profile: empty form with the default education level, as before",
  empty.includes('value=""') && /<option value="Undergraduate \(Bachelor&#x27;s\)" selected="">/.test(empty), null);
check("rendering the form wrote nothing to storage (saving starts with the first change)", mem.size === 0, [...mem.keys()]);

console.log("--- does the draft still match the searched profile? (edits during a search are kept)");
{
  const searched = { name: "Draft Student", educationLevel: "Graduate (Master's / PhD)", fieldOfStudy: "Biology", skills: ["Lab work", "Microscopy"],
    interests: ["Ecology"], careerGoals: "Protect wetlands." };
  const same = { ...searched, skills: [...searched.skills], interests: [...searched.interests], skillInput: "", interestInput: "" };
  check("identical draft -> matches", D.draftMatchesProfile(same, searched), null);
  check("only surrounding spaces differ (the search trims them) -> matches",
    D.draftMatchesProfile({ ...same, name: "  Draft Student ", fieldOfStudy: "Biology ", careerGoals: " Protect wetlands.\n", skillInput: "  " }, searched), null);
  const changed: Array<[string, object]> = [
    ["name", { name: "Draft Student2" }], ["education level", { educationLevel: "High School Student" }], ["field", { fieldOfStudy: "Chemistry" }],
    ["goals", { careerGoals: "Protect wetlands. And rivers." }], ["a skill added", { skills: ["Lab work", "Microscopy", "GIS"] }],
    ["skill order", { skills: ["Microscopy", "Lab work"] }], ["an interest removed", { interests: [] }],
    ["half-typed skill", { skillInput: "GIS" }], ["half-typed interest", { interestInput: "Riv" }],
  ];
  const wrongly = changed.filter(([, over]) => D.draftMatchesProfile({ ...same, ...over }, searched)).map(([l]) => l);
  check("any change after submitting -> no match: " + changed.map(([l]) => l).join(", "), wrongly.length === 0, wrongly);
  check("no draft -> no match", D.draftMatchesProfile(null, searched) === false, null);

  D.saveFinderDraft(same);
  D.clearFinderDraftIfSearched(searched);
  check("successful search, draft unchanged since submit -> draft removed", !mem.has(D.FINDER_DRAFT_KEY), null);
  const edited = { ...same, careerGoals: "Protect wetlands. Edited during the search." };
  D.saveFinderDraft(edited);
  D.clearFinderDraftIfSearched(searched);
  check("successful search, form edited while it ran -> draft kept with the newer edits",
    eq(D.loadFinderDraft(), D.parseFinderDraft({ version: 1, draft: edited })) && D.loadFinderDraft()?.careerGoals === "Protect wetlands. Edited during the search.", D.loadFinderDraft());
  D.clearFinderDraft();
  D.clearFinderDraftIfSearched(searched);
  check("successful search with no draft saved -> nothing written", !mem.has(D.FINDER_DRAFT_KEY), null);
}

console.log("--- wiring");
const appSrc = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
const commit = appSrc.slice(appSrc.indexOf("commitAssessment:"), appSrc.indexOf("onSearchFailed"));
const reset = appSrc.slice(appSrc.indexOf("const handleReset"), appSrc.indexOf("const currentSkillGap"));
check("successful search: draft removed only if it matches the searched profile (no unconditional clear)",
  commit.includes("clearFinderDraftIfSearched(newProfile)") && !commit.includes("clearFinderDraft()"), null);
check("New Assessment: clears the draft, re-opens the form (new key) and focuses Full Name",
  reset.includes("clearFinderDraft()") && reset.includes("setFinderFormKey((k) => k + 1)") && reset.includes('setFocusTarget("student-name")') &&
  /<CareerFinder\s+key=\{finderFormKey\}/.test(appSrc), null);
const cfSrc = readFileSync(new URL("../../src/components/CareerFinder.tsx", import.meta.url), "utf8");
check("form saves on every change of every field (including half-typed tag text)",
  /useEffect\(\(\) => \{[\s\S]*?saveFinderDraft\(currentDraft\);[\s\S]*?\}, \[name, educationLevel, fieldOfStudy, skills, skillInput, interests, interestInput, careerGoals\]\);/.test(cfSrc), null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
