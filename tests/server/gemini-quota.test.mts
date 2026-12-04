// Stage 5A: free-tier quota handling. Gemini's 429 body (QuotaFailure details)
// tells per-minute limits apart from the daily quota; anything that cannot be
// read reliably gets a neutral message. Offline: fetch is mocked.
const FAKE_KEY = "AIzaSyFAKE_QUOTA_KEY_0123456789abcdefgh";
process.env.GEMINI_API_KEY = FAKE_KEY;
delete process.env.GEMINI_MODEL;
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const runSlow = !process.argv.includes("--fast");
const { generateStructuredJSON, formatGeminiError, quotaCategoryOf } = await import(`${root}/src/server/gemini.ts`);
const { handleCareers } = await import(`${root}/src/server/handlers.ts`);
const { handleCvAnalyze } = await import(`${root}/src/server/cv/handlers.ts`);
const { handleCvExtract } = await import(`${root}/src/server/cv/extract.ts`);
const { handleCvImprove } = await import(`${root}/src/server/cv/improve.ts`);
const { Type } = await import(`${root}/node_modules/@google/genai/dist/node/index.mjs`);

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)?.slice(0, 400)}`); };

// The exact wording approved for Stage 5A.
const MSG = {
  minuteCv: "We're experiencing high AI traffic right now. Please wait a moment and try again. Your CV is safe!",
  minute: "We're experiencing high AI traffic right now. Please wait a moment and try again.",
  day: "Our free AI capacity has reached its limit for today. Please come back tomorrow and try again. Thank you for your patience!",
  temporaryCv: "Something went wrong while processing your request. Please try again shortly. Your CV is safe.",
  temporary: "Something went wrong while processing your request. Please try again shortly.",
  unknownCv: "Our free AI capacity is under heavy demand right now. Please try again later. Your CV is safe.",
  unknown: "Our free AI capacity is under heavy demand right now. Please try again later.",
};

// ------------------------------------------------------------ fetch mock
let calls = 0;
let next: () => Response = () => new Response("{}");
globalThis.fetch = (async () => { calls++; return next(); }) as typeof fetch;
const json = (body: unknown, status: number) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const quota429 = (violations: unknown[], extra: unknown[] = []) => json({
  error: {
    code: 429, status: "RESOURCE_EXHAUSTED",
    message: "You exceeded your current quota, please check your plan and billing details.",
    details: [
      { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations },
      { "@type": "type.googleapis.com/google.rpc.Help", links: [{ description: "Learn more about Gemini API quotas", url: "https://ai.google.dev/gemini-api/docs/rate-limits" }] },
      ...extra,
    ],
  },
}, 429);
const v = (quotaId: string, metric = "generativelanguage.googleapis.com/generate_content_free_tier_requests", value = "15") =>
  ({ quotaMetric: metric, quotaId, quotaDimensions: { location: "global", model: "gemini-3.1-flash-lite" }, quotaValue: value });
const RETRY = { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "36s" };

const logs: string[] = [];
const origErr = console.error;
console.error = (...a: unknown[]) => { logs.push(a.map(String).join(" ")); };
const schema = { type: Type.OBJECT, properties: { a: { type: Type.STRING } } };
async function geminiError(response: () => Response) {
  next = response; calls = 0;
  try { await generateStructuredJSON({ systemInstruction: "s", prompt: "Student CV text: PRIVATE-CV-CONTENT", responseSchema: schema }); return { error: null }; }
  catch (error) { return { error }; }
}

const SCENARIOS: Array<[string, () => Response, "minute" | "day" | undefined]> = [
  ["daily request quota (RPD)", quota429([v("GenerateRequestsPerDayPerProjectPerModel-FreeTier", undefined, "500")], [RETRY]), "day"],
  ["per-minute request limit (RPM)", quota429([v("GenerateRequestsPerMinutePerProjectPerModel-FreeTier")], [RETRY]), "minute"],
  ["per-minute input-token limit (TPM)", quota429([v("GenerateContentInputTokensPerModelPerMinute-FreeTier", "generativelanguage.googleapis.com/generate_content_free_tier_input_token_count", "250000")]), "minute"],
  ["minute AND day exceeded together -> day wins", quota429([v("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"), v("GenerateRequestsPerDayPerProjectPerModel-FreeTier")]), "day"],
  ["daily limit of 0 (no free quota left)", quota429([v("GenerateRequestsPerDayPerProjectPerModel-FreeTier", undefined, "0")]), "day"],
  ["daily limit named only by its metric", quota429([{ quotaMetric: "generativelanguage.googleapis.com/generate_requests_per_model_per_day" }]), "day"],
  ["bare 429 without details", json({ error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } }, 429), undefined],
  ["429 with non-JSON body", () => new Response("Too Many Requests", { status: 429, headers: { "content-type": "text/plain" } }), undefined],
  ["429 details in an unexpected shape", json({ error: { code: 429, details: [{ violations: "PerDay" }] } }, 429), undefined],
  ["429 whose free-text message says 'per day' but has no quota details (not guessed)", json({ error: { code: 429, message: "Quota exceeded per day for this project.", status: "RESOURCE_EXHAUSTED" } }, 429), undefined],
  ["429 with an unrecognised quota id", quota429([v("SomeNewQuotaKind-FreeTier")]), undefined],
];

console.log("--- quota category is read from Gemini's 429 details (never guessed)");
for (const [label, response, expected] of SCENARIOS) {
  const { error } = await geminiError(response);
  const general = formatGeminiError(error);
  const cv = formatGeminiError(error, { context: "cv" });
  const want = expected === "day" ? [MSG.day, MSG.day, "daily_quota"] : expected === "minute" ? [MSG.minute, MSG.minuteCv, "rate_limited"] : [MSG.unknown, MSG.unknownCv, "quota_exhausted"];
  check(`${label}: ${expected ?? "unknown"} -> exact wording (general + CV), code ${want[2]}, status 429, NOT retried`,
    quotaCategoryOf(error) === expected && general.status === 429 && cv.status === 429 && general.message === want[0] && cv.message === want[1] && general.code === want[2] && calls === 1,
    { cat: quotaCategoryOf(error), general, cv, calls });
}
check("daily message never suggests retrying in a moment/minutes", !/moment|minute|shortly/i.test(MSG.day));
check("per-minute message never mentions tomorrow", !/tomorrow|today/i.test(MSG.minute));
check("neutral message makes no time promise either way", !/moment|minute|tomorrow|today|shortly/i.test(MSG.unknown));

console.log("--- logs: quota category recorded, no content or key");
logs.length = 0;
await geminiError(SCENARIOS[0][1]);
await geminiError(SCENARIOS[1][1]);
const logText = logs.join("\n");
check("log lines include the quota category for triage", logText.includes('"quota":"day"') && logText.includes('"quota":"minute"'), logs);
check("log lines never include the prompt/CV text or the API key", !logText.includes("PRIVATE-CV-CONTENT") && !logText.includes(FAKE_KEY));

console.log("--- other errors share one wording; CV features add 'Your CV is safe.'");
const temp = [
  ["HTTP 503 overload", json({ error: { code: 503, message: "overloaded", status: "UNAVAILABLE" } }, 503)],
  ["HTTP 500", json({ error: { code: 500, message: "internal", status: "INTERNAL" } }, 500)],
  ["HTTP 400 (non-retryable)", json({ error: { code: 400, message: "bad", status: "INVALID_ARGUMENT" } }, 400)],
  ["malformed JSON output", json({ candidates: [{ content: { role: "model", parts: [{ text: "{not json" }] }, finishReason: "STOP" }] }, 200)],
  ["empty output", json({ candidates: [{ content: { role: "model", parts: [] }, finishReason: "STOP" }] }, 200)],
] as const;
for (const [label, response] of temp) {
  if (!runSlow && label.startsWith("HTTP 5")) continue; // retried with real backoff (several seconds)
  const { error } = await geminiError(response as () => Response);
  const g = formatGeminiError(error), c = formatGeminiError(error, { context: "cv" });
  check(`${label}: general and CV wording`, g.message === MSG.temporary && c.message === MSG.temporaryCv && g.code === undefined, { g, c });
}
{
  const saved = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
  const { error } = await geminiError(json({}, 200));
  process.env.GEMINI_API_KEY = saved;
  check("missing key: unchanged 'temporarily unavailable' message (configuration, not temporary)",
    formatGeminiError(error).message === "The AI service is temporarily unavailable. Please try again later." && formatGeminiError(error, { context: "cv" }).status === 500);
}

console.log("--- consistent across features (real handlers)");
const profile = { name: "Student", educationLevel: "Undergraduate", fieldOfStudy: "CS", skills: ["Python"], interests: ["AI"], careerGoals: "Data work" };
const consent = { geminiFreeTier: true, noPermanentStorage: true };
const cvText = "Amina Tariq. BS Computer Science 2021 - 2025. Projects: Built a student attendance app using Flutter and Firebase. Skills: Python, SQL, Flutter.";
const doc = { sections: [{ id: "s1", kind: "projects", heading: "Projects", entries: [{ id: "s1e1", title: "Attendance App", organization: "", dates: "", location: "", lines: [{ id: "s1e1l1", text: "Built a student attendance app using Flutter and Firebase." }] }] }] };
for (const [kind, response, careerMsg, cvMsg, code] of [
  ["daily", SCENARIOS[0][1], MSG.day, MSG.day, "daily_quota"],
  ["per-minute", SCENARIOS[1][1], MSG.minute, MSG.minuteCv, "rate_limited"],
  ["unknown 429", SCENARIOS[6][1], MSG.unknown, MSG.unknownCv, "quota_exhausted"],
] as const) {
  next = response; const career = await handleCareers(profile);
  next = response; const analyze = await handleCvAnalyze({ consent, source: { kind: "text", text: cvText } });
  next = response; const extract = await handleCvExtract({ consent, source: { kind: "text", text: cvText } });
  next = response; const improve = await handleCvImprove({ consent, document: doc });
  check(`${kind}: Career Finder uses the general wording (no CV mention); body shape unchanged`,
    career.status === 429 && career.body.error === careerMsg && !/CV/.test(String(career.body.error)) && Object.keys(career.body).join() === "error", career);
  check(`${kind}: CV Analyzer, CV extract and CV improve use the CV wording and the same code`,
    [analyze, extract, improve].every((r) => r.status === 429 && r.body.error === cvMsg && r.body.code === code), [analyze.body, extract.body, improve.body]);
}

console.error = origErr;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
