// Runs the automated regression suite: `npm test` (all) or `npm run test:fast`
// (skips the real-time 75s Gemini budget checks). Each suite prints
// "N passed, M failed"; this runner totals them and fails on any failure or a
// suite that does not finish. No network calls and no Gemini quota are used.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const tsxCli = fileURLToPath(new URL("../node_modules/tsx/dist/cli.mjs", import.meta.url));
const fast = process.argv.includes("--fast");

const SUITES = [
  "tests/server/handlers.test.mts",              // Step A: shared handlers, validation, API wrappers
  "tests/server/gemini.test.mts",                // Step B/B2: retries, timeouts, 75s budget, safe errors, logs
  "tests/server/gemini-parts.test.mts",          // CV Analyzer Stage 2: optional inline PDF/image parts, text-only unchanged
  "tests/server/express.test.mts",               // Local server: SPA fallback, API 404/405, JSON errors, npm start, vercel.json
  "tests/server/cv-analyze.test.mts",            // CV Analyzer Stage 3: /api/cv-analyze validation, consent, privacy, AI output
  "tests/server/gemini-quota.test.mts",          // Stage 5A: per-minute vs daily free-tier quota, shared error wording
  "tests/server/cv-fact-guard.test.mts",         // Stage 5A: deterministic fact guard (no invented facts, no raised responsibility)
  "tests/server/cv-improver.test.mts",           // Stage 5A: /api/cv-extract and /api/cv-improve
  "tests/server/skill-gap-modes.test.mts",       // Career Finder vs independent skill gap: schema sent to Gemini, projects, 429 codes
  "tests/server/interview.test.mts",             // Interview Preparation: validation, /api/interview questions + feedback, AI output, quota, network, timeout
  "tests/server/interview-guide.test.mts",       // Interview Get Suggestions: guide validation, one Gemini request, schema, prompt, sanitizing, failures
  "tests/frontend/api-and-display.test.mts",     // D1: postJSON, score clamping, padding, render
  "tests/frontend/request-coordination.test.mts",// D2 + follow-up: dedupe, sessions, roadmap wait, failures
  "tests/frontend/cooldown.test.mts",            // D3: 15s cooldown after 503/429
  "tests/frontend/session.test.mts",             // D4: session persistence, validator move
  "tests/frontend/finder-draft.test.mts",        // Career Finder unsubmitted form kept in sessionStorage
  "tests/frontend/shared-profile.test.mts",      // D4 follow-up: shared profile validation, stage numbers
  "tests/frontend/form-limits.test.mts",         // Career Finder input limits match the server
  "tests/frontend/design-tokens.test.mts",       // Phase 1 design tokens, fonts, safe naming, contrast
  "tests/frontend/landing.test.mts",             // Phase 1 Landing Page content, structure, honesty rules
  "tests/frontend/landing-theme.test.mts",       // Premium Lavender homepage: scoping, contrast, tool accents, motion, footer
  "tests/frontend/social-metadata.test.mts",     // Link previews and SEO: approved homepage wording, absolute URLs, share image
  "tests/frontend/app-theme.test.mts",           // Premium Lavender app pages: scoping (homepage untouched), contrast, tool accents
  "tests/frontend/dashboard.test.mts",           // Phase 1 Dashboard journey logic and overview (real data only)
  "tests/frontend/career-finder.test.mts",       // Phase 1 Career Finder structure, states, accessibility
  "tests/frontend/skill-gap.test.mts",           // Phase 1 Skill Gap Analyzer structure, states, accessibility
  "tests/frontend/roadmap.test.mts",             // Phase 1 Learning Roadmap stage status, structure, accessibility
  "tests/frontend/tools.test.mts",               // Independent Skill Gap / Roadmap forms, prefills, persistence
  "tests/frontend/polish.test.mts",              // Phase 1 global polish: motion classes, reduced motion, consistency
  "tests/frontend/no-prerequisites.test.mts",    // No tool says another must be completed first (rendered UI + every UI string)
  "tests/frontend/visual.test.mts",              // Phase 1 depth/atmosphere classes, tint contrast, a11y structure
  "tests/frontend/motion.test.mts",              // Phase 1 final motion polish and complete reduced-motion support
  "tests/frontend/cv-analyzer.test.mts",         // CV Analyzer Stage 4: upload rules, redaction, DOCX, request, shared cooldown, rendering
  "tests/frontend/cv-session.test.mts",         // CV Workspace persistence: sessionStorage only, never the file or consent, size guard, Clear CV data
  "tests/frontend/cv-improver.test.mts",         // Stage 5B: CV Improver editing, decisions (blocked never accepted), consent, wording, rendering
  "tests/frontend/cv-pdf.test.mts",              // Stage 5C: CV PDF (approved content only, placeholders block, multi-page layout, daily lock)
  "tests/frontend/interview.test.mts",           // Interview Preparation: requests, persistence, every page state, navigation, no prerequisites
  "tests/frontend/interview-guide.test.mts",     // Interview modes: selection screen, Get Suggestions page states, persistence, requests
];

const env = { ...process.env };
delete env.GEMINI_API_KEY; // suites must never reach the real Gemini API
delete env.GEMINI_MODEL;

let totalPass = 0, totalFail = 0, broken = 0;
for (const suite of SUITES) {
  const args = [tsxCli, suite, ...(fast ? ["--fast"] : [])];
  const t0 = Date.now();
  const run = spawnSync(process.execPath, args, { cwd: repo, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = `${run.stdout ?? ""}${run.stderr ?? ""}`;
  const summary = out.match(/(\d+) passed, (\d+) failed(.*)/g)?.pop();
  const m = summary?.match(/(\d+) passed, (\d+) failed(.*)/);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!m || m[3].includes("ABORTED") || run.status !== 0 && Number(m[2]) === 0) {
    broken++;
    console.log(`✗ ${suite}  did not complete (exit ${run.status})  ${secs}s`);
    console.log(out.split("\n").slice(-25).join("\n"));
    continue;
  }
  const [p, f] = [Number(m[1]), Number(m[2])];
  totalPass += p; totalFail += f;
  console.log(`${f === 0 ? "✓" : "✗"} ${suite}  ${p} passed, ${f} failed  ${secs}s`);
  if (f > 0) for (const line of out.split("\n")) if (line.startsWith("FAIL")) console.log("    " + line);
}

console.log(`\nTOTAL: ${totalPass} passed, ${totalFail} failed${broken ? `, ${broken} suite(s) did not complete` : ""}${fast ? " (fast mode: real-time budget checks skipped)" : ""}`);
process.exit(totalFail || broken ? 1 : 0);
