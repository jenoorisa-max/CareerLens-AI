import React, { useEffect, useReducer, useRef, useState } from "react";
import { AlertTriangle, Home, X } from "lucide-react";
import SidebarNav from "./components/SidebarNav";
import LandingPage from "./components/LandingPage";
import DashboardOverview from "./components/DashboardOverview";
import CareerFinder from "./components/CareerFinder";
import SkillGapAnalyzer from "./components/SkillGapAnalyzer";
import LearningRoadmap from "./components/LearningRoadmap";
// Downloaded only when the CV page is opened (with a loading and an error state).
import CvWorkspace from "./features/cv/LazyCvWorkspace";
import { cvPageWasOpen } from "./features/cv/cvPage";
import DirectSkillGap from "./components/DirectSkillGap";
import DirectRoadmap from "./components/DirectRoadmap";
import InterviewPrep from "./components/InterviewPrep";
import InterviewModes from "./components/InterviewModes";
import InterviewGuidePage from "./components/InterviewGuide";
import { toolStatuses } from "./lib/dashboard";
import type {
  ActiveTab,
  CareerFinderResponse,
  CareerRecommendation,
  LearningRoadmapData,
  SkillGapAnalysis,
  StudentProfile,
} from "./types/career";
import {
  createRequestCoordinator,
  loadCooldownUntil,
  saveCooldownUntil,
  type RequestCoordinator,
  type RequestOptions,
} from "./lib/requests";
import { clearSession, loadSession, saveSession } from "./lib/session";
import { clearFinderDraft, clearFinderDraftIfSearched } from "./lib/finderDraft";
import { postJSON } from "./lib/api";
import {
  ROADMAP_DIRECT_KEY,
  SKILL_GAP_DIRECT_KEY,
  clearRoadmapTool,
  clearSkillGapTool,
  effectiveMode,
  loadTools,
  roadmapDraftFromCareer,
  roadmapDraftFromSkillGap,
  roadmapRequest,
  saveTools,
  skillGapDraftFromCareer,
  skillGapRequest,
  type DirectSkillGap as DirectSkillGapResult,
  type ToolError,
  type ToolMode,
  type ToolsState,
} from "./lib/tools";
import type { RoadmapInput, SkillGapInput } from "./shared/toolInputs";
import {
  INITIAL_INTERVIEW,
  INTERVIEW_EVALUATE_KEY,
  INTERVIEW_QUESTIONS_KEY,
  draftWithRole,
  evaluationRequest,
  interviewStatus,
  loadInterview,
  newSession,
  questionsRequest,
  saveInterview,
  withAnswer,
  withReport,
  type InterviewState,
} from "./lib/interview";
import type { InterviewSetup } from "./shared/interviewInputs";
import { checkInterviewEvaluationShape, checkInterviewQuestionsShape } from "./shared/interviewResults";
import type { InterviewEvaluation, InterviewQuestionSet } from "./types/interview";
import {
  EMPTY_GUIDE_DRAFT,
  INTERVIEW_GUIDE_KEY,
  guideRequest,
  guideStatus,
  loadGuideState,
  saveGuideState,
  type GuideState,
} from "./lib/interviewGuide";
import { checkInterviewGuideShape, type GuideSetup, type InterviewGuide } from "./shared/interviewGuide";

/** URL hash of the application view; anything else shows the Landing Page. */
const APP_HASH = "#/app";

const DELIBERATE: RequestOptions = { trigger: "deliberate" };
const DELIBERATE_REFRESH: RequestOptions = { trigger: "deliberate", forceRefresh: true };
const NAVIGATION: RequestOptions = { trigger: "navigation" };

/** Progress keys: "<career title>::<stage number>". */
const stageKey = (careerTitle: string, stageNumber: number) =>
  `${careerTitle}::${stageNumber}`;

function withoutCareerProgress(
  progress: Record<string, true>,
  careerTitle: string
): Record<string, true> {
  const prefix = `${careerTitle}::`;
  return Object.fromEntries(
    Object.entries(progress).filter(([key]) => !key.startsWith(prefix))
  ) as Record<string, true>;
}

export default function App() {
  // F5: restore the previous session (validated) once, on first render.
  const [restored] = useState(() => loadSession());

  // Without a Career Finder session, a refresh on the CV page reopens it (its
  // work is kept in this tab: src/features/cv/cvSession.ts).
  const [activeTab, setActiveTab] = useState<ActiveTab>(
    () => restored?.activeTab ?? (cvPageWasOpen() ? "cv" : "finder")
  );
  const [profile, setProfile] = useState<StudentProfile | null>(
    restored?.profile ?? null
  );
  const [careerResults, setCareerResults] =
    useState<CareerFinderResponse | null>(restored?.careerResults ?? null);
  const [selectedCareer, setSelectedCareer] =
    useState<CareerRecommendation | null>(
      restored?.careerResults.careers.find(
        (c) => c.title === restored.selectedCareerTitle
      ) ?? null
    );

  const [skillGapsByCareer, setSkillGapsByCareer] = useState<
    Record<string, SkillGapAnalysis>
  >(restored?.skillGapsByCareer ?? {});
  const [roadmapsByCareer, setRoadmapsByCareer] = useState<
    Record<string, LearningRoadmapData>
  >(restored?.roadmapsByCareer ?? {});
  // Roadmap progress lives here (not in LearningRoadmap) so it survives tab
  // switches and refreshes.
  const [completedStages, setCompletedStages] = useState<Record<string, true>>(
    restored?.completedStages ?? {}
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Skill Gap Analyzer and Learning Roadmap used on their own ("direct" mode):
  // form drafts and results, kept separately from the Career Finder
  // assessment (src/lib/tools.ts). With an assessment, the matches view opens
  // first, exactly as before.
  const [tools, setTools] = useState<ToolsState>(() => loadTools(Boolean(restored)));
  const [toolErrors, setToolErrors] = useState<{ skillGap: ToolError | null; roadmap: ToolError | null }>({ skillGap: null, roadmap: null });
  useEffect(() => saveTools(tools), [tools]);
  // Skill text typed but not yet added as a tag is part of `tools`
  // (tools.pendingSkills), so it is saved and survives a refresh like the
  // rest of each form.
  const setPendingSkill = (tool: "skillGap" | "roadmap", value: string) =>
    setTools((t) => ({ ...t, pendingSkills: { ...t.pendingSkills, [tool]: value } }));

  // Interview Preparation: form, questions, answers and the report, kept in this
  // tab under its own key (src/lib/interview.ts), separate from every other tool.
  const [interview, setInterview] = useState<InterviewState>(loadInterview);
  useEffect(() => saveInterview(interview), [interview]);
  const [interviewErrors, setInterviewErrors] = useState<{ generate: ToolError | null; evaluate: ToolError | null }>({ generate: null, evaluate: null });
  // Interview Preparation mode (selection screen, Test Yourself or Get Suggestions)
  // and the Get Suggestions guide, under their own key (src/lib/interviewGuide.ts).
  const [interviewGuide, setInterviewGuide] = useState<GuideState>(loadGuideState);
  useEffect(() => saveGuideState(interviewGuide), [interviewGuide]);
  const [guideError, setGuideError] = useState<ToolError | null>(null);
  // Element to focus once the page it belongs to has rendered.
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget, activeTab]);

  // CV workspace (Analyze + Improve): mounted on first visit and then kept
  // mounted (hidden on other pages), so an uploaded CV, its results and
  // improvements survive page switches. Its text-based work is kept in this
  // tab under its own key (never in the Career Finder session, never the file).
  const [cvOpened, setCvOpened] = useState(activeTab === "cv");
  useEffect(() => {
    if (activeTab === "cv") setCvOpened(true);
  }, [activeTab]);

  // `profile` + `careerResults` always belong together (the committed
  // assessment). A new search is tracked separately until it succeeds.
  const [draftProfile, setDraftProfile] = useState<StudentProfile | null>(null);
  // Changing this key re-opens the Career Finder form from scratch (New Assessment).
  const [finderFormKey, setFinderFormKey] = useState(0);
  const [searchFailure, setSearchFailure] = useState<{
    profile: StudentProfile;
    message: string;
    retryable: boolean;
  } | null>(null);

  // Latest values for the request coordinator: async request flows read these
  // refs instead of possibly stale render closures.
  const profileRef = useRef<StudentProfile | null>(restored?.profile ?? null);
  const skillGapsRef = useRef<Record<string, SkillGapAnalysis>>(
    restored?.skillGapsByCareer ?? {}
  );
  const roadmapsRef = useRef<Record<string, LearningRoadmapData>>(
    restored?.roadmapsByCareer ?? {}
  );
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const updateProfile = (next: StudentProfile | null) => {
    profileRef.current = next;
    setProfile(next);
  };
  const replaceSkillGaps = (next: Record<string, SkillGapAnalysis>) => {
    skillGapsRef.current = next;
    setSkillGapsByCareer(next);
  };
  const replaceRoadmaps = (next: Record<string, LearningRoadmapData>) => {
    roadmapsRef.current = next;
    setRoadmapsByCareer(next);
  };

  // F1–F3: one coordinator for the whole app (see src/lib/requests.ts).
  const coordinatorRef = useRef<RequestCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = createRequestCoordinator({
      getProfile: () => profileRef.current,
      getSkillGap: (title) => skillGapsRef.current[title],
      getRoadmap: (title) => roadmapsRef.current[title],
      commitAssessment: (newProfile, data) => {
        updateProfile(newProfile);
        setCareerResults(data);
        setSelectedCareer(data.careers[0] ?? null);
        replaceSkillGaps({});
        replaceRoadmaps({});
        setCompletedStages({});
        setDraftProfile(null);
        setSearchFailure(null);
        // The searched profile is now the saved assessment: drop the draft, unless
        // the user edited the form while the search was running (keep those edits).
        clearFinderDraftIfSearched(newProfile);
        // A new assessment opens the tools on its matches, as before.
        setTools((t) => ({ ...t, skillGapMode: "matches", roadmapMode: "matches" }));
      },
      onSearchFailed: (attemptedProfile, message, retryable) =>
        setSearchFailure({ profile: attemptedProfile, message, retryable }),
      setSkillGap: (title, data) =>
        replaceSkillGaps({ ...skillGapsRef.current, [title]: data }),
      setRoadmap: (title, data) => {
        replaceRoadmaps({ ...roadmapsRef.current, [title]: data });
        // A new (e.g. regenerated) roadmap may have different stages.
        setCompletedStages((prev) => withoutCareerProgress(prev, title));
      },
      setError: (message) => setErrorMessage(message),
      onRequestsChanged: () => rerender(),
      onCooldownChanged: (until) => saveCooldownUntil(until),
    }, undefined, { initialCooldownUntil: loadCooldownUntil() });
  }
  const requests = coordinatorRef.current;

  // F4: re-render every 500ms only while a cooldown is active, so the
  // countdown updates; the interval is always cleared.
  const cooldownUntil = requests.cooldownUntil;
  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = setInterval(() => {
      rerender();
      if (Date.now() >= cooldownUntil) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [cooldownUntil]);
  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));

  // F5: save the committed assessment whenever it changes; clear it when there
  // is none (e.g. after "New Assessment").
  useEffect(() => {
    if (!profile || !careerResults || !selectedCareer) {
      clearSession();
      return;
    }
    saveSession({
      profile,
      careerResults,
      selectedCareerTitle: selectedCareer.title,
      activeTab,
      skillGapsByCareer,
      roadmapsByCareer,
      completedStages,
    });
  }, [profile, careerResults, selectedCareer, activeTab, skillGapsByCareer, roadmapsByCareer, completedStages]);

  // Landing Page vs application. The app lives at "#/app" so a refresh keeps
  // the Dashboard open and the browser Back button returns to the Landing Page.
  const [view, setView] = useState<"landing" | "app">(() =>
    window.location.hash === APP_HASH ? "app" : "landing"
  );
  useEffect(() => {
    const onHashChange = () =>
      setView(window.location.hash === APP_HASH ? "app" : "landing");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // F5: restoring a saved page never sends an AI request by itself. Saved
  // results are shown from storage; a result that was never generated (for
  // example, a request interrupted by a refresh) shows an explicit Analyze /
  // Generate Roadmap button instead (onGenerate below).

  // The new profile is NOT committed here: the previous assessment stays intact
  // until the search succeeds, so old results are never shown with a new profile.
  const handleFindCareers = async (newProfile: StudentProfile) => {
    if (requests.isCoolingDown()) return; // button is disabled; guard anyway
    setErrorMessage(null);
    setSearchFailure(null);
    setDraftProfile(newProfile);
    await requests.findCareers(newProfile);
  };

  const handleRetrySearch = () => {
    if (searchFailure) void handleFindCareers(searchFailure.profile);
  };

  const handleAnalyzeSkillGap = (
    career: CareerRecommendation,
    options: RequestOptions
  ) => {
    if (!profileRef.current) return;

    setErrorMessage(null);
    setSelectedCareer(career);
    setTools((t) => ({ ...t, skillGapMode: "matches" }));
    setActiveTab("skill-gap");
    void requests.analyzeSkillGap(career, options);
  };

  const handleGenerateRoadmap = (
    career: CareerRecommendation,
    options: RequestOptions
  ) => {
    if (!profileRef.current) return;

    setErrorMessage(null);
    setSelectedCareer(career);
    setTools((t) => ({ ...t, roadmapMode: "matches" }));
    setActiveTab("roadmap");
    void requests.generateRoadmap(career, options);
  };

  // Opening a tool (sidebar, mobile menu, Dashboard tool cards, Landing Page)
  // only shows it: never an AI request. A saved result is shown as it is;
  // without one the tool shows its Analyze / Generate button. Requests come
  // only from buttons the user presses (and the career buttons in a tool).
  const handleTabChange = (tab: ActiveTab) => {
    setErrorMessage(null);
    setActiveTab(tab);
  };

  // ----- Direct mode (each tool on its own) -----
  const hasAssessment = Boolean(profile && careerResults);
  const skillGapMode = effectiveMode(tools.skillGapMode, hasAssessment);
  const roadmapMode = effectiveMode(tools.roadmapMode, hasAssessment);

  /** The "Start from" switch only changes the view (same rule as opening a tool: no request). */
  const handleSkillGapMode = (mode: ToolMode) => {
    setErrorMessage(null);
    setTools((t) => ({ ...t, skillGapMode: mode }));
  };
  const handleRoadmapMode = (mode: ToolMode) => {
    setErrorMessage(null);
    setTools((t) => ({ ...t, roadmapMode: mode }));
  };

  // Sent through the shared coordinator: global cooldown, one request at a
  // time per tool, and a 429/503 starts the same cooldown as everywhere else.
  const runDirectSkillGap = (input: SkillGapInput) => {
    setErrorMessage(null);
    setToolErrors((e) => ({ ...e, skillGap: null }));
    const pending = requests.runShared<SkillGapAnalysis>(SKILL_GAP_DIRECT_KEY, () =>
      postJSON<SkillGapAnalysis>("/api/skill-gap", skillGapRequest(input), "Failed to analyze your skill gap."));
    if (!pending) return; // cooldown: the button already shows the countdown
    void pending.then((result) => {
      if (result.ok) setTools((t) => ({ ...t, skillGap: { input, result: result.data } }));
      else setToolErrors((e) => ({ ...e, skillGap: { message: result.message, daily: result.code === "daily_quota" } }));
    });
  };

  const runDirectRoadmap = (input: RoadmapInput, skillGap: SkillGapAnalysis | null) => {
    setErrorMessage(null);
    setToolErrors((e) => ({ ...e, roadmap: null }));
    const pending = requests.runShared<LearningRoadmapData>(ROADMAP_DIRECT_KEY, () =>
      postJSON<LearningRoadmapData>("/api/roadmap", roadmapRequest(input, skillGap), "Failed to generate your learning roadmap."));
    if (!pending) return;
    void pending.then((result) => {
      if (result.ok) {
        setTools((t) => ({
          ...t,
          roadmap: { input, result: result.data, basedOnSkillGap: skillGap?.careerTitle || null, completed: {} },
        }));
      } else {
        setToolErrors((e) => ({ ...e, roadmap: { message: result.message, daily: result.code === "daily_quota" } }));
      }
    });
  };

  // ----- Interview Preparation -----
  // A complete interview takes two requests: Generate questions, then Evaluate
  // My Interview (every answer in one request). Both go through the shared
  // coordinator (global cooldown, no duplicates; a 429/503 starts the same
  // cooldown as everywhere else). Nothing is sent by navigation or typing.
  const runInterviewQuestions = (setup: InterviewSetup) => {
    setErrorMessage(null);
    setInterviewErrors({ generate: null, evaluate: null });
    const pending = requests.runShared<InterviewQuestionSet>(INTERVIEW_QUESTIONS_KEY, () =>
      postJSON<InterviewQuestionSet>("/api/interview", questionsRequest(setup), "Failed to generate interview questions."));
    if (!pending) return; // cooldown: the button already shows the countdown
    void pending.then((result) => {
      if (result.ok && checkInterviewQuestionsShape(result.data) === null) {
        setInterview((s) => ({ ...s, session: newSession(setup, result.data) }));
      } else {
        const message = result.ok ? "Unable to generate interview questions. Please try again." : result.message;
        setInterviewErrors((e) => ({ ...e, generate: { message, daily: !result.ok && result.code === "daily_quota" } }));
      }
    });
  };

  // The page checks the answers first (same rules as the server).
  const runInterviewEvaluation = () => {
    const session = interview.session;
    if (!session || requests.isSharedPending(INTERVIEW_EVALUATE_KEY)) return;
    const body = evaluationRequest(session);
    if (body.details.items.length === 0) return;
    // The answers exactly as sent (the answer boxes are locked while evaluating).
    const snapshot = { ...session.answers };
    setErrorMessage(null);
    setInterviewErrors((e) => ({ ...e, evaluate: null }));
    const pending = requests.runShared<InterviewEvaluation>(INTERVIEW_EVALUATE_KEY, () =>
      postJSON<InterviewEvaluation>("/api/interview", body, "Failed to evaluate your interview."));
    if (!pending) return;
    void pending.then((result) => {
      if (result.ok && checkInterviewEvaluationShape(result.data) === null) {
        // Only for the same question set (it may have been cleared meanwhile).
        setInterview((s) => s.session && s.session.result === session.result
          ? { ...s, session: withReport(s.session, snapshot, result.data) }
          : s);
        setFocusTarget("iv-report-title"); // keyboard and screen reader users land on the new report
      } else {
        const message = result.ok ? "Unable to evaluate your interview right now. Please try again." : result.message;
        setInterviewErrors((e) => ({ ...e, evaluate: { message, daily: !result.ok && result.code === "daily_quota" } }));
      }
    });
  };

  const clearInterview = () => {
    setInterviewErrors({ generate: null, evaluate: null });
    setInterview(INITIAL_INTERVIEW);
  };

  // Get Suggestions: the whole guide (questions, suggested answers, why they
  // work, pro tips, interview tips) is ONE request, sent only by Explore
  // Interview Guide, through the same coordinator (cooldown, no duplicates).
  const runInterviewGuide = (setup: GuideSetup) => {
    if (requests.isSharedPending(INTERVIEW_GUIDE_KEY)) return;
    setErrorMessage(null);
    setGuideError(null);
    const pending = requests.runShared<InterviewGuide>(INTERVIEW_GUIDE_KEY, () =>
      postJSON<InterviewGuide>("/api/interview", guideRequest(setup), "Failed to prepare your interview guide."));
    if (!pending) return; // cooldown: the button already shows the countdown
    void pending.then((result) => {
      if (result.ok && checkInterviewGuideShape(result.data) === null) {
        setInterviewGuide((s) => ({ ...s, result: { setup, guide: result.data } }));
        setFocusTarget("ig-result-title"); // keyboard and screen reader users land on the new guide
      } else {
        const message = result.ok ? "Unable to prepare your interview guide. Please try again." : result.message;
        setGuideError({ message, daily: !result.ok && result.code === "daily_quota" });
      }
    });
  };

  const clearInterviewGuide = () => {
    setGuideError(null);
    setInterviewGuide((s) => ({ ...s, draft: EMPTY_GUIDE_DRAFT, result: null }));
  };

  // Skill gap analyses the roadmap form can reuse: the direct one, and those
  // already made for the Career Finder matches.
  const reusableSkillGaps: Array<{ key: string; label: string; gap: SkillGapAnalysis; input: SkillGapInput | null }> = [
    ...(tools.skillGap
      ? [{ key: "direct", label: tools.skillGap.input.targetRole, gap: tools.skillGap.result, input: tools.skillGap.input }]
      : []),
    ...(careerResults?.careers ?? [])
      .filter((c) => skillGapsByCareer[c.title])
      .map((c) => ({ key: `match:${c.title}`, label: c.title, gap: skillGapsByCareer[c.title], input: null })),
  ];

  const planRoadmapFromSkillGap = (saved: DirectSkillGapResult) => {
    setErrorMessage(null);
    setToolErrors((e) => ({ ...e, roadmap: null }));
    setTools((t) => ({ ...t, roadmapMode: "direct", roadmapDraft: roadmapDraftFromSkillGap(saved.result, saved.input, t.roadmapDraft) }));
    setActiveTab("roadmap");
    window.scrollTo({ top: 0 });
    // The button that was clicked is gone: move focus to the form it opened.
    setFocusTarget("rm-form-title");
  };

  // Clearing one tool removes its form, result and pasted text; saveTools then
  // rewrites the session entry without them. Career Finder data is untouched.
  const clearDirectSkillGap = () => {
    setToolErrors((e) => ({ ...e, skillGap: null }));
    setTools(clearSkillGapTool);
  };
  const clearDirectRoadmap = () => {
    setToolErrors((e) => ({ ...e, roadmap: null }));
    setTools(clearRoadmapTool);
  };

  const toggleDirectStage = (stageNumber: number) =>
    setTools((t) => {
      if (!t.roadmap) return t;
      const completed = { ...t.roadmap.completed };
      if (completed[stageNumber]) delete completed[stageNumber];
      else completed[stageNumber] = true;
      return { ...t, roadmap: { ...t.roadmap, completed } };
    });

  // Opens the application from the Landing Page, through the existing tab
  // navigation (which shows the tool and never sends an AI request).
  const openApp = (tab: ActiveTab = activeTab) => {
    if (window.location.hash !== APP_HASH) window.location.hash = APP_HASH;
    setView("app");
    handleTabChange(tab);
    window.scrollTo({ top: 0 });
  };

  const goHome = () => {
    window.history.pushState(null, "", window.location.pathname + window.location.search);
    setView("landing");
    window.scrollTo({ top: 0 });
  };

  const handleReset = () => {
    requests.reset();
    clearSession();
    clearFinderDraft();
    updateProfile(null);
    setDraftProfile(null);
    setSearchFailure(null);
    setCompletedStages({});
    setCareerResults(null);
    setSelectedCareer(null);
    replaceSkillGaps({});
    replaceRoadmaps({});
    setErrorMessage(null);
    setActiveTab("finder");
    // Reset the visible form too (it may already be open): a fresh, empty form,
    // with keyboard focus on its first field (the New Assessment button is gone).
    setFinderFormKey((k) => k + 1);
    setFocusTarget("student-name");
  };

  const currentSkillGap = selectedCareer
    ? skillGapsByCareer[selectedCareer.title] ?? null
    : null;
  const currentRoadmap = selectedCareer
    ? roadmapsByCareer[selectedCareer.title] ?? null
    : null;

  // Loading/failed state is per career, so one career finishing cannot hide
  // another career's spinner.
  const loadingCareers = requests.isPending("careers");
  const loadingSkillGap = selectedCareer
    ? requests.isPending("skill-gap", selectedCareer.title)
    : false;
  const loadingRoadmap = selectedCareer
    ? requests.isPending("roadmap", selectedCareer.title)
    : false;
  const skillGapFailed = selectedCareer
    ? requests.hasFailed("skill-gap", selectedCareer.title)
    : false;
  const roadmapFailed = selectedCareer
    ? requests.hasFailed("roadmap", selectedCareer.title)
    : false;

  // Completed stage numbers for the selected career's roadmap.
  const currentProgress: Record<number, boolean> = {};
  if (selectedCareer) {
    const prefix = `${selectedCareer.title}::`;
    for (const key of Object.keys(completedStages)) {
      if (key.startsWith(prefix)) currentProgress[Number(key.slice(prefix.length))] = true;
    }
  }
  const handleToggleStage = (stageNumber: number) => {
    if (!selectedCareer) return;
    const key = stageKey(selectedCareer.title, stageNumber);
    setCompletedStages((prev) => {
      if (prev[key]) {
        const { [key]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [key]: true };
    });
  };

  const sectionLabel =
    activeTab === "dashboard"
      ? "Dashboard"
      : activeTab === "finder"
      ? "Career Finder"
      : activeTab === "skill-gap"
      ? "Skill Gap Analyzer"
      : activeTab === "cv"
      ? "CV Workspace"
      : activeTab === "interview"
      ? "Interview Preparation"
      : "Learning Roadmap";

  // Under the page title: what the open tool is about.
  const pageSubtitle =
    activeTab === "skill-gap"
      ? skillGapMode === "matches" ? selectedCareer?.title : tools.skillGap?.input.targetRole
      : activeTab === "roadmap"
      ? roadmapMode === "matches" ? selectedCareer?.title : tools.roadmap?.input.goal
      : activeTab === "interview"
      ? interviewGuide.view === "guide" ? interviewGuide.result?.guide.role : interviewGuide.view === "test" ? interview.session?.result.role : undefined
      : undefined;

  if (view === "landing") {
    // Get Started: start at Career Finder, or continue where the user left off
    // if an assessment already exists.
    return (
      <LandingPage
        onGetStarted={() => openApp(careerResults ? activeTab : "finder")}
        onOpenFeature={openApp}
      />
    );
  }

  return (
    <div className="min-h-screen cl-app-bg" data-tool-accent={activeTab}>
      <button
        type="button"
        className="cl-skip-link"
        onClick={() => document.getElementById("main-content")?.focus()}
      >
        Skip to main content
      </button>
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        onGoHome={goHome}
        pageTitle={sectionLabel}
        profile={profile}
        hasCareers={Boolean(careerResults)}
        selectedCareer={selectedCareer}
        hasSkillGap={Boolean(currentSkillGap || tools.skillGap)}
        hasRoadmap={Boolean(currentRoadmap || tools.roadmap)}
        hasInterview={Boolean(interview.session || interviewGuide.result)}
        onReset={handleReset}
      />

      <div className="lg:pl-[272px]">
        {/* Desktop topbar: page title, selected career, Home control, real profile */}
        <div className="sticky top-0 z-10 hidden h-16 items-center justify-between gap-6 border-b border-line bg-surface/90 px-10 backdrop-blur no-print lg:flex">
          <div className="min-w-0">
            <p id="app-page-title" className="font-display text-lg font-bold text-ink">
              {sectionLabel}
            </p>
            {pageSubtitle && <p className="truncate text-xs text-ink-muted">{pageSubtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={goHome}
              className="cl-btn cl-btn-ghost px-3 py-2"
              aria-label="Back to the CareerLens AI home page"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Home
            </button>
            {profile && (
              <div className="flex items-center gap-2.5 border-l border-line pl-4">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-pill bg-lavender-soft font-display text-sm font-bold text-primary-strong"
                  aria-hidden="true"
                >
                  {profile.name.trim().charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[12rem] truncate text-sm font-semibold text-ink">{profile.name}</span>
              </div>
            )}
          </div>
        </div>

        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10 py-6 sm:py-8 focus:outline-none">
          {/* Global Error Alert */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 flex items-start justify-between gap-3 rounded-card border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Unable to complete request: </span>
                  <span>{errorMessage}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-red-600 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeTab === "dashboard" && (
            <DashboardOverview
              profile={profile}
              careerResults={careerResults}
              selectedCareer={selectedCareer}
              skillGapsByCareer={skillGapsByCareer}
              roadmapsByCareer={roadmapsByCareer}
              completedStages={completedStages}
              pending={{
                careers: loadingCareers,
                skillGap: loadingSkillGap,
                roadmap: loadingRoadmap,
              }}
              cooldownSeconds={cooldownSeconds}
              onOpenFeature={handleTabChange}
              onSkillGap={(career) => handleAnalyzeSkillGap(career, DELIBERATE)}
              onRoadmap={(career) => handleGenerateRoadmap(career, DELIBERATE)}
              toolStatus={{
                ...toolStatuses(
                  { careerResults, selectedCareer, skillGapsByCareer, roadmapsByCareer, completedStages },
                  { skillGap: tools.skillGap?.result ?? null, roadmap: tools.roadmap },
                  { skillGap: skillGapMode, roadmap: roadmapMode },
                ),
                interview: interviewStatus(interview) ?? guideStatus(interviewGuide),
              }}
            />
          )}

          {activeTab === "finder" && (
            <CareerFinder
              key={finderFormKey}
              initialProfile={draftProfile ?? profile}
              careerResults={careerResults}
              resultsProfile={profile}
              isLoading={loadingCareers}
              cooldownSeconds={cooldownSeconds}
              searchFailure={
                searchFailure
                  ? { message: searchFailure.message, retryable: searchFailure.retryable }
                  : null
              }
              onRetrySearch={handleRetrySearch}
              onSubmitProfile={handleFindCareers}
              onSelectForSkillGap={(career) =>
                handleAnalyzeSkillGap(career, DELIBERATE)
              }
              onSelectForRoadmap={(career) =>
                handleGenerateRoadmap(career, DELIBERATE)
              }
            />
          )}

          {activeTab === "skill-gap" && (
            <SkillGapAnalyzer
              profile={profile}
              careers={careerResults?.careers ?? []}
              selectedCareer={selectedCareer}
              analysis={currentSkillGap}
              isLoading={loadingSkillGap}
              hasFailed={skillGapFailed}
              cooldownSeconds={cooldownSeconds}
              onSelectCareer={(career, refresh) =>
                handleAnalyzeSkillGap(
                  career,
                  refresh ? DELIBERATE_REFRESH : NAVIGATION
                )
              }
              onGoToRoadmap={() => {
                if (selectedCareer) {
                  handleGenerateRoadmap(selectedCareer, DELIBERATE);
                }
              }}
              onGoToFinder={() => setActiveTab("finder")}
              onGenerate={() => {
                if (selectedCareer) handleAnalyzeSkillGap(selectedCareer, DELIBERATE);
              }}
              mode={skillGapMode}
              onModeChange={handleSkillGapMode}
              directPanel={
                <DirectSkillGap
                  draft={tools.skillGapDraft}
                  onDraftChange={(skillGapDraft) => setTools((t) => ({ ...t, skillGapDraft }))}
                  saved={tools.skillGap}
                  isLoading={requests.isSharedPending(SKILL_GAP_DIRECT_KEY)}
                  error={toolErrors.skillGap}
                  cooldownSeconds={cooldownSeconds}
                  onSubmit={runDirectSkillGap}
                  pendingSkill={tools.pendingSkills.skillGap}
                  onPendingSkillChange={(value) => setPendingSkill("skillGap", value)}
                  onClear={clearDirectSkillGap}
                  careers={careerResults?.careers ?? []}
                  onUseCareer={(career) =>
                    setTools((t) => ({ ...t, skillGapDraft: skillGapDraftFromCareer(career, profile, t.skillGapDraft) }))
                  }
                  onPlanRoadmap={planRoadmapFromSkillGap}
                />
              }
            />
          )}

          {activeTab === "roadmap" && (
            <LearningRoadmap
              profile={profile}
              careers={careerResults?.careers ?? []}
              selectedCareer={selectedCareer}
              roadmap={currentRoadmap}
              isLoading={loadingRoadmap}
              hasFailed={roadmapFailed}
              cooldownSeconds={cooldownSeconds}
              completedStages={currentProgress}
              onToggleStage={handleToggleStage}
              onSelectCareerForRoadmap={(career, refresh) =>
                handleGenerateRoadmap(
                  career,
                  refresh ? DELIBERATE_REFRESH : NAVIGATION
                )
              }
              onGenerate={() => {
                if (selectedCareer) handleGenerateRoadmap(selectedCareer, DELIBERATE);
              }}
              mode={roadmapMode}
              onModeChange={handleRoadmapMode}
              directPanel={
                <DirectRoadmap
                  draft={tools.roadmapDraft}
                  onDraftChange={(roadmapDraft) => setTools((t) => ({ ...t, roadmapDraft }))}
                  saved={tools.roadmap}
                  isLoading={requests.isSharedPending(ROADMAP_DIRECT_KEY)}
                  error={toolErrors.roadmap}
                  cooldownSeconds={cooldownSeconds}
                  onSubmit={runDirectRoadmap}
                  pendingSkill={tools.pendingSkills.roadmap}
                  onPendingSkillChange={(value) => setPendingSkill("roadmap", value)}
                  onClear={clearDirectRoadmap}
                  onToggleStage={toggleDirectStage}
                  careers={careerResults?.careers ?? []}
                  onUseCareer={(career) =>
                    setTools((t) => ({ ...t, roadmapDraft: roadmapDraftFromCareer(career, profile, t.roadmapDraft) }))
                  }
                  skillGaps={reusableSkillGaps.map(({ key, label }) => ({ key, label }))}
                  onUseSkillGap={(key) => {
                    const found = reusableSkillGaps.find((g) => g.key === key);
                    if (found) setTools((t) => ({ ...t, roadmapDraft: roadmapDraftFromSkillGap(found.gap, found.input, t.roadmapDraft) }));
                  }}
                />
              }
            />
          )}
          {activeTab === "interview" && (
            <InterviewModes
              view={interviewGuide.view}
              onViewChange={(view) => setInterviewGuide((s) => ({ ...s, view }))}
              status={{ test: interviewStatus(interview), guide: guideStatus(interviewGuide) }}
              test={
                <InterviewPrep
                  state={interview}
                  onDraftChange={(draft) => setInterview((s) => ({ ...s, draft }))}
                  isGenerating={requests.isSharedPending(INTERVIEW_QUESTIONS_KEY)}
                  generateError={interviewErrors.generate}
                  cooldownSeconds={cooldownSeconds}
                  onGenerate={runInterviewQuestions}
                  onClear={clearInterview}
                  careers={careerResults?.careers ?? []}
                  onUseCareer={(career) =>
                    setInterview((s) => ({ ...s, draft: draftWithRole(s.draft, career.title, `Career Finder match "${career.title}"`) }))
                  }
                  onAnswerChange={(id, text) =>
                    setInterview((s) => (s.session ? { ...s, session: withAnswer(s.session, id, text) } : s))
                  }
                  isEvaluating={requests.isSharedPending(INTERVIEW_EVALUATE_KEY)}
                  evaluateError={interviewErrors.evaluate}
                  onEvaluate={runInterviewEvaluation}
                />
              }
              guide={
                <InterviewGuidePage
                  state={interviewGuide}
                  onDraftChange={(draft) => setInterviewGuide((s) => ({ ...s, draft }))}
                  isLoading={requests.isSharedPending(INTERVIEW_GUIDE_KEY)}
                  error={guideError}
                  cooldownSeconds={cooldownSeconds}
                  onGenerate={runInterviewGuide}
                  onClear={clearInterviewGuide}
                  careers={careerResults?.careers ?? []}
                />
              }
            />
          )}

          {(cvOpened || activeTab === "cv") && (
            <div hidden={activeTab !== "cv"}>
              <CvWorkspace runShared={requests.runShared} cooldownSeconds={cooldownSeconds} pageOpen={activeTab === "cv"} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
