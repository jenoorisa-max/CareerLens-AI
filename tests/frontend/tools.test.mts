// Independent tools: the Skill Gap Analyzer and Learning Roadmap used without
// Career Finder (src/lib/tools.ts, src/shared/toolInputs.ts), their own forms
// (DirectSkillGap / DirectRoadmap), optional prefills and session persistence.
// Server rendering of the real components; no network and no Gemini quota.
const root = new URL("../../", import.meta.url).href.slice(0, -1); // repository root (no trailing slash)
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const T = await import(`${root}/src/lib/tools.ts`);
const I = await import(`${root}/src/shared/toolInputs.ts`);
const { practiceProjects } = await import(`${root}/src/lib/skillGap.ts`);
const DirectSkillGap = (await import(`${root}/src/components/DirectSkillGap.tsx`)).default;
const DirectRoadmap = (await import(`${root}/src/components/DirectRoadmap.tsx`)).default;
const { readFileSync } = await import("node:fs");
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const noop = () => {};
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/ ([.,)])/g, "$1");

const LEVEL = I.EXPERIENCE_LEVELS[1];
const sgInput = { targetRole: "UX Designer", currentSkills: ["Figma", "Research"], experienceLevel: LEVEL, background: "BA Psychology", jobDescription: "" };
const gap = {
  careerTitle: "UX Designer", readinessScore: 45, readinessSummary: "Good research base.",
  skillsYouHave: [{ skill: "User research", howItTransfers: "h" }, { skill: "Figma", howItTransfers: "h" }],
  missingSkills: [{ skill: "Prototyping", importance: "Essential", whyItMatters: "w" }],
  priorities: [{ rank: 1, skill: "Prototyping", timeframe: "2 weeks", reason: "r", actionTip: "a" }],
  suggestedProjects: [{ title: "Redesign a campus app", description: "Run a small usability test and redesign one flow.", skillsPracticed: ["Prototyping", "Usability testing"] }],
};
const stage = (n: number) => ({ stageNumber: n, title: `Stage ${n}`, duration: "2 weeks", goal: "g", topics: ["t"], tools: ["Figma"],
  resources: [{ title: "R", type: "Course", description: "d" }], project: { title: `Project ${n}`, description: "d", deliverables: ["x"] } });
const roadmap = { careerTitle: "UX Designer", totalDuration: "8 weeks", overview: "o", stages: [1, 2, 3, 4].map(stage), careerLaunchTip: "tip" };
const rmInput = { goal: "UX Designer", currentLevel: LEVEL, skills: ["Figma"], learningStyle: I.LEARNING_STYLES[3], weeklyTime: I.WEEKLY_TIME[0], timeline: I.TIMELINES[0], context: "" };
const career = (n: number) => ({ id: `c${n}`, title: `Career ${n}`, matchScore: 80, tagline: "t", explanation: "e", whyItFitsProfile: "w", dayToDay: [], coreSkills: [], growthOutlook: "g" });
const profile = { name: "Amina", educationLevel: "Undergraduate", fieldOfStudy: "Computer Science", skills: ["Python", "Excel"], interests: ["AI"], careerGoals: "g" };

console.log("--- input validation (shared with the server)");
check("skill gap: valid input accepted and trimmed", I.validateSkillGapInput({ ...sgInput, targetRole: "  UX Designer  " }).ok && I.validateSkillGapInput({ ...sgInput, targetRole: "  UX Designer  " }).value.targetRole === "UX Designer", null);
check("skill gap: target role required", I.validateSkillGapInput({ ...sgInput, targetRole: " " }).error === "Please enter the career or job role you are aiming for.", null);
check("skill gap: at least one skill required", I.validateSkillGapInput({ ...sgInput, currentSkills: [] }).error === "Please add at least one current skill.", null);
check("skill gap: experience level must be one of the options", I.validateSkillGapInput({ ...sgInput, experienceLevel: "Expert ninja" }).error === "Please choose your current experience level.", null);
check("skill gap: over-long job description rejected", !I.validateSkillGapInput({ ...sgInput, jobDescription: "x".repeat(I.TOOL_LIMITS.jobDescription + 1) }).ok, null);
check("skill gap: background and job description are optional", I.validateSkillGapInput({ ...sgInput, background: "", jobDescription: "" }).ok, null);
check("roadmap: goal required", I.validateRoadmapInput({ ...rmInput, goal: "" }).error === "Please enter the career or learning goal for your roadmap.", null);
check("roadmap: level required", I.validateRoadmapInput({ ...rmInput, currentLevel: "" }).error === "Please choose your current level.", null);
check("roadmap: skills optional; unknown preferences fall back to the first option",
  (() => { const r = I.validateRoadmapInput({ ...rmInput, skills: [], learningStyle: "??", weeklyTime: 3 }); return r.ok && r.value.learningStyle === I.LEARNING_STYLES[0] && r.value.weeklyTime === I.WEEKLY_TIME[0]; })(), null);
check("non-object input rejected without throwing", !I.validateSkillGapInput(null).ok && !I.validateRoadmapInput("x").ok, null);

console.log("--- requests (existing endpoints, direct mode body)");
check("skill gap request body: { mode: 'direct', details }", JSON.stringify(T.skillGapRequest(sgInput)) === JSON.stringify({ mode: "direct", details: sgInput }), null);
check("roadmap request: skill gap only sent when attached", !("skillGap" in T.roadmapRequest(rmInput, null)) && T.roadmapRequest(rmInput, gap).skillGap === gap, null);
check("distinct coordinator keys for direct requests", T.SKILL_GAP_DIRECT_KEY !== T.ROADMAP_DIRECT_KEY, null);

console.log("--- modes");
check("no assessment -> direct; with assessment -> matches view first (unchanged behaviour)", T.initialTools(false).skillGapMode === "direct" && T.initialTools(true).roadmapMode === "matches", null);
check("matches view needs an assessment", T.effectiveMode("matches", false) === "direct" && T.effectiveMode("matches", true) === "matches" && T.effectiveMode("direct", true) === "direct", null);

console.log("--- optional prefills (editable, never sent automatically)");
const fromCareer = T.skillGapDraftFromCareer(career(1), profile, { ...T.EMPTY_SKILL_GAP_DRAFT, jobDescription: "keep me" });
check("Career Finder -> Skill Gap: role, profile skills, background; other fields kept",
  fromCareer.targetRole === "Career 1" && fromCareer.currentSkills.join() === "Python,Excel" && fromCareer.background === "Undergraduate, Computer Science" && fromCareer.jobDescription === "keep me" && /Career 1/.test(fromCareer.source), fromCareer);
const rmFromCareer = T.roadmapDraftFromCareer(career(2), profile, { ...T.EMPTY_ROADMAP_DRAFT, skillGap: gap });
check("Career Finder -> Roadmap: goal and skills; a skill gap for another role is detached",
  rmFromCareer.goal === "Career 2" && rmFromCareer.skills.join() === "Python,Excel" && rmFromCareer.skillGap === null && rmFromCareer.context === "Background: Undergraduate, Computer Science.", rmFromCareer);
const ownContext = "I study full-time and prefer free resources.";
const keptContext = T.roadmapDraftFromCareer(career(2), profile, { ...T.EMPTY_ROADMAP_DRAFT, context: ownContext }).context;
check("Career Finder -> Roadmap keeps the user's own context and adds the background after it",
  keptContext === `${ownContext}\n\nBackground: Undergraduate, Computer Science.`, keptContext);
const twice = T.roadmapDraftFromCareer(career(1), { ...profile, fieldOfStudy: "Design" }, { ...T.EMPTY_ROADMAP_DRAFT, context: keptContext }).context;
check("a second prefill replaces its own background line (not repeated); user text kept",
  twice === `${ownContext}\n\nBackground: Undergraduate, Design.` && (twice.match(/Background:/g) ?? []).length === 1, twice);
const full = "x".repeat(I.TOOL_LIMITS.context - 5);
check("if the background does not fit, the user's context is kept unchanged", T.contextWithBackground(full, "Undergraduate, CS") === full, null);
check("no profile background -> context unchanged", T.contextWithBackground(ownContext, "") === ownContext, null);
const rmFromGap = T.roadmapDraftFromSkillGap(gap, sgInput, T.EMPTY_ROADMAP_DRAFT);
check("Skill Gap -> Roadmap: goal, level, skills already in place, analysis attached",
  rmFromGap.goal === "UX Designer" && rmFromGap.currentLevel === LEVEL && rmFromGap.skills.join() === "User research,Figma" && rmFromGap.skillGap === gap && /UX Designer/.test(rmFromGap.source), rmFromGap);
const fromMatchGap = T.roadmapDraftFromSkillGap({ ...gap, careerTitle: "Career 1" }, null, { ...T.EMPTY_ROADMAP_DRAFT, currentLevel: LEVEL });
check("a Career Finder match's skill gap can be reused (goal from the analysis, level kept)", fromMatchGap.goal === "Career 1" && fromMatchGap.currentLevel === LEVEL && fromMatchGap.skillGap?.careerTitle === "Career 1", fromMatchGap);
check("prefill de-duplicates and caps skills", T.skillGapDraftFromCareer(career(1), { ...profile, skills: ["SQL", "sql", ...Array.from({ length: 40 }, (_, i) => `S${i}`)] }, T.EMPTY_SKILL_GAP_DRAFT).currentSkills.length === I.TOOL_LIMITS.maxSkills, null);

console.log("--- does a saved result still match the form?");
const sgDraft = { ...sgInput, source: null };
check("skill gap: same details (case/space-insensitive) -> matches", T.skillGapMatchesDraft(sgInput, { ...sgDraft, targetRole: " ux  designer " }), null);
check("skill gap: changed role, skills, level or job description -> no longer matches",
  !T.skillGapMatchesDraft(sgInput, { ...sgDraft, targetRole: "Data Analyst" }) && !T.skillGapMatchesDraft(sgInput, { ...sgDraft, currentSkills: ["Figma"] }) &&
  !T.skillGapMatchesDraft(sgInput, { ...sgDraft, experienceLevel: I.EXPERIENCE_LEVELS[2] }) && !T.skillGapMatchesDraft(sgInput, { ...sgDraft, jobDescription: "new" }), null);
const savedRm = { input: rmInput, result: roadmap, basedOnSkillGap: null, completed: {} };
const rmDraft = { ...rmInput, skillGap: null, source: null };
check("roadmap: same details -> matches; changed goal, context or attached analysis -> no longer matches",
  T.roadmapMatchesDraft(savedRm, rmDraft) && !T.roadmapMatchesDraft(savedRm, { ...rmDraft, goal: "Data Analyst" }) &&
  !T.roadmapMatchesDraft(savedRm, { ...rmDraft, context: "x" }) && !T.roadmapMatchesDraft(savedRm, { ...rmDraft, skillGap: gap }), null);

console.log("--- clearing one tool");
const filled = { ...T.initialTools(true), skillGapDraft: { ...sgDraft, jobDescription: "SECRET JD" }, skillGap: { input: sgInput, result: gap },
  roadmapDraft: rmFromGap, roadmap: { ...savedRm, completed: { 1: true } } };
const sgCleared = T.clearSkillGapTool(filled);
check("clear skill gap: form (incl. job description) and result emptied; roadmap and modes untouched",
  JSON.stringify(sgCleared.skillGapDraft) === JSON.stringify(T.EMPTY_SKILL_GAP_DRAFT) && sgCleared.skillGap === null &&
  sgCleared.roadmap === filled.roadmap && sgCleared.roadmapDraft === filled.roadmapDraft && sgCleared.skillGapMode === filled.skillGapMode && !JSON.stringify(sgCleared).includes("SECRET JD"), null);
const rmCleared = T.clearRoadmapTool(filled);
check("clear roadmap: form, attached analysis, roadmap and progress emptied; skill gap untouched",
  JSON.stringify(rmCleared.roadmapDraft) === JSON.stringify(T.EMPTY_ROADMAP_DRAFT) && rmCleared.roadmap === null && rmCleared.skillGap === filled.skillGap, null);

console.log("--- persistence (sessionStorage, validated on restore)");
const now = 1_700_000_000_000;
const saved = { version: 1, savedAt: now - 1000, skillGapMode: "direct", roadmapMode: "matches", skillGapDraft: { ...sgInput, source: null }, roadmapDraft: { ...rmInput, skillGap: gap, source: "x" },
  skillGap: { input: sgInput, result: gap }, roadmap: { input: rmInput, result: roadmap, basedOnSkillGap: "UX Designer", completed: { 1: true, 9: true, 2: false } } };
const restored = T.parseTools(JSON.parse(JSON.stringify(saved)), true);
check("valid state restored (results, drafts, modes)", restored?.skillGap?.result.careerTitle === "UX Designer" && restored?.roadmap?.result.stages.length === 4 && restored?.roadmapMode === "matches" && restored?.roadmapDraft.skillGap?.careerTitle === "UX Designer", restored);
check("completed stages keep only real stage numbers set to true", JSON.stringify(restored?.roadmap?.completed) === JSON.stringify({ 1: true }), restored?.roadmap?.completed);
{
  // No automatic expiry: only the tab closing removes saved tool data.
  const YEAR = 365 * 24 * 60 * 60 * 1000;
  const same = (s: unknown) => JSON.stringify(s) === JSON.stringify(restored);
  check("no expiry: state saved a year ago, 25 hours ago or with a future savedAt (clock change) is restored",
    same(T.parseTools({ ...saved, savedAt: Date.now() - YEAR }, true)) && same(T.parseTools({ ...saved, savedAt: Date.now() - 25 * 3_600_000 }, true)) &&
    same(T.parseTools({ ...saved, savedAt: Date.now() + YEAR }, true)), null);
  check("tools module no longer exports a max-age limit", !("TOOLS_MAX_AGE_MS" in T), null);
}
check("wrong-version state or a savedAt that is not a number discarded (format checks kept)",
  T.parseTools({ ...saved, version: 2 }, true) === null && T.parseTools({ ...saved, savedAt: "x" }, true) === null && T.parseTools({ ...saved, savedAt: undefined }, true) === null, null);
const tampered = T.parseTools({ ...saved, skillGap: { input: sgInput, result: { careerTitle: "x" } }, roadmap: { input: { goal: "" }, result: roadmap }, skillGapDraft: { experienceLevel: "Hacker", targetRole: 5 } }, false);
check("malformed results dropped and unknown draft values reset (never trusted)",
  tampered?.skillGap === null && tampered?.roadmap === null && tampered?.skillGapDraft.experienceLevel === "" && tampered?.skillGapDraft.targetRole === "", tampered);
check("separate storage key from the Career Finder session", T.TOOLS_STORAGE_KEY === "careerlens:tools:v1", null);
{
  // saveTools/loadTools against a real Storage-like object: a cleared tool leaves no trace of its text.
  const store = new Map<string, string>();
  (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  T.saveTools(filled, now);
  const before = store.get(T.TOOLS_STORAGE_KEY) ?? "";
  T.saveTools(T.clearSkillGapTool(filled), now);
  const after = store.get(T.TOOLS_STORAGE_KEY) ?? "";
  check("saved entry: job description present before clearing, gone after; roadmap still saved",
    before.includes("SECRET JD") && !after.includes("SECRET JD") && T.loadTools(true).roadmap?.input.goal === rmInput.goal && T.loadTools(true).skillGap === null, null);

  // Half-typed skill text (typed in a form, not yet added as a tag).
  const typing = { ...filled, pendingSkills: { skillGap: "HALF SG", roadmap: "HALF RM" } };
  T.saveTools(typing, now);
  check("half-typed skill text saved for both forms and restored after a reload",
    JSON.stringify(T.loadTools(true).pendingSkills) === JSON.stringify({ skillGap: "HALF SG", roadmap: "HALF RM" }), T.loadTools(true).pendingSkills);
  T.saveTools(T.clearSkillGapTool(typing), now);
  check("Clear (skill gap) removes only the skill gap's half-typed text; the roadmap's stays",
    JSON.stringify(T.loadTools(true).pendingSkills) === JSON.stringify({ skillGap: "", roadmap: "HALF RM" }) && !(store.get(T.TOOLS_STORAGE_KEY) ?? "").includes("HALF SG"), T.loadTools(true).pendingSkills);
  T.saveTools(T.clearRoadmapTool(typing), now);
  check("Clear (roadmap) removes only the roadmap's half-typed text; the skill gap's stays",
    JSON.stringify(T.loadTools(true).pendingSkills) === JSON.stringify({ skillGap: "HALF SG", roadmap: "" }) && !(store.get(T.TOOLS_STORAGE_KEY) ?? "").includes("HALF RM"), T.loadTools(true).pendingSkills);
  delete (globalThis as any).sessionStorage;
}
check("new state starts with no half-typed text", JSON.stringify(T.initialTools(false).pendingSkills) === JSON.stringify({ skillGap: "", roadmap: "" }), null);
check("data saved before the field existed restores with empty half-typed text (compatible)",
  JSON.stringify(restored?.pendingSkills) === JSON.stringify({ skillGap: "", roadmap: "" }) && !("pendingSkills" in saved), restored?.pendingSkills);
{
  const odd = T.parseTools({ ...saved, pendingSkills: { skillGap: 42, roadmap: "r".repeat(5000) } }, true);
  check("half-typed text: wrong type becomes empty, long text clipped", odd?.pendingSkills.skillGap === "" && odd?.pendingSkills.roadmap.length === T.PENDING_SKILL_TEXT_MAX, odd?.pendingSkills);
  check("half-typed text: not an object -> empty, rest of the state still restored",
    JSON.stringify(T.parseTools({ ...saved, pendingSkills: "x" }, true)?.pendingSkills) === JSON.stringify({ skillGap: "", roadmap: "" }) && T.parseTools({ ...saved, pendingSkills: "x" }, true)?.skillGap !== null, null);
}

console.log("--- practice projects (only well-formed items shown)");
check("valid projects kept, malformed dropped, max 4",
  practiceProjects({ ...gap, suggestedProjects: [gap.suggestedProjects[0], { title: "" }, null, { title: "B", description: "d", skillsPracticed: ["x", 3] }, ...Array(5).fill(gap.suggestedProjects[0])] } as any).length === 4 &&
  practiceProjects({ ...gap, suggestedProjects: "nope" } as any).length === 0 && practiceProjects({ ...gap, suggestedProjects: undefined } as any).length === 0, null);

console.log("--- Skill Gap form (own inputs, works without Career Finder)");
const sg = (p: object = {}) => renderToStaticMarkup(React.createElement(DirectSkillGap, {
  draft: T.EMPTY_SKILL_GAP_DRAFT, onDraftChange: noop, saved: null, isLoading: false, error: null, cooldownSeconds: 0, onSubmit: noop,
  pendingSkill: "", onPendingSkillChange: noop, onClear: noop, careers: [], onUseCareer: noop, onPlanRoadmap: noop, ...p,
}));
const sgEmpty = sg();
check("form fields: target role, experience level, skills, optional background and job description",
  ["sg-target-role", "sg-level", "sg-skills", "sg-background", "sg-job"].every((id) => sgEmpty.includes(`id="${id}"`)) && /<label[^>]*for="sg-target-role"/.test(sgEmpty), null);
check("experience level offers every option", I.EXPERIENCE_LEVELS.every((l: string) => text(sgEmpty).includes(l)), null);
check("submit 'Analyze skill gap' is enabled (not locked) and empty state explains what you get",
  /<button[^>]*type="submit"(?![^>]*disabled)[^>]*>[\s\S]*?Analyze skill gap/.test(sgEmpty) && sgEmpty.includes('data-testid="sg-direct-empty"'), null);
check("no Career Finder matches -> no prefill area", !sgEmpty.includes('data-testid="sg-prefill"'), null);
const clearBtn = (html: string, id: string) => html.match(new RegExp(`<button[^>]*data-testid="${id}"[^>]*>`))?.[0] ?? "";
check("clear button: present, described for screen readers, disabled while there is nothing to clear",
  clearBtn(sgEmpty, "sg-clear").includes('disabled=""') && clearBtn(sgEmpty, "sg-clear").includes('aria-describedby="sg-clear-help"') &&
  /id="sg-clear-help"[^>]*>[^<]*pasted job description/.test(sgEmpty) && text(sgEmpty).includes("Clear form and results"), clearBtn(sgEmpty, "sg-clear"));
check("clear button enabled when only a typed (not yet added) skill exists", !clearBtn(sg({ pendingSkill: "Figma" }), "sg-clear").includes("disabled"), clearBtn(sg({ pendingSkill: "Figma" }), "sg-clear"));
check("typed (not yet added) skill is shown from App state, so it survives page switches", /id="sg-skills"[^>]*value="Figma"|value="Figma"[^>]*id="sg-skills"/.test(sg({ pendingSkill: "Figma" })), null);
const sgPrefill = sg({ careers: [career(1), career(2)], draft: { ...fromCareer } });
check("with matches: optional prefill buttons + note asking to review before analyzing",
  sgPrefill.includes('data-testid="sg-prefill"') && text(sgPrefill).includes("Career 2") && text(sgPrefill).includes("Review and edit the details before analyzing"), null);
const sgLoading = sg({ isLoading: true, draft: { ...T.EMPTY_SKILL_GAP_DRAFT, ...sgInput } });
check("loading: role=status message for the role, submit and clear disabled", /role="status"/.test(sgLoading) && text(sgLoading).includes("Analyzing your skill gap for UX Designer...") &&
  /<button[^>]*type="submit"[^>]*disabled=""/.test(sgLoading) && clearBtn(sgLoading, "sg-clear").includes('disabled=""'), null);
check("cooldown: submit disabled with 'Try again in 7s'", /disabled=""[^>]*>[\s\S]*?Try again in 7s/.test(sg({ cooldownSeconds: 7 })), null);
const busyErr = sg({ error: { message: "Gemini is busy.", daily: false }, cooldownSeconds: 12 });
check("error shown as an alert with the retry time", /role="alert"[^>]*data-testid="sg-direct-error"/.test(busyErr) && text(busyErr).includes("Gemini is busy.") && text(busyErr).includes("You can try again in 12s"), text(busyErr).slice(0, 300));
const dailyErr = text(sg({ error: { message: "Our free AI capacity has reached its limit for today.", daily: true }, cooldownSeconds: 12 }));
check("daily quota: no 'try again in Ns' promise; says the details are kept until the limit resets",
  dailyErr.includes("limit for today") && !/try again in \d+s/i.test(dailyErr) && dailyErr.includes("as soon as the daily limit resets"), dailyErr);
// The error itself is form state (set on submit), so the browser suite checks it live;
// this static check only guards the attribute wiring.
check("(source check) background field references its error message via aria-describedby",
  readFileSync(new URL("../../src/components/DirectSkillGap.tsx", import.meta.url), "utf8").includes('aria-describedby={errorField === "sg-background" ? "sg-background-error" : undefined}'), null);
const sgDone = sg({ saved: { input: sgInput, result: gap }, draft: { ...T.EMPTY_SKILL_GAP_DRAFT, ...sgInput } });
check("results: existing skills, missing skills, priorities, practice projects",
  ["Skills You Already Have", "Prototyping", "Practice Projects", "Redesign a campus app", "Skills you listed"].every((s) => text(sgDone).includes(s)), text(sgDone).slice(0, 400));
check("results: 'skills you have' source describes the entered details (not a profile)", text(sgDone).includes("Based on the skills and background you entered") && !text(sgDone).includes("from your profile"), null);
check("results offer an optional roadmap next step", text(sgDone).includes("Optional next step") && text(sgDone).includes("Plan a roadmap from this"), null);
check("form matches the result -> no 'previous analysis' note", !sgDone.includes('data-testid="sg-stale-note"'), null);
const sgStale = sg({ saved: { input: sgInput, result: gap }, draft: { ...T.EMPTY_SKILL_GAP_DRAFT, ...sgInput, targetRole: "Career 2", source: 'Career Finder match "Career 2"' } });
check("after a new prefill: the old result is labelled as the previous analysis for its own role",
  sgStale.includes('data-testid="sg-stale-note"') && text(sgStale).includes("Previous analysis for UX Designer"), null);

console.log("--- Learning Roadmap form (own inputs, works without Career Finder)");
const rm = (p: object = {}) => renderToStaticMarkup(React.createElement(DirectRoadmap, {
  draft: T.EMPTY_ROADMAP_DRAFT, onDraftChange: noop, saved: null, isLoading: false, error: null, cooldownSeconds: 0, onSubmit: noop, onToggleStage: noop,
  pendingSkill: "", onPendingSkillChange: noop, onClear: noop, careers: [], onUseCareer: noop, skillGaps: [], onUseSkillGap: noop, ...p,
}));
const rmEmpty = rm();
check("form fields: goal, level, skills, learning style, weekly time, timeline, context",
  ["rm-goal", "rm-level", "rm-skills", "rm-style", "rm-time", "rm-timeline", "rm-context"].every((id) => rmEmpty.includes(`id="${id}"`)), null);
check("submit 'Generate roadmap' enabled; empty state", /<button[^>]*type="submit"(?![^>]*disabled)[^>]*>[\s\S]*?Generate roadmap/.test(rmEmpty) && rmEmpty.includes('data-testid="rm-direct-empty"'), null);
check("form heading can take focus (target after 'Plan a roadmap from this')", /<h2 id="rm-form-title" tabindex="-1"/.test(rmEmpty), null);
const rmPrefill = rm({ careers: [career(1)], skillGaps: [{ key: "direct", label: "UX Designer" }], draft: rmFromGap });
check("optional prefills: matches and skill gap analyses; attached analysis can be removed",
  rmPrefill.includes('data-testid="rm-prefill"') && text(rmPrefill).includes("Use analysis for") && rmPrefill.includes('data-testid="rm-attached-gap"') && text(rmPrefill).includes("Don't use it"), null);
const rmSaved = { input: rmInput, result: roadmap, basedOnSkillGap: "UX Designer", completed: { 1: true } };
const rmDone = rm({ saved: rmSaved, draft: { ...rmInput, skillGap: gap, source: null } });
check("results: stages, projects, progress and print", ["Stage 1", "Project 4", "Print Plan", "Advice for reaching your goal"].every((s) => text(rmDone).includes(s)) && /1\s*\/\s*4|1 of 4/.test(text(rmDone)), text(rmDone).slice(0, 300));
check("result label names its own goal, level and the analysis used (not 'the details above')",
  text(rmDone).includes("Roadmap for UX Designer (some basics (coursework or self-study)), built using your skill gap analysis for UX Designer.") && !text(rmDone).includes("details above") && !rmDone.includes('data-testid="rm-stale-note"'), text(rmDone).match(/Roadmap for[^.]*\./)?.[0]);
const rmNoGap = text(rm({ saved: { ...rmSaved, basedOnSkillGap: null }, draft: { ...rmInput, skillGap: null, source: null } }));
check("result without an analysis says so", rmNoGap.includes("built without a skill gap analysis."), null);
const rmStale = rm({ saved: rmSaved, draft: { ...rmFromCareer, currentLevel: LEVEL } });
check("after a Career Finder prefill: old roadmap labelled as the previous roadmap for its own goal",
  rmStale.includes('data-testid="rm-stale-note"') && text(rmStale).includes("Previous roadmap for UX Designer"), null);
const rmDaily = text(rm({ error: { message: "Our free AI capacity has reached its limit for today.", daily: true }, cooldownSeconds: 9 }));
check("roadmap daily quota: no 'try again in Ns' promise", !/try again in \d+s/i.test(rmDaily) && rmDaily.includes("daily limit resets"), rmDaily);

console.log("--- CV Workspace untouched (static check of the mount)");
const app = readFileSync(new URL("../../src/App.tsx", import.meta.url), "utf8");
check("CV Workspace still mounted the same way (kept mounted, shared coordinator)", app.includes('<div hidden={activeTab !== "cv"}>') && app.includes("<CvWorkspace runShared={requests.runShared}"), null);

console.log("--- opening a tool never sends an AI request (static check of App.tsx)");
/** The body of `const <name> = (...) => { ... };` (up to the first line that closes it). */
const handlerBody = (name: string) => app.match(new RegExp(`const ${name} = \\([^)]*\\) => \\{([\\s\\S]*?)\\n  \\};`))?.[1] ?? null;
const sendsRequest = (body: string | null) => body === null || /requests\.|analyzeSkillGap|generateRoadmap|runShared|postJSON|fetch\(/.test(body);
for (const name of ["handleTabChange", "handleSkillGapMode", "handleRoadmapMode"]) {
  check(`${name}: only changes the view, never sends a request`, !sendsRequest(handlerBody(name)), handlerBody(name));
}
check("handleTabChange is what the sidebar / mobile menu, Dashboard tool cards and Landing Page (openApp) use",
  app.includes("onSelectTab={handleTabChange}") && app.includes("onOpenFeature={handleTabChange}") && /const openApp[\s\S]{0,300}handleTabChange\(tab\)/.test(app), null);
check("explicit buttons still request: Career Finder and Dashboard go through handleAnalyzeSkillGap / handleGenerateRoadmap (deliberate)",
  app.includes("onSelectForSkillGap={(career) =>\n                handleAnalyzeSkillGap(career, DELIBERATE)") && app.includes("onRoadmap={(career) => handleGenerateRoadmap(career, DELIBERATE)}") &&
  sendsRequest(handlerBody("handleAnalyzeSkillGap")) && sendsRequest(handlerBody("handleGenerateRoadmap")), null);
check("career buttons inside the tools still load that career (navigation rules: cached / failed not re-sent)",
  (app.match(/refresh \? DELIBERATE_REFRESH : NAVIGATION/g) ?? []).length === 2, null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
