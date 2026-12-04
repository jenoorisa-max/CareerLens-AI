// No tool may say or imply that another tool (Career Finder, a profile or an
// assessment) must be completed first. Two layers:
// 1. Rendered text of the real components in their "nothing done yet" state
//    (what a new user actually sees: sidebar, dashboard, both tool pages with
//    their own forms, landing page), plus every state with Career Finder results.
// 2. Every string literal and JSX text in the user-facing source files, so a
//    message in a branch not rendered here (an error or empty state) is caught too.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const { readFileSync } = await import("node:fs");
const load = async (p: string) => (await import(`${root}/src/components/${p}.tsx`)).default;
const [SidebarNav, DashboardOverview, SkillGapAnalyzer, LearningRoadmap, DirectSkillGap, DirectRoadmap, LandingPage] =
  await Promise.all(["SidebarNav", "DashboardOverview", "SkillGapAnalyzer", "LearningRoadmap", "DirectSkillGap", "DirectRoadmap", "LandingPage"].map(load));
const T = await import(`${root}/src/lib/tools.ts`);
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const noop = () => {};
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

/** Wording that makes a tool look locked or dependent on another tool. */
const PROHIBITED: Array<[string, RegExp]> = [
  ["unlock / locked", /\bun-?lock|\blocked\b/i],
  ["complete Career Finder / a profile / an assessment first", /complete (your )?(student )?(profile|career finder|assessment)|career finder first|finder first/i],
  ["start with Career Finder (as a requirement)", /start with career finder/i],
  ["requires / needs Career Finder", /(requires?|needs?|required) (a |an |the |your )?(career finder|assessment|student profile|profile first)/i],
  ["before you can / only after", /before you can (use|open|access|analy|build|generate)|only (available )?after (you )?(complete|finish|use)/i],
  ["numbered prerequisite steps (Step 2 / Step 3)", /\bstep [23]\b/i],
];
const offences = (s: string) => PROHIBITED.filter(([, re]) => re.test(s)).map(([name]) => `${name}: "${s.match(PROHIBITED.find(([, r]) => r.test(s))![1])?.[0]}"`);

console.log("--- the check itself catches the old wording");
for (const old of [
  "Complete your student profile to unlock 3 AI career matches, skill gap insights, and a custom roadmap.",
  "Complete Career Finder First", "Start with Career Finder", "Step 2", "Requires Career Finder",
]) check(`detects: ${old}`, offences(old).length > 0, old);
check("allows suggestions: 'Not sure where to start? Try Career Finder'", offences("Not sure where to start? Try Career Finder. Every tool works on its own.").length === 0, null);

console.log("--- rendered UI, nothing done yet (new user)");
const sidebar = (p: object = {}) => renderToStaticMarkup(React.createElement(SidebarNav, {
  activeTab: "dashboard", onSelectTab: noop, pageTitle: "Dashboard", profile: null, hasCareers: false, selectedCareer: null, hasSkillGap: false, hasRoadmap: false, onReset: noop, ...p,
}));
const dashboard = renderToStaticMarkup(React.createElement(DashboardOverview, {
  profile: null, careerResults: null, selectedCareer: null, skillGapsByCareer: {}, roadmapsByCareer: {}, completedStages: {},
  pending: { careers: false, skillGap: false, roadmap: false }, cooldownSeconds: 0, onOpenFeature: noop, onSkillGap: noop, onRoadmap: noop,
}));
const sgPanel = React.createElement(DirectSkillGap, { draft: T.EMPTY_SKILL_GAP_DRAFT, onDraftChange: noop, saved: null, isLoading: false, error: null, cooldownSeconds: 0,
  onSubmit: noop, pendingSkill: "", onPendingSkillChange: noop, onClear: noop, careers: [], onUseCareer: noop, onPlanRoadmap: noop });
const rmPanel = React.createElement(DirectRoadmap, { draft: T.EMPTY_ROADMAP_DRAFT, onDraftChange: noop, saved: null, isLoading: false, error: null, cooldownSeconds: 0,
  onSubmit: noop, onToggleStage: noop, pendingSkill: "", onPendingSkillChange: noop, onClear: noop, careers: [], onUseCareer: noop, skillGaps: [], onUseSkillGap: noop });
const skillGapPage = renderToStaticMarkup(React.createElement(SkillGapAnalyzer, { profile: null, careers: [], selectedCareer: null, analysis: null, isLoading: false,
  onSelectCareer: noop, onGoToRoadmap: noop, onGoToFinder: noop, directPanel: sgPanel }));
const roadmapPage = renderToStaticMarkup(React.createElement(LearningRoadmap, { profile: null, careers: [], selectedCareer: null, roadmap: null, isLoading: false,
  onSelectCareerForRoadmap: noop, directPanel: rmPanel }));
const landing = renderToStaticMarkup(React.createElement(LandingPage, { onGetStarted: noop, onOpenFeature: noop }));
for (const [name, html] of [["Sidebar", sidebar()], ["Dashboard", dashboard], ["Skill Gap Analyzer page", skillGapPage], ["Learning Roadmap page", roadmapPage], ["Landing Page", landing]] as const) {
  check(`${name}: no prerequisite or locked wording`, offences(text(html)).length === 0, offences(text(html)));
}
check("Skill Gap Analyzer page shows its own usable form (not a gate)", skillGapPage.includes('id="sg-target-role"') && /<button[^>]*type="submit"(?![^>]*disabled)/.test(skillGapPage), null);
check("Learning Roadmap page shows its own usable form (not a gate)", roadmapPage.includes('id="rm-goal"') && /<button[^>]*type="submit"(?![^>]*disabled)/.test(roadmapPage), null);
check("Sidebar (new user): every tool is a plain, enabled button", ["Career Finder", "Skill Gap Analyzer", "Learning Roadmap", "CV Workspace"].every((t) =>
  new RegExp(`<button(?![^>]*disabled)[^>]*>[\\s\\S]*?${t}`).test(sidebar())) && text(sidebar()).includes("Every tool works on its own"), null);
const profile = { name: "Amina", educationLevel: "U", fieldOfStudy: "CS", skills: ["x"], interests: ["y"], careerGoals: "g" };
check("Sidebar (with Career Finder results): no prerequisite wording", offences(text(sidebar({ profile, hasCareers: true }))).length === 0, null);

console.log("--- every string in the user-facing source files");
const FILES = ["components/SidebarNav.tsx", "components/DashboardOverview.tsx", "components/SkillGapAnalyzer.tsx", "components/LearningRoadmap.tsx",
  "components/DirectSkillGap.tsx", "components/DirectRoadmap.tsx", "components/SkillGapResults.tsx", "components/RoadmapResults.tsx",
  "components/ModeSwitch.tsx", "components/CareerFinder.tsx", "components/LandingPage.tsx", "App.tsx"];
for (const f of FILES) {
  const src = readFileSync(new URL(`../../src/${f}`, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // comments are not UI
  // string literals and JSX text between tags
  const pieces = [...src.matchAll(/"([^"\n]{3,})"|`([^`]{3,})`|>([^<>{}\n]*[A-Za-z][^<>{}\n]*)</g)].map((m) => m[1] ?? m[2] ?? m[3]);
  const bad = pieces.flatMap(offences);
  check(`${f}: no prerequisite or locked wording in any UI string`, bad.length === 0, bad);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
