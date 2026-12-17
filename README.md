# CareerLens AI

**Discover Your Career. Build Your Future.**

CareerLens AI is an AI-powered career guidance web app for students, built from
**five tools that each work on their own**: **Career Finder** recommends career
paths from a student's education, skills, interests and goals; the **Skill Gap
Analyzer** compares the student's skills with any target role; the **Learning
Roadmap** builds a step-by-step plan for any goal; the **CV Workspace** scores
a student's CV, helps them improve its wording honestly, and exports it as a PDF;
and **Interview Preparation** offers two modes: **Test Yourself** generates practice
questions for a role and evaluates all of the student's own answers together in one
interview report, and **Get Suggestions** prepares an interview guide with suggested
answers, pro tips and practical interview tips.
No tool has to be used first. The tools can also share results (see
[Optional connections between tools](#optional-connections-between-tools)).

> [!WARNING]
> **Production is updated only through an explicitly approved merge to `main`.**
> Vercel deploys `main` to Production automatically. Never push or commit
> directly to `main`, never merge without approval, and always test changes on
> a Vercel **Preview** deployment of a feature branch first.

---

## Contents

- [Features](#features)
- [Optional connections between tools](#optional-connections-between-tools)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Gemini model configuration](#gemini-model-configuration)
- [API behaviour](#api-behaviour)
- [Reliability: retries, timeouts and cooldown](#reliability-retries-timeouts-and-cooldown)
- [Session persistence](#session-persistence)
- [CV Workspace](#cv-workspace)
- [Interview Preparation](#interview-preparation)
- [Testing](#testing)
- [Running in production mode locally](#running-in-production-mode-locally)
- [Deployment workflow (Vercel)](#deployment-workflow-vercel)
- [Security and privacy](#security-and-privacy)

---

## Features

| Feature | What it does |
|---|---|
| **Career Finder** | Takes the student's profile and returns **3 tailored career paths** with a match score, explanation, day-to-day work, core skills and growth outlook. Includes a sample profile for quick demos. |
| **Skill Gap Analyzer** | Works on its own: the student enters a **target role**, **current skills**, **experience level** and, optionally, their education/background and a pasted **job description**. Result: readiness score, skills they already have, missing skills (Essential / Important / Helpful), a prioritised learning sequence and **2–3 practice projects** that build the top priorities. With Career Finder results, the student can instead view the analysis for one of their 3 matches (this view has no practice projects, exactly as before). |
| **Learning Roadmap** | Works on its own: the student enters a **goal**, **current level**, optional existing skills, **learning preference**, **weekly time**, **timeline** and optional context. Result: a 4-stage plan with topics, tools, beginner resources, a hands-on project and a milestone per stage. Stages can be ticked off; the plan can be printed. With Career Finder results, the student can instead view the roadmap for one of their matches. |
| **CV Workspace** | One page with two tabs that share a single upload. **Analyze:** overall and category scores, an estimated ATS check, weak descriptions, concrete improvements and an optional job-description match. **Improve:** better wording for descriptions, bullet points and the summary, never adding facts; the student approves every change, can compare before and after, and exports a PDF. See [CV Workspace](#cv-workspace). |
| **Interview Preparation** | Opens on a mode selection screen. **Get Suggestions**: job role, experience level (Beginner, Intermediate or Advanced), question category (Technical, HR, Behavioral or Mixed) and an optional focus area; result: an interview guide with **5–6 questions**, each with a suggested answer, why it works and a pro tip, plus Interview Success Tips (before, during and after the interview, and common mistakes). **Test Yourself** works on its own: the student enters a **job role**, an optional **experience level**, an **interview type** (Technical, HR / Behavioral or Mixed) and an optional focus. Result: **6 role-specific questions**, each with what it assesses and a tip. The student answers any or all of them, then selects **Evaluate My Interview** once: every answer is evaluated together in one interview report with, per answer, overall feedback, a rubric with written ratings, strengths, areas to improve, missing points, communication, suggestions and a stronger sample answer. See [Interview Preparation](#interview-preparation). |

Reliability features built into the app:

- Duplicate clicks reuse a request already in progress (no extra Gemini calls).
- A failed request is never retried automatically by switching tabs; the user retries deliberately.
- A short, global **15-second cooldown** after the AI service reports it is busy (HTTP 503) or over quota (HTTP 429).
- The current assessment and roadmap progress **survive a page refresh** (per browser tab).
- Form inputs enforce the same limits as the server.

The **Dashboard** shows all five tools as cards; none is locked. A card shows a
short status line only when that tool has a real result (for example
"60% ready for UX Designer"). Each tool's own form has a **Clear form and
results** button that removes its details (including a pasted job description)
and its result from the browser tab. **New Assessment** (Career Finder) does not
clear the other tools' own forms.

---

## Optional connections between tools

Every connection only **fills in a form**. The student reviews and edits the
details, and nothing is sent to Gemini until they press the tool's own button.

| From | To | What is filled in |
|---|---|---|
| Career Finder match | Skill Gap Analyzer | Target role = the career; current skills and background from the profile. |
| Career Finder match | Learning Roadmap | Goal = the career; skills from the profile; the background is **added** to the student's own context (never replaces it). |
| Skill gap result (own form or a Career Finder match) | Learning Roadmap | Goal, level and skills already in place; the analysis is attached as context. "Don't use it" detaches it, and typing a different goal detaches it automatically. |

When a form is changed after a result was generated, the result stays visible
but is labelled as the **previous** result for its original details.

---

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, lucide-react icons |
| Backend (production) | Vercel serverless functions in [`api/`](api/) |
| Backend (local) | Express 4 ([`server.ts`](server.ts)) with Vite middleware in development |
| AI | Google Gemini via `@google/genai` (structured JSON output with response schemas) |
| CV files (browser only) | `mammoth` (reads DOCX text in the browser), `jspdf` (builds the CV PDF in the browser, loaded on demand). Both are free, open-source npm packages; no paid service is used. |
| Tooling | `tsx` (runs TypeScript scripts and tests), `tsc` (type check), Bun lockfile (`bun.lock`) |
| CI | GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) |

---

## Architecture

```
Browser (React)                                   Server
──────────────────────────────                    ─────────────────────────────────────────
src/App.tsx                                       api/careers.ts   ┐ Vercel functions
  src/lib/requests.ts  request coordination       api/skill-gap.ts ├ (thin wrappers:
  src/lib/session.ts   sessionStorage persistence api/roadmap.ts   ┘  405 / JSON 400 / call handler)
  src/lib/api.ts       safe fetch (postJSON)      server.ts        ── local Express (same handlers)
  src/lib/tags.ts      tag limits                         │
  src/components/*     Career Finder, Skill Gap,          ▼
                       Learning Roadmap, Sidebar   src/server/handlers.ts  validate → prompt → Gemini → shape check
                                                   src/server/gemini.ts    retries, timeouts, safe errors, logging
            ┌───────────── shared (pure TS) ─────  src/server/prompts.ts   prompt text
            │ src/shared/profile.ts        profile validation + limits     src/server/schemas.ts   Gemini response schemas
            │ src/shared/responseShape.ts  response-shape validators       src/server/validation.ts sanitising AI data sent back
            └──────────── used by both the browser and the server
```

- **One implementation for both backends.** The Vercel functions (`api/*.ts`) and the
  local Express server call the same handlers in `src/server/handlers.ts`.
- **Shared validation.** `src/shared/` contains pure TypeScript with no runtime
  imports. It is used by the server (input validation, rejecting malformed AI output)
  and by the browser (form limits, validating restored session data). Browser code
  never imports from `src/server/`, so server-only code and the Gemini SDK never
  reach the browser bundle.
- **The Gemini API key is only read on the server** (`src/server/gemini.ts`).
- **CV Workspace** follows the same pattern: `api/cv-analyze.ts`, `api/cv-extract.ts` and
  `api/cv-improve.ts` are thin wrappers around `src/server/cv/`; the UI lives in
  `src/features/cv/`; the fact guard (`src/shared/cvFactGuard.ts`) and the CV content
  model (`src/shared/cvDocument.ts`) are pure TypeScript shared by both sides.
- **Interview Preparation** uses the same pattern: `api/interview.ts` is a thin wrapper
  around `src/server/interview/`; input validation and result sanitising live in
  `src/shared/interviewInputs.ts` and `src/shared/interviewResults.ts`.

---

## Local setup

### Prerequisites

- **Node.js 24** (recommended; the CI uses 24). Minimum: **Node 22.18+**, because
  `npm start` and some tests run `server.ts` directly with Node's built-in
  TypeScript support. `@google/genai` requires Node 22+.
- **Bun** (recommended for installing dependencies), because the repository's
  lockfile is `bun.lock`.
- A Google **Gemini API key** (free tier is sufficient) for real AI responses.
  Not needed for the automated tests.

### Install

```bash
git clone https://github.com/jenoorisa-max/CareerLens-AI.git
cd CareerLens-AI
bun install --frozen-lockfile     # installs exactly what bun.lock specifies
```

<details>
<summary>Installing with npm instead</summary>

There is no `package-lock.json`, so npm resolves versions within the ranges in
`package.json` rather than from the lockfile. An existing optional peer dependency
mismatch (`esbuild` vs Vite 8) also requires:

```bash
npm install --legacy-peer-deps
```
</details>

### Configure and run

```bash
cp .env.example .env              # then put your real key in GEMINI_API_KEY
npm run dev                       # http://localhost:3000 (Express + Vite dev server)
```

Other scripts:

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with Vite middleware |
| `npm run lint` | TypeScript type check (`tsc --noEmit`) |
| `npm run build` | Production build of the frontend into `dist/` |
| `npm start` | Local production mode (see [below](#running-in-production-mode-locally)) |
| `npm test` / `npm run test:fast` / `npm run test:browser` | See [Testing](#testing) |

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** (for AI features) | Google Gemini API key. Used only on the server. If missing (or left as the `.env.example` placeholder `MY_GEMINI_API_KEY`), AI requests return a safe "temporarily unavailable" error and nothing is sent to Google. |
| `GEMINI_MODEL` | No | Overrides the Gemini model. Default: `gemini-3.1-flash-lite`. |
| `PORT` | No | Local server port. Default: `3000`. |

- **Locally:** copy [`.env.example`](.env.example) to `.env` (`.env` is git-ignored).
- **On Vercel:** set them in *Project Settings → Environment Variables*, separately for
  **Preview** and **Production**. Using a separate free API key for Preview protects the
  Production quota.

Never commit a real API key.

---

## Gemini model configuration

- Default model: **`gemini-3.1-flash-lite`** (set in `src/server/gemini.ts`; it supports
  structured JSON output and is available on the free tier).
- Override with `GEMINI_MODEL`. Any replacement must support **structured outputs**
  (`responseSchema`), because every feature depends on schema-validated JSON.
- If `GEMINI_MODEL` is set in Vercel, it overrides the default for that environment.
- There is deliberately **no fallback model**; only one model is used.
- Free-tier quotas apply **per Google Cloud project** (check your current limits at
  `https://aistudio.google.com/rate-limit`). Each full student journey uses roughly
  7 requests (1 career search + up to 3 skill gaps + up to 3 roadmaps), more if
  requests are retried. Each run of the independent Skill Gap Analyzer or Learning
  Roadmap form uses **1** request. A full CV Workspace run uses **3** requests (analyze,
  read, improve), up to about 9 if requests are retried. In Interview Preparation,
  a complete interview (Test Yourself) uses **2** requests: 1 to generate the questions and 1 to evaluate
  all answers together (more only if the student edits answers and evaluates again); an
  interview guide (Get Suggestions) uses **1** request.

---

## API behaviour

All endpoints accept and return JSON.

| Endpoint | Method | Body | Success |
|---|---|---|---|
| `/api/careers` | `POST` | Student profile | `200 { "data": { profileSummary, careers[3] } }` |
| `/api/skill-gap` | `POST` | Career Finder: `{ profile, career }` | `200 { "data": SkillGapAnalysis }` |
| `/api/skill-gap` | `POST` | Own form: `{ mode: "direct", details: { targetRole, currentSkills[], experienceLevel, background, jobDescription } }` | `200 { "data": SkillGapAnalysis }` including `suggestedProjects[]` (`{ title, description, skillsPracticed[] }`, at most 4) |
| `/api/roadmap` | `POST` | Career Finder: `{ profile, career, skillGap? }` | `200 { "data": LearningRoadmapData }` |
| `/api/roadmap` | `POST` | Own form: `{ mode: "direct", details: { goal, currentLevel, skills[], learningStyle, weeklyTime, timeline, context }, skillGap? }` | `200 { "data": LearningRoadmapData }` |
| `/api/health` | `GET` | – | `200 { "ok": true }` |
| `/api/cv-analyze` | `POST` | `{ consent, file(s) or DOCX text, jobDescription? }` | `200 { "data": CvAnalysis }` |
| `/api/cv-extract` | `POST` | Same as `/api/cv-analyze` (no job description) | `200 { "data": { document, unverifiedIds, verified, removedContactDetails } }` |
| `/api/cv-improve` | `POST` | `{ consent, document, targetRole?, jobDescription?, hints? }` (text only, no files) | `200 { "data": { items, counts } }` |
| `/api/interview` | `POST` | Questions: `{ mode: "questions", details: { role, experienceLevel?, interviewType, focus? } }` | `200 { "data": InterviewQuestionSet }` (up to 6 questions) |
| `/api/interview` | `POST` | Guide (Get Suggestions): `{ mode: "guide", details: { role, experienceLevel: "Beginner" \| "Intermediate" \| "Advanced", category: "Technical" \| "HR" \| "Behavioral" \| "Mixed", focus? } }` | `200 { "data": { role, overview, questions: [{ id, question, suggestedAnswer, whyItWorks, proTip }], tips: { before[], during[], after[], mistakes[] } } }` (5–6 questions) |
| `/api/interview` | `POST` | Evaluation: `{ mode: "evaluate", details: { role, experienceLevel?, interviewType, items: [{ id, question, category?, answer }] } }` (1–6 answered questions, each answer 20–3,000 characters, 12,000 in total) | `200 { "data": { summary, priorities[], evaluations[] } }`, one evaluation per answered question (`questionId` + AnswerFeedback) |

Errors are always `{ "error": "<safe, user-friendly message>" }`. Raw Gemini, SDK,
network or internal error text is never returned. CV endpoints and the **direct-mode**
skill-gap and roadmap requests add a machine-readable `code` to AI quota errors
(HTTP 429: `rate_limited`, `daily_quota` or `quota_exhausted`), so the UI can say
"come back tomorrow" for a daily limit; Career Finder error bodies are unchanged
(`{ "error" }` only). CV endpoints may also return `consent_required` or `unreadable`
and, for unreadable files, a short `detail`.

Direct-mode limits (checked in the browser and again on the server, with the same
messages, in `src/shared/toolInputs.ts`): target role 150 characters, background 300,
job description 5,000, goal 200, context 2,000, up to 30 skills of 80 characters;
experience level and current level must be one of the listed options. The form
details are sent to Gemini as data, never as instructions. The Career Finder request
bodies above are unchanged; a body without `mode: "direct"` is always treated as one.

| Status | Meaning |
|---|---|
| `400` | Invalid input (e.g. missing name, limits exceeded) or malformed JSON (`"Invalid JSON request body."`) |
| `401` | AI service authentication problem (generic message) |
| `405` | Wrong HTTP method on an API route |
| `404` | Unknown `/api` path (local server) |
| `413` | Request body too large (CV endpoints: above 4.4 MB for uploads, 1 MB for `/api/cv-improve`) |
| `422` | CV unreadable or no CV content found (`/api/cv-analyze`, `/api/cv-extract`) |
| `429` | Gemini rate limit or quota reached (per-minute and daily free-tier limits get different messages) |
| `500` | AI service not configured, or unexpected error |
| `502` | AI output unusable (empty, invalid JSON, wrong shape) or unknown model |
| `503` | AI service busy/overloaded or unreachable |
| `504` | The AI took too long to respond |

**Input limits** (server and form, from `src/shared/profile.ts`): name 100, education
level 100, field of study 150 and career goals 2,000 characters; each skill/interest
80 characters; at most 30 skills and 30 interests.

**AI output is checked before it is returned.** Each response must match the shape the
frontend renders (`src/shared/responseShape.ts`); malformed output is retried once and
otherwise reported as a `502`.

---

## Reliability: retries, timeouts and cooldown

### Server (`src/server/gemini.ts`)

| Setting | Value |
|---|---|
| Maximum attempts per request | **3** |
| Timeout per attempt | **30 s**, reduced to fit the remaining budget |
| Total budget per request (all attempts + delays) | **75 s** (with a 250 ms safety margin, so it is never exceeded) |
| Retried | HTTP 500, 502, 503, 504, network errors, timeouts, empty responses, malformed JSON |
| Never retried | HTTP 400, 401, 403, 404, 429, and prompts blocked by Gemini |
| Delay for overload errors (500/502/503/504) | 2 s + up to 1 s random jitter, then 5 s + up to 2 s |
| Delay for other retryable errors | 0.5 s, then 1 s |
| Invalid response shape | Retried at most once |

Server logs contain one concise line per failed attempt (`[gemini] request failed {...}`)
with the error type, status, attempt, model and up to 300 characters of detail. API keys
are redacted; prompts, profiles and model output are never logged.

The Vercel Function Max Duration must stay **above 75 seconds** (the project uses 300 s).

### Browser (`src/lib/`)

- **Request coordination:** one in-flight request per session, feature and career;
  repeated clicks reuse it. A new assessment never reuses an older session's request,
  and late responses from an older session are ignored.
- **Roadmap context:** a roadmap waits for the same career's skill gap if it is still
  loading, and uses it as context.
- **Opening a tool sends nothing:** opening Skill Gap Analyzer or Learning Roadmap
  (sidebar, mobile menu, Dashboard, Landing Page) or switching its "Start from" view
  never sends an AI request. A saved result is shown; otherwise the tool shows its
  Analyze / Generate button. Requests come only from buttons the user presses.
- **Failures:** choosing another career in a tool never automatically retries a failed
  request; buttons (Re-analyze, Regenerate, Try again) retry deliberately.
- **Cooldown:** after an HTTP **503 or 429**, all AI requests pause for **15 seconds**
  across all features. Buttons show "Try again in Ns". The cooldown survives a refresh.
- **Client timeout:** 95 s, only as a safety net (the server always answers within 75 s).
- Non-JSON error responses (e.g. a platform error page) are turned into friendly messages.

---

## Session persistence

- Stored in **`sessionStorage`** under `careerlens:session:v1`: the profile, career
  results, selected career and tab, skill gaps, roadmaps and ticked roadmap stages.
- **Scope:** per browser tab; cleared when the tab is closed. Not shared between tabs or
  devices, and never sent to a server.
- **No time limit:** saved work stays available for the life of the tab (refreshes,
  switching apps, a locked screen); the browser removes it when the tab is closed.
- **Validation on restore:** a wrong version, an invalid profile or invalid career
  results discard the whole session; individual invalid skill gaps, roadmaps or
  progress entries are dropped.
- **New Assessment** clears the saved session. **Regenerating** a roadmap clears that
  career's ticked stages.
- **Restoring never sends an AI request.** A saved result is shown from storage; a
  match whose result was never generated shows an explicit **Analyze** or **Generate
  Roadmap** button.
- The Career Finder form **before it is searched** (every field, including skill or
  interest text typed but not yet added) is saved as you type under
  `careerlens:finder-draft:v1`, so a refresh, a page switch or a reloaded mobile tab
  keeps it. It is removed after a successful search (unless the form was edited while
  the search ran: those newer edits are kept) and by **New Assessment**, which also
  resets the visible form and moves focus to Full Name.
- If the browser blocks storage (e.g. some private modes), the app works normally without
  persistence.
- The cooldown end time is stored separately under `careerlens:cooldownUntil`.
- The Skill Gap Analyzer's and Learning Roadmap's **own forms and results** are stored
  separately under `careerlens:tools:v1` (same tab scope, no time limit, validated
  on restore), including skill text typed but not yet added (`pendingSkills`).
  **New Assessment does not clear them**; each form's **Clear form and results**
  button removes that tool's details, pasted text, half-typed skill and result from
  storage.
- **CV Workspace** text-based work is kept separately under `careerlens:cv:v1` (same tab
  scope, no time limit, validated on restore); the original file never is. It is never
  part of the Career Finder session. See [CV privacy model](#cv-privacy-model).
- **Interview Preparation** (form, questions, answers and the report) is kept under
  `careerlens:interview:v1` (same tab scope, validated on restore). **Clear all**
  removes it. The open mode and the Get Suggestions form and guide are kept separately
  under `careerlens:interview-guide:v1`; **Clear guide** removes the guide without
  touching the mock interview.

---

## CV Workspace

Sidebar entry **CV Workspace**, with two tabs. Both tabs use the **same uploaded CV**,
so the student uploads once; switching tabs or pages keeps all work, and a refresh or an
interruption restores the text-based work (see [CV privacy model](#cv-privacy-model)).
Its code is downloaded only when the page is first opened (a loading message shows
meanwhile; if the download fails, **Try again** or **Reload page** recovers without
losing saved work).

### Analyze tab (`POST /api/cv-analyze`)

- Upload **one PDF**, **one DOCX** or **up to 5 page images** (PNG/JPEG; reorderable,
  compressed in the browser). Total file size about 3 MB.
- DOCX text is read in the browser; detected email addresses, phone numbers and
  address lines are removed **before sending**, with a preview of what will be sent.
- Optional job description (up to 5,000 characters) for a match section.
- Result: overall and category scores, estimated ATS compatibility, weak descriptions,
  concrete improvements and missing keywords. **Improve this CV's wording** opens the
  Improve tab with the same CV.

### Improve tab (`POST /api/cv-extract`, then `POST /api/cv-improve`)

1. **Read your CV:** the CV is turned into editable sections in its own words. The
   name and contact details are left out (and removed again on the server as a safety
   net). For DOCX files, any item not found word for word in the file is flagged.
2. **Check the content:** the student corrects the content and must confirm they have
   checked it. Optional target role / job description. If the same CV was analysed,
   its weak descriptions and tips can focus the suggestions.
3. **Review each suggestion:** original and suggested wording side by side; for each
   one the student can **accept**, **keep the original**, **edit** or **remove** it
   (no "accept all"). Only descriptions, bullet points and the summary are rewritten;
   titles, organisations, dates, qualifications and skills never are.
   - **Compare before and after:** a read-only, full-document view. "Before" is the
     content the student confirmed in step 2 (with their corrections), **not** the
     raw uploaded file; "After" has their decisions applied.
   - **Copy as text**, or create a **PDF** (below).

### Fact preservation (`src/shared/cvFactGuard.ts`)

- The prompt forbids adding facts or raising the level of responsibility; where a
  number would help, the AI may only insert a placeholder such as `[add number of users]`.
- Every suggestion is then checked by **deterministic rules (no AI)** against its own
  CV entry (the summary against the whole CV). A suggestion is **blocked** if it adds a
  number, date, link or email, a name or organisation, a technology, an achievement
  claim (e.g. "award", "certified") or a stronger responsibility verb than the original
  line (e.g. "assisted" → "led"). Blocked text is never sent to the browser, so it can
  never be accepted.
- The student's own edits are checked with the same rules and **flagged** (not blocked),
  so they can confirm the details are true.
- Limits: the rules use word lists and patterns, so an unusual skill written in lower
  case could pass; content read from a PDF or photo cannot be checked word for word, so
  step 2 asks the student to compare it carefully.

### PDF export (browser only, no AI call)

- Built with `jspdf` in the browser: A4, single column (ATS friendly), selectable text,
  "Page X of Y". Only the student's final, approved content is used; the name and
  contact details are typed locally for the PDF and **never sent to the server**.
- PDF creation is blocked while `[add …]` placeholders or `[… removed]` markers remain.
- **Urdu and other scripts:** the built-in PDF font cannot show Urdu, Arabic, Chinese
  or emoji, so PDF creation is disabled for such content and **Print / Save as PDF** is
  offered instead. The print view sets `dir="auto"` on every block (Urdu lines run right
  to left, English lines left to right), marks Urdu/Arabic text with `lang`, and uses
  fonts already installed on the device (Nastaliq first for Urdu, then Naskh). No font
  files are downloaded.

### CV privacy model

- **Kept in this browser tab only:** "Your CV's text, results and edits are kept in this
  browser tab so a refresh or interruption doesn't lose your work. They are removed when
  you close the tab or use Clear CV data. Your original file is never saved." (shown on
  the CV page and in both consent notices).
  - **Saved** in `sessionStorage` under `careerlens:cv:v1` (never `localStorage`,
    IndexedDB, a database or logs; no time limit): the analysis results, the job
    description, the CV content as read and edited, the target role, the "use my
    analysis" choice, suggestions, accept/reject decisions, suggestion edits still being
    typed, contact details typed for the PDF, the open tab, step and final view, and a
    description of the file (a random id, its kind and its name).
  - **Never saved:** the original file (PDF data, page images, DOCX text), consent
    ticks, the "I've checked this content" tick, loading and error states, PDF
    previews (rebuilt on demand) and the daily-limit lock (memory only).
  - **When it is written:** about 300 ms after a change, and at once when the tab is
    hidden (phone call, app switch, screen lock) or the page is left. Empty work is
    never written, so a fresh tab stays empty.
  - **Restoring never sends a request.** After a refresh the results, content, suggestions,
    decisions and PDF details come back; analyzing or reading the CV again asks for the
    file to be uploaded again, and consent must be given again. Results stay linked to
    the upload they came from through the random upload id.
  - **Clear CV data** (with confirmation) removes only `careerlens:cv:v1` and clears the
    CV page; Career Finder, Skill Gap and Roadmap data are untouched. It is unavailable
    while a CV request (analyze, read or suggest) is running, so a result for the cleared
    CV can never appear for a newly uploaded one.
  - **Size guard:** if the CV work would exceed about 1.5 MB it is not saved (any older
    copy is removed, so a refresh never brings back outdated work) and a notice says it
    won't survive a refresh. The same notice appears if the browser blocks storage.
- **Consent first:** each tab asks for its own consent before anything is sent. The
  notice explains that PDF and photo uploads are sent to Google Gemini **as the original
  file**, including any contact details in it.
- **Contact details:** removed from DOCX text before analysis/reading; never part of the
  improvement request (`/api/cv-improve` receives text content only, no files).
- **Third-party processing:** CV data is processed by Google Gemini (free tier) under
  Google's terms.

### Quota protection

- HTTP 429 is never retried. The server reads which free-tier limit was hit:
  **per-minute** → "please wait a moment" plus the shared 15 s cooldown;
  **daily** → "come back tomorrow", and the Improve tab sends no further AI requests
  until the page is reloaded; **unknown** → a neutral message.
- Duplicate clicks send one request; the cooldown is shared with all other AI features.
- There is no server-side rate limit: keep Vercel **Deployment Protection** on for
  Preview deployments and use a **separate free Gemini key for Preview** so testing does
  not use the Production quota.

---

## Interview Preparation

Sidebar entry **Interview Preparation** (also a Dashboard and Landing Page card). It
works on its own; if Career Finder has results, their titles are offered as optional
one-click role suggestions.

It opens on a **mode selection screen** with two cards: **Test Yourself** (*Start Mock
Interview*) and **Get Suggestions** (*Explore Interview Guide*). Inside a mode, tabs
(arrow keys supported) switch between the two and **All interview modes** returns to
the selection screen. Both modes keep their own progress; switching, going back or
refreshing never sends a request and never clears the other mode.

### Get Suggestions

The student enters a job role (required), an experience level (Beginner, Intermediate
or Advanced), a question category (Technical, HR, Behavioral or Mixed) and an optional
focus area, then selects **Explore Interview Guide** (`mode: "guide"`). **One** Gemini
request returns the whole guide: 5–6 role-specific questions, each with a suggested
answer (beginner-friendly, practical, with `[placeholders]` instead of invented
personal facts), *Why this answer works* and a *Pro tip*, plus **Interview Success
Tips** in four groups: before the interview, during the interview, after the interview
and common mistakes to avoid. The server validates the input, checks the reply's shape
(at least 5 complete questions and every tip group; otherwise retried once), removes
duplicates and trims lengths. Changing the form afterwards marks the guide as made for
the previous details; nothing is regenerated until the button is selected again.

### Test Yourself

1. **Set up:** job role (required), experience level (optional), interview type
   (Technical, HR / Behavioral or Mixed; Mixed by default) and an optional focus
   (for example a pasted job description or topics to practise).
2. **Generate questions** (`POST /api/interview`, `mode: "questions"`): up to 6
   role-specific questions, each labelled Technical or Behavioral, with what the
   interviewer is assessing and a short tip.
3. **Answer** any or all questions (20–3,000 characters each). Typing never sends a
   request; answers are kept in the browser tab. Empty answers are skipped.
4. **Evaluate My Interview** (`mode: "evaluate"`): every answered question is sent in
   **one** request (at most 12,000 characters of answers in total). The interview
   report has a short overall summary, the top things to work on, and for each answer:
   overall feedback, strengths, areas to improve, missing technical or conceptual
   points, communication and clarity, suggestions and a stronger sample answer.
   Unanswered questions are listed as skipped; no feedback is invented for them.

A complete interview therefore uses **two** Gemini requests.

**No arbitrary scores.** Instead of a number, each answer is rated against a fixed,
visible rubric: *Relevance to the question*, *Depth and accuracy*, *Structure and
clarity* and *Examples and evidence*, each rated **Strong**, **Developing** or
**Needs work** with a one-line reason. The sample answer builds on the student's own
answer and uses `[placeholders]` instead of inventing achievements or facts.

Behaviour:

- Opening the page, typing and refreshing never send a request; only **Generate
  questions** and **Evaluate My Interview** do. Duplicate clicks send one request, and
  the answer boxes cannot be edited while an evaluation is running.
- An up-to-date report is never requested again: **Re-evaluate My Interview** becomes
  available only after an answer is edited or added (its feedback is then marked as
  outdated but stays visible), or if the reply left an answer unevaluated.
- If the reply has no usable feedback for an answer, the report says so for that
  answer and keeps the rest. An evaluation missing an answered question is retried
  once on the server; nothing is guessed.
- If the form details change after questions were generated, the questions are marked
  as made for the previous details. Questions are reused until **Generate new
  questions** is selected.
- A failed request keeps the student's details, questions and answers. Errors use the
  same messages and shared 15-second cooldown as the other tools.
- The server validates every request (question ids, answer lengths, total size) and
  re-checks the AI output (question count, categories, one evaluation per answered
  question, rubric criteria and ratings, list lengths); malformed output is retried once
  and otherwise returns a friendly error.

---

## Testing

No test calls the real Gemini API or uses quota; Gemini is always mocked. No extra
packages are needed. Details: [`tests/README.md`](tests/README.md).

| Command | What it runs | Prerequisites |
|---|---|---|
| `npm test` | All automated suites (about 3 minutes, includes real-time 75 s budget checks) | Dependencies installed; ports 3131–3132 free |
| `npm run test:fast` | Same, skipping the real-time timeout/budget checks | Same |
| `npm run test:browser` | Real-browser checks in headless Edge/Chrome (cooldown, session persistence, form limits, all pages, independent Skill Gap and Roadmap tools, CV Analyzer, CV Improver, CV PDF, Interview Preparation) | Edge or Chrome installed (or `BROWSER_PATH` set); ports 3123 and 9333 free |

Also run `npm run lint` and `npm run build` before committing.

**CI:** GitHub Actions runs `npm run lint`, `npm run build` and `npm test` on every push
and pull request, using Node 24 and `bun install --frozen-lockfile`. It needs no secrets.
Browser checks are run locally.

---

## Running in production mode locally

```bash
npm run build      # builds the frontend into dist/
npm start          # node server.ts --production  ->  http://localhost:3000
```

In production mode the Express server serves the built app from `dist/`, falls back to
the app for any non-API path (so refreshing on any page works), and returns JSON 404/405
for unknown or wrong-method `/api` requests. `npm start` does not build automatically.

---

## Deployment workflow (Vercel)

The GitHub repository is connected to Vercel. Vercel builds every push; GitHub Actions
never deploys.

1. **Work on a feature branch** (never on `main`).
2. **Run checks locally:** `npm run lint`, `npm run build`, `npm test`
   (and `npm run test:browser` for UI changes).
3. **Push the branch.** Vercel creates a **Preview** deployment with its own URL
   (Preview URLs require being logged in to Vercel). Make sure `GEMINI_API_KEY` is set
   for the Preview environment.
4. **Test the Preview** with real Gemini: the full flow, a page refresh, mobile layout,
   and the Vercel **Logs** for `[gemini]` lines. Check the security headers in the
   browser's Network tab.
5. **Open a pull request** into `main`; CI must pass.
6. **Merge to `main` only after explicit approval.** This deploys to **Production**.
7. If something goes wrong, use Vercel **Instant Rollback** to restore the previous
   Production deployment.

Recommended (configured in the Vercel dashboard, not in code): one **Firewall
rate-limit rule** for `POST` requests to `/api/`, per IP (for example about 20 requests
per 10 minutes). Start it in **Log** mode, review the traffic, then switch to 429.

---

## Security and privacy

- **API key:** server-only; never sent to the browser, never logged (redacted in logs).
- **No raw errors:** users only ever see fixed, friendly messages.
- **Input validation:** strict limits and type checks on every API request; AI output
  sent back by the browser is sanitised before it is used in a prompt.
- **Security headers** (`vercel.json`): `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` and a
  restrictive `Permissions-Policy`. A Content Security Policy is not configured yet.
- **Abuse and quota protection:** client-side request de-duplication and cooldown; a
  Vercel Firewall rate-limit rule is recommended (see above). There is no user
  authentication yet, so the API is public.
- **Student data:** the app has no database and no accounts. Profile and results are
  kept only in the student's own browser tab (`sessionStorage`) and are sent to Google
  Gemini to generate results. Logs contain no prompts or student details.
- **CV data:** the original file is never stored; text-based CV work is kept only in the
  student's own browser tab (`sessionStorage`) until the tab is closed or **Clear CV
  data** is used, and is never logged; see [CV privacy model](#cv-privacy-model).
- **Third-party processing:** requests are processed by Google Gemini under Google's
  terms. Review Google's data-use terms for the plan in use (free-tier data may be
  handled differently from paid tiers) before using the app with real student data.
- **Never commit secrets** (`.env` is git-ignored).
