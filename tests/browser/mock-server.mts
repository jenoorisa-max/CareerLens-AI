// Runs the real server.ts with Gemini mocked (no network, no quota).
// Careers -> valid result; Skill Gap -> always 503; Roadmap -> valid result.
process.env.GEMINI_API_KEY = "AIzaSyMOCK_KEY_FOR_LOCAL_BROWSER_TEST_000";
process.env.PORT = process.env.PORT || "3123";
const root = new URL("../../", import.meta.url).href.slice(0, -1); // repository root (no trailing slash)

const career = (n: number) => ({ id: `c${n}`, title: `Mock Career ${n}`, matchScore: 90 - n, tagline: "Mock tagline", explanation: "Mock explanation.",
  whyItFitsProfile: "Mock fit.", dayToDay: ["Task one", "Task two"], coreSkills: ["SQL", "Python"], growthOutlook: "Growing." });
const CAREERS = { profileSummary: "Mock profile summary.", careers: [career(1), career(2), career(3)] };
const stage = (n: number) => ({ stageNumber: n, title: `Stage ${n}`, duration: "2 weeks", goal: "Goal", topics: ["Topic"], tools: ["Tool"],
  resources: [{ title: "Resource", type: "Course", description: "Desc" }], project: { title: "Project", description: "Desc", deliverables: ["One"] } });
const ROADMAP = { careerTitle: "Mock Career 1", totalDuration: "8 weeks", overview: "Overview", stages: [1, 2, 3, 4].map(stage), careerLaunchTip: "Tip" };

function mockCvAnalysis(withJobMatch: boolean) {
  const sc = (score: number, explanation: string) => ({ score, explanation });
  return {
    cvReadable: true, readabilityNote: "", candidateStage: "Student", overallScore: 72,
    overallSummary: "A solid student CV with relevant projects; descriptions could show more impact.",
    categoryScores: { contentQuality: sc(68, "Projects are relevant but outcomes are vague."), completeness: sc(74, "Core sections are present."),
      careerRelevance: sc(80, "Skills fit software roles."), professionalPresentation: sc(70, "Mostly consistent formatting.") },
    strengths: ["Relevant Flutter project", "Clear education section"], weaknesses: ["Vague society role", "No summary"],
    missingSections: [{ section: "Professional summary", importance: "Recommended", suggestion: "Add a two-line summary of your goals." }],
    languageIssues: [{ type: "Style", excerpt: "Helped with various tasks", issue: "Vague wording", suggestion: "Name the tasks you did." }],
    weakDescriptions: [{ excerpt: "Helped with various tasks in the computing society.", problem: "Generic", suggestion: "Describe a specific contribution." }],
    formattingIssues: [{ issue: "Dates are missing for projects", suggestion: "Add month and year to each project." }],
    ats: { estimatedScore: 66, summary: "Mostly parseable; simple layout.", parsingRisks: ["Contact details on one line with separators"] },
    keywords: { present: ["Flutter", "Python"], missing: ["Git", "REST APIs"] },
    improvements: [{ priority: "Low", action: "Add a summary", reason: "Helps recruiters scan." }, { priority: "High", action: "Quantify your attendance app", reason: "Shows impact." }],
    ...(withJobMatch ? { jobMatch: { matchScore: 74, summary: "Good fit for a junior mobile role.", matchedRequirements: ["Flutter"], gaps: ["Git"] } } : {}),
  };
}

const realFetch = globalThis.fetch;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (url: any, init?: any) => {
  if (!String(url).includes("generativelanguage.googleapis.com")) return realFetch(url, init);
  const body = String(init?.body ?? "");
  // Optional test knobs (unset = previous behaviour):
  // MOCK_DELAY_MS delays every response (to observe loading states);
  // MOCK_CAREERS_STATUS makes the career search fail with that HTTP status.
  const delay = Number(process.env.MOCK_DELAY_MS || 0);
  if (delay > 0) await new Promise((r) => setTimeout(r, delay));
  // CV Analyzer: markers in the job description pick a scenario
  // (MOCK_UNREADABLE -> unreadable verdict, MOCK_OVERLOAD -> 503).
  // CV Improver (Stage 5B): extraction and improvement.
  const reply = (data: unknown) => json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(data) }] }, finishReason: "STOP" }] });
  const promptText = () => { const out: string[] = []; const walk = (v: any) => { if (typeof v === "string") out.push(v); else if (v && typeof v === "object") Object.values(v).forEach(walk); }; try { walk(JSON.parse(body)); } catch { /* not JSON */ } return out.join("\n"); };
  if (body.includes("Transcribe this CV into structured sections")) {
    if (body.includes("MOCK_UNREADABLE")) { console.log("[mock] cv-extract -> 200 (unreadable)"); return reply({ cvReadable: false, readabilityNote: "The text is too faint to read.", sections: [] }); }
    console.log("[mock] cv-extract -> 200");
    return reply({ cvReadable: true, readabilityNote: "", sections: [
      { kind: "summary", heading: "Profile", entries: [{ title: "", organization: "", dates: "", location: "", lines: ["Computer science student interested in mobile development."] }] },
      { kind: "education", heading: "Education", entries: [{ title: "BS Computer Science", organization: "University of Lahore", dates: "2021 - 2025", location: "", lines: [] }] },
      { kind: "projects", heading: "Projects", entries: [{ title: "Attendance App", organization: "", dates: "", location: "", lines: ["Built a student attendance app using Flutter and Firebase.", "Presented the app to classmates."] }] },
      { kind: "experience", heading: "Volunteering", entries: [{ title: "Volunteer", organization: "Computing Society", dates: "2023", location: "", lines: [
        "Helped with various tasks in the computing society.", "Organised weekly coding meetups.", "Contact: amina.tariq@example.com"] }] },
      { kind: "skills", heading: "Skills", entries: [{ title: "", organization: "", dates: "", location: "", lines: ["Python", "SQL", "Flutter"] }] },
    ] });
  }
  if (body.includes("Improve the wording of these CV lines")) {
    const prompt = promptText();
    if (prompt.includes("MOCK_DAILY")) {
      console.log("[mock] cv-improve -> 429 (daily)");
      return json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }, 429);
    }
    if (prompt.includes("MOCK_MINUTE")) {
      console.log("[mock] cv-improve -> 429 (per minute)");
      return json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier" }] }] } }, 429);
    }
    const block = prompt.match(/<<<CV_LINES\n([\s\S]*?)\nCV_LINES>>>/);
    const units: Array<{ id: string; text: string }> = block ? JSON.parse(block[1]) : [];
    const rewrite = (t: string) =>
      t.startsWith("Built a student attendance app") ? "Developed a student attendance app with Flutter and Firebase, used by [add number of users] students."
        : t.startsWith("Helped with various tasks") ? "Led the computing society's events team of 20 members." // must be blocked
        : t.startsWith("Computer science student interested") ? "Computer science student with hands-on Flutter and Firebase project experience, interested in mobile development."
        : t.startsWith("Organised weekly coding meetups") ? "Organised weekly coding meetups for fellow society members."
        : t;
    console.log(`[mock] cv-improve -> 200 (${units.length} lines)`);
    return reply({ items: units.map((u) => ({ id: u.id, improved: rewrite(u.text), reason: rewrite(u.text) === u.text ? "Already clear." : "Clearer, more professional wording." })) });
  }
  if (body.includes("Analyse this CV")) {
    if (body.includes("MOCK_OVERLOAD")) {
      console.log("[mock] cv-analyze -> 503");
      return json({ error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" } }, 503);
    }
    const cv = body.includes("MOCK_UNREADABLE") ? { cvReadable: false, readabilityNote: "Page 2 is too blurry to read." } : mockCvAnalysis(body.includes("JOB_DESCRIPTION"));
    console.log(`[mock] cv-analyze -> 200${body.includes("MOCK_UNREADABLE") ? " (unreadable)" : ""}`);
    return json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(cv) }] }, finishReason: "STOP" }] });
  }
  // Interview Preparation: questions echo the typed role; the evaluation has
  // one fixed evaluation per answered question (echoing its id).
  // Markers in the typed role (questions) or any answer (evaluation) pick a
  // failure: MOCK_503 -> busy model (503); MOCK_DAILY -> free daily quota used
  // up (429). An answer containing MOCK_PARTIAL gets feedback that says nothing,
  // so the server drops it (a partial report).
  // Interview Preparation, Get Suggestions: one guide echoing the typed role
  // (6 questions, all four tip sections). Markers in the role pick a variant:
  // MOCK_503 -> busy model (503); MOCK_DAILY -> daily quota (429);
  // MOCK_MALFORMED -> too few questions (invalid shape, so the server retries
  // once and then fails); MOCK_FIVE -> a valid guide with 5 questions.
  if (body.includes("Create an interview preparation guide for a candidate")) {
    const role = promptText().match(/preparing for this role: "([^"]*)"/)?.[1] ?? "";
    if (role.includes("MOCK_503")) {
      console.log("[mock] interview-guide -> 503");
      return json({ error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" } }, 503);
    }
    if (role.includes("MOCK_DAILY")) {
      console.log("[mock] interview-guide -> 429 (daily)");
      return json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }, 429);
    }
    const n = role.includes("MOCK_MALFORMED") ? 2 : role.includes("MOCK_FIVE") ? 5 : 6;
    console.log(`[mock] interview-guide -> 200 (${n} questions)`);
    return reply({
      overview: `Mock guide overview for ${role}.`,
      questions: Array.from({ length: n }, (_, i) => ({
        question: `Mock guide question ${i + 1} for ${role}?`,
        suggestedAnswer: `Mock suggested answer ${i + 1}. In [your university project] I worked on a task like this, and I would explain the steps clearly, with one concrete example and the result.`,
        whyItWorks: `Mock why it works ${i + 1}.`,
        proTip: `Mock pro tip ${i + 1}.`,
      })),
      tips: {
        before: ["Mock before tip: research the company.", "Mock before tip: review the job description."],
        during: ["Mock during tip: make eye contact.", "Mock during tip: give structured answers."],
        after: ["Mock after tip: send a thank-you email."],
        mistakes: ["Mock mistake: very long answers.", "Mock mistake: pretending to know."],
      },
    });
  }
  if (body.includes("realistic interview questions for a candidate") || body.includes("Evaluate a candidate's answers to a practice interview")) {
    const prompt = promptText();
    const isQuestions = body.includes("realistic interview questions for a candidate");
    const marker = isQuestions ? prompt.match(/interviewing for this role: "([^"]*)"/)?.[1] ?? "" : [...prompt.matchAll(/\nAnswer:\n([\s\S]*?)\nITEM>>>/g)].map((m) => m[1]).join("\n");
    const what = isQuestions ? "interview-questions" : "interview-evaluate";
    if (marker.includes("MOCK_503")) {
      console.log(`[mock] ${what} -> 503`);
      return json({ error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" } }, 503);
    }
    if (marker.includes("MOCK_DAILY")) {
      console.log(`[mock] ${what} -> 429 (daily)`);
      return json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }, 429);
    }
    if (isQuestions) {
      console.log(`[mock] ${what} -> 200`);
      const technical = !prompt.includes("Interview type: HR / Behavioral");
      return reply({ overview: `Mock overview for ${marker}.`, questions: [1, 2, 3, 4, 5, 6].map((n) => ({
        question: `Mock question ${n} for ${marker}?`, category: technical && n % 2 ? "Technical" : "Behavioral",
        whatTheyAssess: `Mock assessment ${n}.`, answerTip: `Mock tip ${n}.` })) });
    }
    const items = [...prompt.matchAll(/<<<ITEM (\w+)\n[\s\S]*?\nAnswer:\n([\s\S]*?)\nITEM>>>/g)].map((m) => ({ id: m[1], answer: m[2] }));
    console.log(`[mock] ${what} -> 200 (${items.map((i) => i.id).join(",")})`);
    const evaluation = (id: string, says: boolean) => says ? {
      questionId: id, overallFeedback: `Mock overall feedback for ${id}: a relevant answer that needs a clear result.`, strengths: ["Mock strength"], improvements: ["Mock improvement"],
      missingPoints: ["Mock missing point"], communication: "Mock communication feedback.", suggestions: ["Mock suggestion"],
      rubric: [{ criterion: "Relevance to the question", rating: "Strong", comment: "Mock reason." }, { criterion: "Depth and accuracy", rating: "Developing", comment: "Mock reason." },
        { criterion: "Structure and clarity", rating: "Developing", comment: "Mock reason." }, { criterion: "Examples and evidence", rating: "Needs work", comment: "Mock reason." }],
      improvedAnswer: "Mock improved answer with [your project]." }
      : { questionId: id, overallFeedback: "", strengths: [], improvements: [], missingPoints: [], communication: "", suggestions: [], rubric: [], improvedAnswer: "" };
    return reply({ summary: `Mock summary across ${items.length} answers.`, priorities: ["Mock priority one", "Mock priority two"],
      evaluations: items.map((i) => evaluation(i.id, !i.answer.includes("MOCK_PARTIAL"))) });
  }
  const isCareers = !body.includes("Skill Gap Analysis") && !body.includes("Learning Roadmap");
  if (isCareers && process.env.MOCK_CAREERS_STATUS) {
    const status = Number(process.env.MOCK_CAREERS_STATUS);
    console.log(`[mock] careers -> ${status}`);
    return json({ error: { code: status, message: "Mock failure", status: "INVALID_ARGUMENT" } }, status);
  }
  if (body.includes("Skill Gap Analysis") && process.env.MOCK_SKILLGAP !== "ok") {
    console.log("[mock] skill-gap -> 503");
    return json({ error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" } }, 503);
  }
  const GAP = { careerTitle: "Mock Career 1", readinessScore: 60, readinessSummary: "Mock readiness.", skillsYouHave: [{ skill: "SQL", howItTransfers: "h" }],
    missingSkills: [{ skill: "Statistics", importance: "Essential", whyItMatters: "w" }], priorities: [{ rank: 1, skill: "Statistics", timeframe: "2 weeks", reason: "r", actionTip: "a" }] };
  // Independent tools ("direct" mode): the result echoes the role or goal the
  // user typed, and the skill gap includes practice projects. The Career
  // Finder flow above keeps its exact previous responses.
  const direct = promptText();
  const role = direct.match(/someone who wants to work as: "([^"]*)"/)?.[1];
  const goalText = direct.match(/Learning Roadmap for this goal: "([^"]*)"/)?.[1];
  // Markers in a typed role or goal pick a failure (direct mode only):
  // MOCK_503 -> busy model (503); MOCK_DAILY -> free daily quota used up (429).
  const marker = `${role ?? ""} ${goalText ?? ""}`;
  if (marker.includes("MOCK_503")) {
    console.log("[mock] direct -> 503");
    return json({ error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" } }, 503);
  }
  if (marker.includes("MOCK_DAILY")) {
    console.log("[mock] direct -> 429 (daily)");
    return json({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "You exceeded your current quota.", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure",
      violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } }, 429);
  }
  if (role !== undefined && body.includes("Skill Gap Analysis")) {
    console.log("[mock] skill-gap (direct) -> 200");
    return reply({ ...GAP, careerTitle: role, suggestedProjects: [
      { title: "Mock practice project", description: "Build a small portfolio piece.", skillsPracticed: ["Statistics"] },
      { title: "Second mock project", description: "Write up what you learned.", skillsPracticed: ["SQL", "Writing"] },
    ] });
  }
  const goal = direct.match(/Learning Roadmap for this goal: "([^"]*)"/)?.[1];
  if (goal !== undefined) {
    const withGap = direct.includes("Skill Gap Context");
    console.log(`[mock] roadmap (direct${withGap ? ", with skill gap" : ""}) -> 200`);
    return reply({ ...ROADMAP, careerTitle: goal, overview: withGap ? "Overview built on your skill gap analysis." : "Overview" });
  }
  const data = body.includes("Skill Gap Analysis") ? GAP : body.includes("Learning Roadmap") ? ROADMAP : CAREERS;
  console.log(`[mock] ${data === GAP ? "skill-gap" : data === ROADMAP ? "roadmap" : "careers"} -> 200`);
  return json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(data) }] }, finishReason: "STOP" }] });
}) as typeof fetch;

await import(`${root}/server.ts`);
