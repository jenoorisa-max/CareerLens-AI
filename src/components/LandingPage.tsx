import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  ListChecks,
  Map,
  Menu,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type { ActiveTab } from "../types/career";
import { AiCore, FeatureScene, HeroFloats, STEP_ICONS, TOOL_ACCENTS, Wave } from "./LandingVisuals";

interface LandingPageProps {
  /** Opens the existing application (Dashboard). */
  onGetStarted: () => void;
  /** Opens the existing application on a specific feature. */
  onOpenFeature: (tab: ActiveTab) => void;
}

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "About", href: "#about" },
] as const;

const FEATURES: Array<{
  tab: ActiveTab;
  icon: typeof Compass;
  title: string;
  description: string;
  points: string[];
  cta: string;
}> = [
  {
    tab: "finder",
    icon: Compass,
    title: "AI Career Finder",
    description:
      "Share your education, skills, interests and goals. CareerLens AI recommends three career paths that fit your profile and explains why each one suits you.",
    points: ["Three tailored career matches", "Day-to-day work and core skills", "Growth outlook for each path"],
    cta: "Find my career paths",
  },
  {
    tab: "skill-gap",
    icon: BarChart3,
    title: "Skill Gap Analyzer",
    description:
      "Enter any target role and your current skills, or use a Career Finder match, to see which skills transfer, which are missing, and what to learn first.",
    points: ["Readiness overview for the role", "Missing skills ranked by importance", "Practice projects to build them"],
    cta: "Analyze my skills",
  },
  {
    tab: "roadmap",
    icon: Map,
    title: "Personalized Learning Roadmap",
    description:
      "Set any learning goal, your level and how you like to learn, and get a four-stage plan with topics, tools, beginner-friendly resources and a hands-on project in every stage.",
    points: ["Four progressive learning stages", "A hands-on project in every stage", "Track your progress stage by stage"],
    cta: "Build my roadmap",
  },
  {
    tab: "cv",
    icon: FileText,
    title: "CV Workspace",
    description:
      "Upload or paste your CV to get honest, structured feedback, then improve its wording line by line and export a clean PDF.",
    points: ["Clear feedback on each section", "Suggested rewrites you approve", "Your CV is never stored"],
    cta: "Open CV Workspace",
  },
  {
    tab: "interview",
    icon: MessagesSquare,
    title: "Interview Preparation",
    description:
      "Choose a job role and interview type to practice realistic questions. Write your own answers and get constructive feedback, with a stronger sample answer to learn from.",
    points: ["Technical, behavioral or mixed questions", "Feedback on strengths and missing points", "An improved sample answer"],
    cta: "Practice interviews",
  },
];

const STEPS = [
  {
    title: "Discover career opportunities",
    text: "Not sure which direction fits? Complete a short profile about your studies, skills, interests and goals, and receive three career paths matched to your background.",
  },
  {
    title: "Identify your skill gaps",
    text: "Compare your current skills with what any target role needs, and see clearly what to prioritise next. Start here if you already know your goal.",
  },
  {
    title: "Follow your learning roadmap",
    text: "Work through a staged plan with resources and projects, and mark each stage complete as you progress.",
  },
  {
    title: "Build and improve your CV",
    text: "Create a professional CV, analyze its strengths and weaknesses, and improve it for your target career using the CV Workspace.",
  },
  {
    title: "Practice for your interviews",
    text: "Answer realistic, role-specific interview questions, then get one clear report with feedback and a stronger sample answer for each.",
  },
];

const VALUES = [
  {
    icon: Target,
    title: "Built around you",
    text: "Recommendations are generated from your own education, skills, interests and goals rather than a generic list of jobs.",
  },
  {
    icon: ListChecks,
    title: "Clear next steps",
    text: "Every analysis ends in concrete actions: priorities to focus on, learning stages to follow and projects to build.",
  },
  {
    icon: GraduationCap,
    title: "Beginner-friendly",
    text: "Roadmaps start from your current level and point to widely known learning platforms and practical projects.",
  },
  {
    icon: ShieldCheck,
    title: "No sign-up required",
    text: "Start straight away. Your assessment is kept in your current browser tab and is not saved to an account or database.",
  },
];

function Brand({ onClick }: { onClick?: () => void }) {
  const content = (
    <>
      <span className="cl-icon-tile-solid flex h-9 w-9 shrink-0 items-center justify-center rounded-control">
        <Compass className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight text-ink whitespace-nowrap">
        CareerLens <span className="text-primary">AI</span>
      </span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="flex min-h-11 items-center gap-2.5 rounded-control" aria-label="CareerLens AI home">
      {content}
    </button>
  ) : (
    <span className="flex items-center gap-2.5">{content}</span>
  );
}

/** Illustrative preview built from the app's real UI patterns (no real user data). */
function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-6xl" aria-hidden="true">
      <span className="lp-orb absolute left-1/2 top-0 z-10 h-14 w-14 -translate-x-1/2 -translate-y-1/2 sm:h-[4.5rem] sm:w-[4.5rem] sm:-translate-y-1/3">
        <Sparkles className="h-8 w-8" />
      </span>
      <div className="lp-frame">
        <div className="lp-window overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-line bg-canvas/70 px-5 pb-3 pt-10 sm:pt-3">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--lp-dot-pink)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-lavender" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--lp-dot-blue)]" />
            </div>
            <span className="text-[11px] font-medium text-ink-muted">Example preview · Computer Science student</span>
          </div>

          <AiCore />
          <div className="grid gap-4 p-4 pt-0 text-left sm:grid-cols-2 sm:p-6 sm:pt-0 lg:grid-cols-5">
            {/* Career Finder */}
            <div data-tool-accent="finder" className="lp-tile rounded-control p-4">
              <span className="cl-badge">
                <Compass className="h-3 w-3" /> Career Finder
              </span>
              <p className="mt-3 font-display text-base font-bold text-ink">Data Analyst</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">Turn data into decisions for real-world problems.</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["SQL", "Python", "Statistics"].map((skill) => (
                  <span key={skill} className="rounded-pill border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-ink">
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* Skill Gap Analyzer */}
            <div data-tool-accent="skill-gap" className="lp-tile rounded-control p-4">
              <span className="cl-badge">
                <BarChart3 className="h-3 w-3" /> Skill Gap
              </span>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li className="flex items-center gap-2 text-ink">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> SQL foundations
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> Python basics
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <Target className="h-4 w-4 shrink-0 text-primary" /> Statistics
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <Target className="h-4 w-4 shrink-0 text-primary" /> Data visualization
                </li>
              </ul>
            </div>

            {/* Learning Roadmap */}
            <div data-tool-accent="roadmap" className="lp-tile rounded-control p-4">
              <span className="cl-badge">
                <Map className="h-3 w-3" /> Roadmap
              </span>
              <ol className="mt-3 space-y-2">
                {["Foundations", "Core skills", "Portfolio projects", "Job readiness"].map((stage, i) => (
                  <li key={stage} className="flex items-center gap-2.5 text-sm text-ink">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill font-mono text-[11px] font-semibold ${
                        i === 0 ? "bg-primary text-white" : "bg-lavender-soft text-primary-strong"
                      }`}
                    >
                      {i + 1}
                    </span>
                    {stage}
                  </li>
                ))}
              </ol>
            </div>

            {/* CV Workspace */}
            <div data-tool-accent="cv" className="lp-tile rounded-control p-4">
              <span className="cl-badge">
                <FileText className="h-3 w-3" /> CV Workspace
              </span>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li className="flex items-center gap-2 text-ink">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> Clear structure
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <Sparkles className="h-4 w-4 shrink-0 text-primary" /> Stronger project wording
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <Target className="h-4 w-4 shrink-0 text-primary" /> Add measurable results
                </li>
              </ul>
            </div>

            {/* Interview Preparation (spans both columns when it would sit alone in a row) */}
            <div data-tool-accent="interview" className="lp-tile rounded-control p-4 sm:col-span-2 lg:col-span-1">
              <span className="cl-badge">
                <MessagesSquare className="h-3 w-3" /> Interview
              </span>
              <p className="mt-3 text-sm font-semibold leading-snug text-ink">Tell me about a dashboard you built.</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li className="flex items-center gap-2 text-ink">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> Clear structure
                </li>
                <li className="flex items-center gap-2 text-ink">
                  <Target className="h-4 w-4 shrink-0 text-primary" /> Show the impact
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage({ onGetStarted, onOpenFeature }: LandingPageProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);

  // Scroll reveal for sections below the hero (progressive enhancement): only
  // armed when IntersectionObserver exists and the user allows motion; each
  // element is revealed once. Without it, everything is simply visible.
  useEffect(() => {
    const root = pageRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const targets = root.querySelectorAll(".cl-reveal, .cl-reveal-group");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 }
    );
    root.classList.add("cl-reveal-on");
    targets.forEach((target) => observer.observe(target));
    return () => {
      observer.disconnect();
      root.classList.remove("cl-reveal-on");
    };
  }, []);

  // Close the mobile menu with Escape and return focus to the menu button.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const scrollToTop = () => window.scrollTo({ top: 0 });

  return (
    <div ref={pageRef} className="lp min-h-screen bg-canvas text-ink">
      <button
        type="button"
        className="cl-skip-link"
        onClick={() => document.getElementById("main-content")?.focus()}
      >
        Skip to main content
      </button>
      {/* Navigation */}
      <header className="lp-header sticky top-0 z-40 backdrop-blur-md">
        <nav className="cl-container flex h-16 items-center justify-between gap-4" aria-label="Main navigation">
          <Brand onClick={scrollToTop} />

          <ul className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-lavender-soft hover:text-ink"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onGetStarted} className="cl-btn cl-btn-primary hidden sm:inline-flex">
              Get Started
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              ref={menuButtonRef}
              type="button"
              className="cl-btn cl-btn-ghost -mr-1.5 h-11 w-11 p-0 md:hidden"
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>

        {menuOpen && (
          <div id="landing-mobile-menu" className="border-t border-line bg-surface md:hidden">
            <ul className="cl-container flex flex-col gap-1 py-3">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className="block rounded-control px-3 py-3 text-sm font-medium text-ink hover:bg-lavender-soft"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onGetStarted();
                  }}
                  className="cl-btn cl-btn-primary w-full"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Hero */}
        <section id="home" className="cl-hero-bg scroll-mt-20 overflow-hidden">
          <div className="cl-container relative pb-28 pt-12 sm:pb-36 sm:pt-16">
            <HeroFloats />
            <div className="cl-stagger mx-auto max-w-3xl text-center">
              <p className="cl-badge">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                AI career guidance for students
              </p>
              {/* Each sentence of the tagline on its own line (sm and up). */}
              <h1 className="mt-6 text-display font-extrabold text-ink xl:-mx-36">
                Don't Just Dream About Your Future.{" "}
                <span className="cl-text-gradient block">Build It.</span>
              </h1>
              <p className="mx-auto mt-5 max-w-reading text-lg leading-relaxed text-ink-muted sm:text-xl sm:leading-relaxed">
                From finding your career path to strengthening your skills, CV, and interview confidence — take your
                next step with CareerLens AI.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <button type="button" onClick={onGetStarted} className="cl-btn cl-btn-primary px-6 py-3 text-base">
                  Start Your Career Journey
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <a href="#features" className="cl-btn cl-btn-secondary px-6 py-3 text-base">
                  Explore Features
                </a>
              </div>
              <p className="mt-4 text-sm text-ink-muted">Free to use. No account needed.</p>
            </div>
            <div className="cl-enter-late mt-14 sm:mt-16">
              <ProductPreview />
            </div>
          </div>
          <Wave fill="#ffffff" />
        </section>

        {/* Features */}
        <section id="features" className="cl-section-tint relative scroll-mt-12 overflow-hidden pb-32 pt-[var(--space-section)] sm:pb-44">
          <div className="cl-container">
            <div className="cl-reveal mx-auto max-w-reading text-center">
              <p className="cl-eyebrow">Features</p>
              <h2 className="mt-4 text-heading font-bold text-ink">Everything you need to plan your next step</h2>
              <p className="mt-3 text-ink-muted">
                Five tools for exploring careers, closing skill gaps, planning your learning, strengthening your CV and practicing for interviews. Each one works on its own, and they share results when you use them together.
              </p>
            </div>

            <ul className="cl-reveal-group mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {FEATURES.map(({ tab, icon: Icon, title, description, points, cta }, i) => (
                // The first card is wide, so the five cards fill complete rows at every width.
                <li
                  key={tab}
                  data-tool-accent={tab}
                  className={`cl-card cl-card-interactive cl-accent-top lp-feature flex flex-col overflow-hidden ${i === 0 ? "md:col-span-2 md:flex-row-reverse" : ""}`}
                >
                  <FeatureScene tab={tab} className={i === 0 ? "md:w-1/2" : ""} />
                  <div className="flex flex-1 flex-col p-6 sm:p-7">
                    <span className="lp-icon flex h-12 w-12 items-center justify-center rounded-2xl">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h3 className="mt-5 text-xl font-bold tracking-tight text-ink">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>
                    <ul className="mb-6 mt-4 space-y-2">
                      {points.map((point) => (
                        <li key={point} className="flex items-start gap-2 text-sm text-ink">
                          <CheckCircle2 className="lp-accent-text mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          {point}
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => onOpenFeature(tab)}
                      className="cl-btn cl-btn-secondary mt-auto w-full"
                      aria-label={`Open ${title}`}
                    >
                      {cta}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <Wave fill="#e9ddfb" flip />
        </section>

        {/* How it works */}
        <section id="how-it-works" className="lp-steps-bg relative scroll-mt-12 overflow-hidden pb-32 pt-[var(--space-section)] sm:pb-44">
          <div className="cl-container">
            <div className="cl-reveal mx-auto max-w-reading text-center">
              <p className="cl-eyebrow">How it works</p>
              <h2 className="mt-4 text-heading font-bold text-ink">From curiosity to a plan</h2>
              <p className="mt-3 text-ink-muted">A suggested path. Every tool also works on its own, so start wherever you are.</p>
            </div>
            <div className="relative mt-14">
              {/* Connector between the five steps (decorative, shown only when they sit in one row). */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[10%] top-11 hidden border-t-2 border-dashed border-lavender/70 xl:block"
              />
              <ol className="cl-reveal-group relative grid gap-6 md:grid-cols-2 xl:grid-cols-5">
                {STEPS.map((step, i) => {
                  const StepIcon = STEP_ICONS[i];
                  return (
                    <li key={step.title} data-tool-accent={TOOL_ACCENTS[i]} className="cl-card lp-step relative p-6 md:last:col-span-2 xl:last:col-span-1">
                      <StepIcon className="lp-ghost absolute right-5 top-6 h-9 w-9" strokeWidth={1.5} aria-hidden="true" />
                      <span className="cl-icon-tile-solid flex h-10 w-10 items-center justify-center rounded-pill font-mono text-sm font-semibold">
                        {i + 1}
                      </span>
                      <h3 className="mt-6 text-subheading font-bold text-ink">{step.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{step.text}</p>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
          <Wave fill="#ffffff" />
        </section>

        {/* Why CareerLens AI */}
        <section id="about" className="lp-about-bg relative scroll-mt-12 overflow-hidden py-[var(--space-section)]">
          <div className="cl-container grid items-center gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
            <div className="cl-reveal">
              <p className="cl-eyebrow">Why CareerLens AI</p>
              <h2 className="mt-4 text-heading font-bold text-ink [text-wrap:wrap]">Career guidance designed for students</h2>
              <p className="mt-4 leading-relaxed text-ink-muted">
                Choosing a career path can feel overwhelming. CareerLens AI turns what you already know about
                yourself into clear options and a practical plan, so you can focus on learning the right things.
              </p>
              <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                Guidance is generated by Google Gemini. Use it alongside advice from teachers, mentors and career
                counsellors.
              </p>
            </div>
            <ul className="cl-reveal-group grid gap-5 sm:grid-cols-2">
              {VALUES.map(({ icon: Icon, title, text }, i) => (
                <li key={title} data-tool-accent={TOOL_ACCENTS[i]} className="cl-card lp-value p-6">
                  <span className="cl-icon-tile flex h-10 w-10 items-center justify-center rounded-control">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 font-display text-lg font-bold text-ink">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-cta-bg relative overflow-hidden pb-32 pt-12 sm:pb-40">
          <div className="cl-container">
            <div className="cl-reveal cl-cta-panel px-6 py-14 text-center sm:px-12 sm:py-20">
              <span className="lp-ring -left-24 -top-24 h-72 w-72" aria-hidden="true" />
              <span className="lp-ring -left-10 -top-10 h-44 w-44" aria-hidden="true" />
              <span className="lp-ring -bottom-40 -right-40 h-72 w-72 lg:-bottom-28 lg:-right-20 lg:h-80 lg:w-80" aria-hidden="true" />
              <span className="lp-orb lp-float mx-auto mb-8 h-16 w-16" aria-hidden="true">
                <Sparkles className="h-7 w-7" />
              </span>
              <h2 className="mx-auto max-w-reading text-heading font-bold text-white">
                Start your career discovery journey
              </h2>
              <p className="mx-auto mt-3 max-w-reading text-lg text-white/95">
                Tell CareerLens AI about yourself and get personalized career paths, a skill gap analysis and a
                learning roadmap.
              </p>
              <button type="button" onClick={onGetStarted} className="cl-btn cl-btn-primary mt-8 px-6 py-3 text-base">
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <Wave fill="#e9ddfb" flip />
        </section>
      </main>

      {/* Footer */}
      <footer className="lp-footer">
        <div className="cl-container grid gap-10 pb-12 pt-10 md:grid-cols-[1.2fr_0.8fr_1fr] lg:grid-cols-[1.2fr_0.9fr_1.6fr]">
          <div>
            <Brand />
            <p className="mt-3 text-sm text-ink-muted">Discover Your Career. Build Your Future.</p>
          </div>
          <nav aria-label="Footer navigation">
            <p className="font-display text-sm font-bold text-ink">Explore</p>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 text-sm md:grid-cols-1 lg:grid-cols-2">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="inline-flex min-h-11 items-center text-ink-muted transition-colors hover:text-ink">
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <button type="button" onClick={onGetStarted} className="inline-flex min-h-11 items-center font-semibold text-primary hover:text-primary-strong">
                  Get Started
                </button>
              </li>
            </ul>
          </nav>
          <nav aria-label="Footer tools">
            <p className="font-display text-sm font-bold text-ink">Tools</p>
            <ul className="mt-2 grid gap-x-6 text-sm sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              {FEATURES.map(({ tab, icon: Icon, title }) => (
                <li key={tab} data-tool-accent={tab}>
                  <button
                    type="button"
                    onClick={() => onOpenFeature(tab)}
                    className="inline-flex min-h-11 items-center gap-2 text-left text-ink-muted transition-colors hover:text-ink"
                  >
                    <Icon className="lp-accent-text h-4 w-4 shrink-0" aria-hidden="true" />
                    {title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="border-t border-lavender/30">
          <p className="cl-container py-5 text-xs text-ink-muted">
            CareerLens AI · Career guidance powered by Google Gemini.
          </p>
        </div>
      </footer>
    </div>
  );
}
