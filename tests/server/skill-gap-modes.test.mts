// Skill gap request modes, checked at the Gemini request itself (fetch is
// stubbed: no network, no quota). The Career Finder skill gap must send the
// original schema (no practice projects) and return the analysis unchanged;
// the independent ("direct") Skill Gap Analyzer must ask for and sanitize
// practice projects. Also checks that only direct-mode 429 errors carry the
// machine-readable code (Career Finder error bodies are unchanged).
process.env.GEMINI_API_KEY = "test-key-not-real";
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const { handleSkillGap, handleRoadmap, handleCareers } = await import(`${root}/src/server/handlers.ts`);
const { skillGapSchema, directSkillGapSchema } = await import(`${root}/src/server/schemas.ts`);
const { EXPERIENCE_LEVELS } = await import(`${root}/src/shared/toolInputs.ts`);

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };

// ---------------------------------------------------------------- fetch stub
const sent: string[] = [];
let nextReply: () => Response = () => new Response("{}", { status: 500 });
const reply = (data: unknown) => () => new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(data) }] }, finishReason: "STOP" }] }), { status: 200, headers: { "content-type": "application/json" } });
const dailyQuota = () => new Response(JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
  violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }), { status: 429, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (_url: unknown, init: { body?: string } = {}) => { sent.push(String(init.body ?? "")); return nextReply(); }) as typeof fetch;
const lastSchema = () => {
  const body = JSON.parse(sent[sent.length - 1]);
  return body.generationConfig?.responseSchema ?? body.generationConfig?.responseJsonSchema ?? null;
};

const profile = { name: "Test Student", educationLevel: "Undergraduate (Bachelor's)", fieldOfStudy: "CS", skills: ["Python"], interests: ["AI"], careerGoals: "g" };
const career = { id: "da", title: "Data Analyst", tagline: "t", coreSkills: ["SQL"] };
const gap = { careerTitle: "Data Analyst", readinessScore: 50, readinessSummary: "s", skillsYouHave: [{ skill: "Python", howItTransfers: "h" }],
  missingSkills: [{ skill: "SQL", importance: "Essential", whyItMatters: "w" }], priorities: [{ rank: 1, skill: "SQL", timeframe: "2 weeks", reason: "r", actionTip: "a" }] };
const projects = Array.from({ length: 6 }, (_, i) => ({ title: `Project ${i}`, description: "d".repeat(700), skillsPracticed: ["SQL", 7] }));
const details = { targetRole: "Data Analyst", currentSkills: ["Python"], experienceLevel: EXPERIENCE_LEVELS[0], background: "", jobDescription: "" };

console.log("--- schemas");
check("Career Finder skillGapSchema has no practice projects (original schema)",
  !("suggestedProjects" in (skillGapSchema.properties ?? {})) && !(skillGapSchema.required ?? []).includes("suggestedProjects"), skillGapSchema.required);
check("direct schema = original fields + required practice projects",
  "suggestedProjects" in (directSkillGapSchema.properties ?? {}) && (directSkillGapSchema.required ?? []).includes("suggestedProjects") &&
  (skillGapSchema.required ?? []).every((f: string) => (directSkillGapSchema.required ?? []).includes(f)), directSkillGapSchema.required);

console.log("--- Career Finder mode (unchanged behaviour)");
nextReply = reply(gap);
let r = await handleSkillGap({ profile, career });
check("request reaches Gemini and returns 200", r.status === 200, r);
check("Gemini is NOT asked for practice projects (schema and prompt)", !sent[sent.length - 1].includes("suggestedProjects") && !/practice projects|2-3 practical projects/i.test(sent[sent.length - 1]), lastSchema());
check("analysis returned exactly as before (no projects added)", JSON.stringify(r.body.data) === JSON.stringify(gap), r.body.data);

console.log("--- direct mode (independent Skill Gap Analyzer)");
nextReply = reply({ ...gap, suggestedProjects: projects });
r = await handleSkillGap({ mode: "direct", details });
check("request reaches Gemini and returns 200", r.status === 200, r);
check("Gemini IS asked for practice projects (schema requires them)", sent[sent.length - 1].includes("suggestedProjects") && JSON.stringify(lastSchema()).includes("suggestedProjects"), null);
const got = (r.body.data as any).suggestedProjects;
check("practice projects sanitized: at most 4, descriptions truncated, non-string skills dropped",
  got.length === 4 && got.every((p: any) => p.description.length <= 600 && p.skillsPracticed.join() === "SQL"), got);
nextReply = reply(gap);
r = await handleSkillGap({ mode: "direct", details });
check("direct result without projects still accepted (projects optional in the response check)", r.status === 200 && !("suggestedProjects" in (r.body.data as any)), r);

console.log("--- daily quota code");
const calls = sent.length;
nextReply = dailyQuota;
r = await handleSkillGap({ mode: "direct", details });
check("direct skill gap: 429 daily -> code daily_quota and the daily message", r.status === 429 && r.body.code === "daily_quota" && /tomorrow/i.test(r.body.error ?? ""), r);
check("daily quota is not retried (one Gemini call)", sent.length === calls + 1, sent.length - calls);
r = await handleRoadmap({ mode: "direct", details: { goal: "Learn SQL", currentLevel: EXPERIENCE_LEVELS[0], skills: [], learningStyle: "", weeklyTime: "", timeline: "", context: "" } });
check("direct roadmap: 429 daily -> code daily_quota", r.status === 429 && r.body.code === "daily_quota", r);
r = await handleSkillGap({ profile, career });
check("Career Finder skill gap: 429 daily -> body shape unchanged ({ error } only, no code)", r.status === 429 && !("code" in r.body) && /tomorrow/i.test(r.body.error ?? ""), r);
r = await handleCareers(profile);
check("careers: 429 daily -> body shape unchanged (no code)", r.status === 429 && !("code" in r.body), r);
nextReply = () => new Response("{}", { status: 400 });
r = await handleSkillGap({ mode: "direct", details });
check("non-quota errors carry no code", r.status >= 400 && !("code" in r.body), r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
