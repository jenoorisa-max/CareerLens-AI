// Premium Lavender homepage theme: it stays inside the Landing Page, its colours
// are readable, every tool has its own accent, and decoration stays decorative.
import { readdirSync, readFileSync } from "node:fs";
const root = new URL("../../", import.meta.url).href.slice(0, -1); // repository root (no trailing slash)
const read = (p: string) => readFileSync(new URL(`${root}/${p}`), "utf8").replace(/\r\n/g, "\n");
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const LandingPage = (await import(`${root}/src/components/LandingPage.tsx`)).default;
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };

const css = read("src/landing.css").replace(/\/\*[\s\S]*?\*\//g, "");
const html: string = renderToStaticMarkup(React.createElement(LandingPage, { onGetStarted: () => {}, onOpenFeature: () => {} }));

console.log("--- scope");
check("src/index.css imports the theme", /@import "\.\/landing\.css";/.test(read("src/index.css")), null);
{
  const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim())
    .filter((s) => s && !s.startsWith("@") && !/^(from|to|[\d%, ]+)$/.test(s))
    .flatMap((s) => s.split(",").map((x) => x.trim()));
  const loose = selectors.filter((s) => !/^\.lp(?![\w])|^\.lp-/.test(s));
  check(`every one of the ${selectors.length} selectors is limited to the homepage (.lp or .lp-*)`, selectors.length > 40 && loose.length === 0, loose);
}
check("the homepage root carries the theme class", /^<div class="lp /.test(html), html.slice(0, 80));
{
  const others = readdirSync(new URL(`${root}/src/components`)).filter((n) => n.endsWith(".tsx") && !n.startsWith("Landing"))
    .map((n) => `src/components/${n}`).concat("src/App.tsx");
  const using = others.filter((p) => /["'` ]lp(-[a-z-]+)?["'` ]/.test(read(p)));
  check(`none of the ${others.length} app files uses a homepage theme class`, others.length > 10 && using.length === 0, using);
}

console.log("--- contrast (WCAG AA: 4.5 for text)");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (a: number[], b: number[], share: number) => a.map((v, i) => v * share + b[i] * (1 - share));
const WHITE = [255, 255, 255];
const token = (name: string) => { const m = css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`)); if (!m) throw new Error(`token ${name} missing`); return rgb(m[1]); };
for (const text of ["--color-ink", "--color-ink-muted", "--color-primary", "--color-primary-strong"]) {
  for (const [bg, value] of [["white", WHITE], ["canvas", token("--color-canvas")], ["light violet", token("--lp-violet")], ["soft pink", token("--lp-pink")], ["subtle blue", token("--lp-blue")]] as const) {
    const r = ratio(token(text), value as number[]);
    check(`${text} on ${bg}: ${r.toFixed(2)}`, r >= 4.5, r);
  }
}
for (const tool of ["finder", "skill-gap", "roadmap", "cv", "interview"]) {
  const block = css.match(new RegExp(`\\[data-tool-accent${tool === "finder" ? "" : `="${tool}"`}\\] \\{([^}]*)\\}`))?.[1] ?? "";
  const [strong, mid, tint] = ["strong", "mid", "tint"].map((k) => rgb(block.match(new RegExp(`--a-${k}:\\s*(#[0-9a-f]{6})`))?.[1] ?? "#ffffff"));
  const onTint = ratio(strong, tint), onStrong = ratio(WHITE, strong), onIcon = ratio(WHITE, mix(strong, mid, 0.72));
  check(`${tool} accent: text on its tint ${onTint.toFixed(2)}, white on it ${onStrong.toFixed(2)}, white on its icon tile ${onIcon.toFixed(2)}`, onTint >= 4.5 && onStrong >= 4.5 && onIcon >= 4.5, block);
}
{
  const stops = css.match(/\.lp \.cl-btn-primary \{[\s\S]*?linear-gradient\(([^;]*)\);/)?.[1].match(/#[0-9a-f]{6}/g) ?? [];
  const worst = Math.min(...stops.map((c) => ratio(WHITE, rgb(c))));
  check(`white text on every stop of the primary button: worst ${worst.toFixed(2)}`, stops.length === 3 && worst >= 4.5, stops);
}

console.log("--- one identity per tool");
{
  const accents = new Set([...css.matchAll(/--a-strong:\s*(#[0-9a-f]{6})/g)].map((m) => m[1]));
  check("five different accent colours", accents.size === 5, [...accents]);
  const cards = [...html.matchAll(/<li data-tool-accent="([^"]+)" class="[^"]*lp-feature/g)].map((m) => m[1]);
  check("each feature card uses its own accent", cards.join() === "finder,skill-gap,roadmap,cv,interview", cards);
  const hero = html.match(/<section id="home"[\s\S]*?<div class="cl-enter-late/)?.[0] ?? "";
  check("nothing floats beside the headline: the hero text area holds only the approved content", hero.length > 0 && !/Career path<|Interview practice|lp-float/.test(hero), null);
  check("each feature card has its own artwork", (html.match(/lp-scene /g) ?? []).length === 5, (html.match(/lp-scene /g) ?? []).length);
}

console.log("--- footer tools and decoration");
{
  const nav = html.match(/<nav aria-label="Footer tools">([\s\S]*?)<\/nav>/)?.[1] ?? "";
  const names = [...nav.matchAll(/<\/svg>([^<]+)<\/button>/g)].map((m) => m[1]);
  check("footer lists the five tools as buttons", names.join("|") === "AI Career Finder|Skill Gap Analyzer|Personalized Learning Roadmap|CV Workspace|Interview Preparation", names);
}
{
  const orbs = html.match(/<[a-z]+ class="[^"]*lp-wave[^"]*"[^>]*>/g) ?? [];
  check("section waves are hidden from screen readers", orbs.length >= 4 && orbs.every((t) => t.includes('aria-hidden="true"')), orbs);
  const scenes = html.match(/<div[^>]*lp-scene [^>]*>/g) ?? [];
  check("feature artwork is hidden from screen readers", scenes.length === 5 && scenes.every((t) => t.includes('aria-hidden="true"')), scenes);
}

console.log("--- reduced motion");
{
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  const looping = [...css.slice(0, css.indexOf("@media (prefers-reduced-motion")).matchAll(/(\.lp-[a-z-]+)(?:::after)? \{[^}]*animation:/g)].map((m) => m[1]);
  check(`every looping decoration stops (${looping.join(", ")})`, looping.length === 3 && looping.every((c) => new RegExp(`\\${c}(::after)?[,\\s]`).test(reduced)) && /animation: none/.test(reduced), looping);
  check("hover lifts stop too", /\.lp-feature:hover[\s\S]*transform: none/.test(reduced), null);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
