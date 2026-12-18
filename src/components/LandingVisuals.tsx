import React from "react";
import {
  BarChart3,
  CheckCircle2,
  Compass,
  FileText,
  Flag,
  Map,
  MessagesSquare,
  Sparkles,
  Target,
} from "lucide-react";
import type { ActiveTab } from "../types/career";

// Landing Page artwork: decorative, static illustrations built with HTML, CSS
// and inline SVG (no images, no extra packages). Everything here is hidden from
// screen readers, and every example is illustrative: no user data, no scores.

/** Curved edge between two sections, filled with the next section's top colour. */
export function Wave({ fill, flip = false }: { fill: string; flip?: boolean }) {
  return (
    <svg className={`lp-wave ${flip ? "-scale-x-100" : ""}`} viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path fill={fill} d="M0 46C210 84 430 78 690 46S1190 2 1440 34V80H0Z" />
    </svg>
  );
}

const Line = ({ w, strong = false }: { w: string; strong?: boolean }) => (
  <span className={`lp-line ${strong ? "lp-line-strong" : ""}`} style={{ width: w }} />
);

/** Small interface cards floating beside the headline on wide screens. */
export function HeroFloats() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden xl:block" aria-hidden="true">
      <div data-tool-accent="finder" className="lp-float lp-float-card absolute left-2 top-64 w-56 p-4 text-left">
        <div className="flex items-center gap-3">
          <span className="lp-icon flex h-10 w-10 items-center justify-center rounded-xl"><Compass className="h-5 w-5" /></span>
          <div>
            <p className="text-[11px] font-medium text-ink-muted">Career path</p>
            <p className="font-display text-sm font-bold text-ink">UX Designer</p>
          </div>
        </div>
        <div className="mt-4 space-y-2"><Line w="92%" strong /><Line w="74%" /><Line w="56%" /></div>
      </div>

      <div data-tool-accent="interview" className="lp-float-slow lp-float-card absolute right-2 top-60 w-56 p-4 text-left">
        <div className="flex items-center gap-3">
          <span className="lp-icon flex h-10 w-10 items-center justify-center rounded-xl"><MessagesSquare className="h-5 w-5" /></span>
          <div>
            <p className="text-[11px] font-medium text-ink-muted">Interview practice</p>
            <p className="font-display text-sm font-bold text-ink">Your feedback</p>
          </div>
        </div>
        <ul className="mt-3.5 space-y-2 text-xs font-medium text-ink">
          <li className="flex items-center gap-2"><CheckCircle2 className="lp-accent-text h-4 w-4" /> Clear structure</li>
          <li className="flex items-center gap-2"><Sparkles className="lp-accent-text h-4 w-4" /> Stronger example</li>
        </ul>
      </div>
    </div>
  );
}

/** The AI core above the showcase, with a line of light to each of the five tools. */
export function AiCore() {
  const ends: Array<[number, string]> = [[100, "#9b72cf"], [300, "#7fa6e8"], [500, "#d18fc6"], [700, "#8f8fe0"], [900, "#bd83d3"]];
  return (
    <div className="relative h-6 lg:h-24">
      <svg className="absolute inset-0 hidden h-full w-full lg:block" viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
        {ends.map(([x, color]) => (
          <path key={x} className="lp-beam" stroke={color} d={`M500 8C500 70 ${x} 30 ${x} 100`} />
        ))}
      </svg>
    </div>
  );
}

const SHEET = "lp-sheet p-3 text-left";

function FinderScene() {
  const paths = [
    { title: "Data Analyst", pos: "left-0 top-0 md:top-6", icon: BarChart3 },
    { title: "UX Designer", pos: "right-0 top-3 md:top-16", icon: Compass },
    { title: "Web Developer", pos: "bottom-0 left-1/2 -translate-x-1/2 md:bottom-4", icon: FileText },
  ];
  return (
    <div className="lp-scene-art relative h-56 w-full max-w-[25rem] md:h-96">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 400 384" preserveAspectRatio="xMidYMid meet" focusable="false">
        <circle cx="200" cy="186" r="172" fill="#fff" fillOpacity="0.28" />
        <circle cx="200" cy="186" r="118" fill="#fff" fillOpacity="0.38" stroke="var(--a-mid)" strokeOpacity="0.55" strokeDasharray="3 7" />
        <circle cx="200" cy="186" r="172" fill="none" stroke="var(--a-mid)" strokeOpacity="0.4" strokeDasharray="3 9" />
      </svg>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        <path className="lp-beam" stroke="var(--a-mid)" d="M50 48C40 48 24 40 20 22M50 48C62 48 76 44 82 30M50 48V84" />
      </svg>
      <span className="lp-orb absolute left-1/2 top-[48%] h-14 w-14 -translate-x-1/2 -translate-y-1/2 md:h-20 md:w-20"><Compass className="h-6 w-6 md:h-9 md:w-9" /></span>
      {paths.map(({ title, pos, icon: Icon }) => (
        <div key={title} className={`${SHEET} absolute ${pos} w-32 md:w-40 md:p-4`}>
          <p className="flex items-center gap-2 font-display text-xs font-bold text-ink md:text-sm"><Icon className="lp-accent-text h-4 w-4 shrink-0" />{title}</p>
          <div className="mt-2 space-y-1.5 md:mt-3 md:space-y-2"><Line w="90%" strong /><Line w="60%" /></div>
        </div>
      ))}
    </div>
  );
}

function SkillGapScene() {
  const skills: Array<[string, string, boolean]> = [["SQL", "88%", true], ["Python", "66%", true], ["Statistics", "34%", false], ["Dashboards", "22%", false]];
  return (
    <div className={`lp-scene-art ${SHEET} w-full max-w-[16rem]`}>
      <ul className="space-y-3 p-1">
        {skills.map(([name, width, have]) => (
          <li key={name} className="flex items-center gap-3 text-xs font-semibold text-ink">
            <span className="w-[4.5rem] shrink-0">{name}</span>
            <span className="lp-line flex-1 overflow-hidden"><span className={`lp-line ${have ? "lp-line-strong" : ""}`} style={{ width, ...(have ? {} : { background: "var(--a-mid)" }) }} /></span>
            {have ? <CheckCircle2 className="lp-accent-text h-4 w-4 shrink-0" /> : <Target className="h-4 w-4 shrink-0" style={{ color: "var(--a-mid)" }} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoadmapScene() {
  const stages: Array<[number, number, string]> = [[34, 128, "1"], [112, 74, "2"], [194, 112, "3"], [262, 44, ""]];
  return (
    <svg className="lp-scene-art h-44 w-full max-w-[19rem]" viewBox="0 0 296 176" focusable="false">
      <path d="M34 128C70 128 74 74 112 74S156 112 194 112 224 44 262 44" fill="none" stroke="#fff" strokeWidth="16" strokeLinecap="round" />
      <path d="M34 128C70 128 74 74 112 74S156 112 194 112 224 44 262 44" fill="none" stroke="var(--a-mid)" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />
      {stages.map(([x, y, n], i) => (
        <g key={x}>
          <circle cx={x} cy={y} r="21" fill="#fff" />
          <circle cx={x} cy={y} r="16" fill={i < 2 ? "var(--a-strong)" : "var(--a-tint)"} stroke="var(--a-strong)" strokeWidth="1.5" />
          {n && <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={i < 2 ? "#fff" : "var(--a-strong)"}>{n}</text>}
        </g>
      ))}
      <Flag x={254} y={36} width={16} height={16} style={{ color: "var(--a-strong)" }} />
    </svg>
  );
}

function CvScene() {
  return (
    <div className="lp-scene-art relative h-44 w-full max-w-[17rem]">
      <div className={`${SHEET} absolute left-2 top-1 h-[10.5rem] w-40 -rotate-3`}>
        <div className="flex items-center gap-2">
          <span className="lp-icon flex h-8 w-8 items-center justify-center rounded-full"><FileText className="h-4 w-4" /></span>
          <div className="flex-1 space-y-1.5"><Line w="80%" strong /><Line w="55%" /></div>
        </div>
        <div className="mt-4 space-y-2"><Line w="96%" /><Line w="88%" /><Line w="92%" strong /><Line w="70%" /><Line w="84%" /><Line w="50%" /></div>
      </div>
      <div className={`${SHEET} lp-float absolute bottom-3 right-0 w-40`}>
        <p className="lp-accent-text flex items-center gap-1.5 text-[11px] font-bold"><Sparkles className="h-3.5 w-3.5" /> Suggested rewrite</p>
        <div className="mt-2 space-y-1.5"><Line w="94%" strong /><Line w="72%" strong /></div>
      </div>
    </div>
  );
}

function InterviewScene() {
  return (
    <div className="lp-scene-art w-full max-w-[17rem] space-y-3 text-xs font-semibold">
      <div className={`${SHEET} mr-8 flex items-start gap-2.5 !rounded-bl-sm text-ink`}>
        <span className="lp-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"><Sparkles className="h-3.5 w-3.5" /></span>
        <span className="leading-snug">How would you explain your last project?</span>
      </div>
      <div className="lp-icon ml-12 space-y-2 rounded-2xl !rounded-br-sm p-3.5">
        <span className="block h-1.5 w-[90%] rounded-full bg-white/85" /><span className="block h-1.5 w-[64%] rounded-full bg-white/60" />
      </div>
      <div className="flex gap-2">
        {["Strong", "Developing"].map((r) => <span key={r} className="lp-sheet lp-accent-text !rounded-full px-3 py-1 text-[11px] font-bold">{r}</span>)}
      </div>
    </div>
  );
}

const SCENES: Partial<Record<ActiveTab, () => React.ReactElement>> = {
  finder: FinderScene,
  "skill-gap": SkillGapScene,
  roadmap: RoadmapScene,
  cv: CvScene,
  interview: InterviewScene,
};

/** The illustration at the top of a feature card, showing what that tool gives you. */
export function FeatureScene({ tab, className = "" }: { tab: ActiveTab; className?: string }) {
  const Scene = SCENES[tab];
  return Scene ? <div className={`lp-scene overflow-hidden p-5 ${className}`} aria-hidden="true"><Scene /></div> : null;
}

export const STEP_ICONS = [Compass, BarChart3, Map, FileText, MessagesSquare] as const;
export const TOOL_ACCENTS = ["finder", "skill-gap", "roadmap", "cv", "interview"] as const;
