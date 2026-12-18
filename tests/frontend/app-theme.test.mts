// Premium Lavender theme of the Dashboard and the five tools (src/app-theme.css):
// it cannot reach the homepage, its text is readable, and each tool keeps the
// accent it has on the homepage. Real-pixel contrast: a11y-responsive.browser.mts.
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const css = read("src/app-theme.css").replace(/\/\*[\s\S]*?\*\//g, "");
const landing = read("src/landing.css").replace(/\/\*[\s\S]*?\*\//g, "");

console.log("--- scope");
{
  const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((s) => !s.startsWith("@"))
    .flatMap((s) => s.split(/,\s*\n/).map((x) => x.trim()));
  const loose = selectors.filter((s) => !s.startsWith(".cl-app-bg"));
  check(`all ${selectors.length} selectors are inside the app root (.cl-app-bg)`, selectors.length > 30 && loose.length === 0, loose);
  check("the homepage does not use the app root class", !read("src/components/LandingPage.tsx").includes("cl-app-bg") && !read("src/components/LandingVisuals.tsx").includes("cl-app-bg"), null);
  check("src/index.css imports the theme; the app root names the open tool",
    read("src/index.css").includes('@import "./app-theme.css";') && read("src/App.tsx").includes('className="min-h-screen cl-app-bg" data-tool-accent={activeTab}'), null);
  check("static decoration only: no animations added", !/animation|@keyframes/.test(css), null);
}

console.log("--- same accents as the homepage");
const accent = (src: string, tool: string) => src.match(new RegExp(`\\[data-tool-accent="${tool}"\\][^{]*\\{([^}]*)\\}`))?.[1].replace(/\s+/g, " ").trim() ?? "";
for (const t of ["skill-gap", "roadmap", "cv", "interview"]) check(`${t}: ${accent(css, t)}`, accent(css, t) !== "" && accent(css, t) === accent(landing, t), accent(landing, t));
{
  const nav = [...read("src/components/SidebarNav.tsx").matchAll(/\bid: "([a-z-]+)", ?label|\bid: "([a-z-]+)",\n\s+label/g)].map((m) => m[1] ?? m[2]);
  check("sidebar order still matches the positions the theme colours", nav.join() === "dashboard,finder,skill-gap,roadmap,cv,interview", nav);
}

console.log("--- contrast (WCAG AA: 4.5 for text)");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v * k + b[i] * (1 - k));
const token = (n: string) => rgb(css.match(new RegExp(`--color-${n}:\\s*(#[0-9a-f]{6})`))![1]);
const WHITE = [255, 255, 255];
for (const t of ["ink", "ink-muted", "primary", "primary-strong", "primary-deep"]) {
  const worst = Math.min(...[WHITE, token("canvas"), token("lavender-soft"), rgb("#fdfbff")].map((bg) => ratio(token(t), bg)));
  check(`${t} on white, canvas, lavender-soft and field backgrounds: worst ${worst.toFixed(2)}`, worst >= 4.5, worst);
}
for (const block of new Set([...css.matchAll(/--a-strong: #[0-9a-f]{6}; --a-mid: #[0-9a-f]{6}; --a-tint: #[0-9a-f]{6};/g)].map((m) => m[0]))) {
  const [strong, mid, tint] = block.match(/#[0-9a-f]{6}/g)!.map(rgb);
  const corner = mix(mid, mix(tint, WHITE, 0.8), 0.27); // strongest point of a page header's glow
  const r = [ratio(strong, tint), ratio(token("ink-muted"), corner), ratio(WHITE, mix(strong, mid, 0.72))];
  check(`accent ${block.slice(12, 19)}: on its tint ${r[0].toFixed(2)}, secondary text on the header glow ${r[1].toFixed(2)}, white on icon tiles ${r[2].toFixed(2)}`, Math.min(...r) >= 4.5, r);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
