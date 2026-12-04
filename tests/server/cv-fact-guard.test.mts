// Stage 5A: deterministic fact guard for the CV Improver (src/shared/cvFactGuard.ts).
// A rewrite may only rephrase. These cases document exactly what is allowed and
// what is blocked.
const root = new URL("../../", import.meta.url).href.slice(0, -1);
const { checkRewrite, findPlaceholders } = await import(`${root}/src/shared/cvFactGuard.ts`);

let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };

const APP = "Built a student attendance app using Flutter and Firebase.";
const HACK = "Assisted with organising the coding society hackathon.";
// The line's own entry (title/organisation/other lines) is its context.
const APP_ENTRY = `Attendance App\nUniversity Project\n${APP}\nPresented the app to classmates.`;
const HACK_ENTRY = `Volunteer\nCoding Society\n${HACK}`;
const types = (o: string, i: string, ctx: string) => checkRewrite(o, i, ctx).map((v: any) => `${v.type}:${v.token}`);
const allowed = (label: string, o: string, i: string, ctx: string) => { const r = types(o, i, ctx); check(`allowed: ${label}`, r.length === 0, r); };
const blocked = (label: string, o: string, i: string, ctx: string, expect: string[]) => {
  const r = types(o, i, ctx);
  check(`blocked: ${label} -> ${expect.join(", ")}`, expect.every((e) => r.some((x: string) => x.toLowerCase() === e.toLowerCase())), r);
};

console.log("--- faithful rephrasing is allowed");
allowed("clearer wording, same facts", APP, "Developed a student attendance app with Flutter and Firebase, making attendance easier to record.", APP_ENTRY);
allowed("stronger but accurate verb", APP, "Engineered a student attendance application using Flutter and Firebase.", APP_ENTRY);
allowed("assisting role kept", HACK, "Assisted in organising the Coding Society's annual hackathon.", HACK_ENTRY);
allowed("technology from the same entry", "Presented the app to classmates.", "Presented the Flutter attendance app to classmates.", APP_ENTRY);
allowed("existing number reused", "Worked with 3 classmates on the app.", "Collaborated with 3 classmates to build the app.", "Worked with 3 classmates on the app.");
allowed("'1,000' and '1000' are the same number", "Surveyed 1,000 students.", "Surveyed 1000 students to understand their needs.", "Surveyed 1,000 students.");
allowed("ordinary word 'may' is not a month", APP, "Built an attendance app that teachers may use daily, with Flutter and Firebase.", APP_ENTRY);
allowed("existing leadership kept (led -> led)", "Led a team of 4 students in the robotics club.", "Led a 4-student team in the robotics club.", "Led a team of 4 students in the robotics club.");
allowed("proper placeholder for a missing metric", APP, "Built a Flutter and Firebase attendance app used by [add number of users] students.", APP_ENTRY);

console.log("--- responsibility can never be raised");
for (const verb of ["Led", "Managed", "Headed", "Directed", "Supervised", "Oversaw", "Spearheaded", "Owned", "Orchestrated", "Chaired", "Coordinated", "Mentored", "Co-founded"]) {
  blocked(`'assisted with' -> '${verb}'`, HACK, `${verb} the organisation of the coding society hackathon.`, HACK_ENTRY, [`responsibility:${verb}`]);
}
blocked("'helped' -> 'leading'", "Helped the team prepare event posters.", "Leading the team's poster preparation for events.", "Helped the team prepare event posters.", ["responsibility:leading"]);
blocked("leadership verb from elsewhere in the entry still blocked on this line", HACK, "Led the hackathon logistics.", `${HACK_ENTRY}\nLed a study group.`, ["responsibility:led"]);

console.log("--- no invented facts");
blocked("numbers and percentages", APP, "Built an attendance app used by 500 students, cutting admin time by 40%.", APP_ENTRY, ["number:500", "number:40"]);
blocked("number words", APP, "Built an attendance app used by hundreds of students.", APP_ENTRY, ["number:hundreds"]);
blocked("year", APP, "Built a student attendance app in 2024 using Flutter and Firebase.", APP_ENTRY, ["date:2024"]);
blocked("month", APP, "Built a student attendance app in March using Flutter and Firebase.", APP_ENTRY, ["date:March"]);
blocked("employer / organisation name", APP, "Built an attendance app for Google using Flutter and Firebase.", APP_ENTRY, ["name:Google"]);
blocked("new technology (capitalised and lower case)", APP, "Built a Flutter app with Firebase, deployed on AWS with docker.", APP_ENTRY, ["technology:AWS", "technology:docker"]);
blocked("mixed-case technology", APP, "Built the app with Flutter, Firebase and TypeScript.", APP_ENTRY, ["technology:TypeScript"]);
blocked("achievement claims", APP, "Built an award-winning attendance app using Flutter and Firebase.", APP_ENTRY, ["claim:award-winning"]);
blocked("certification claim", "Completed an online Python course.", "Certified in Python after completing an online course.", "Completed an online Python course.", ["claim:certified"]);
blocked("link", APP, "Built an attendance app (github.com/x/app) using Flutter and Firebase.", APP_ENTRY, ["link:github.com/x/app"]);
blocked("email", APP, "Built an attendance app; contact me at amina@example.com.", APP_ENTRY, ["link:amina@example.com"]);
blocked("fact moved from ANOTHER entry (misattribution)", APP, "Built the attendance app using Flutter, Firebase and SQL.", APP_ENTRY, ["technology:SQL"]);

console.log("--- placeholders");
check("valid placeholders are found", JSON.stringify(findPlaceholders("Used by [add number of users] students; saved [insert time saved].")) === '["[add number of users]","[insert time saved]"]');
check("a placeholder with digits is NOT a placeholder (cannot hide numbers)", findPlaceholders("Used by [add 500 users].").length === 0);
blocked("…and its digits are checked as facts", APP, "Built an app used by [add 500 users] students.", APP_ENTRY, ["number:500"]);
check("other bracketed text is not a placeholder", findPlaceholders("Built an app [award-winning].").length === 0);
blocked("…and is checked as facts", APP, "Built an app [award-winning] using Flutter and Firebase.", APP_ENTRY, ["claim:award-winning"]);

console.log("--- summary may draw on the whole CV, bullets only on their own entry");
const WHOLE_CV = `${APP_ENTRY}\n${HACK_ENTRY}\nSkills\nPython\nSQL`;
allowed("summary mentions skills from elsewhere in the CV", "Computer science student interested in software development.",
  "Computer science student with hands-on Flutter, Firebase, Python and SQL project experience, interested in software development.", WHOLE_CV);
blocked("summary still cannot add facts missing from the whole CV", "Computer science student interested in software development.",
  "Computer science student with 3 internships at Microsoft.", WHOLE_CV, ["number:3", "name:Microsoft"]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
