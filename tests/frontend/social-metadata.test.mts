// Link previews (LinkedIn, WhatsApp, X) and SEO tags in index.html: they repeat the
// approved homepage headline and description word for word, and the share image is valid.
import { readFileSync } from "node:fs";
const root = new URL("../../", import.meta.url).href.slice(0, -1); // repository root (no trailing slash)
const React = (await import(`${root}/node_modules/react/index.js`)).default;
const { renderToStaticMarkup } = await import(`${root}/node_modules/react-dom/server.node.js`);
const LandingPage = (await import(`${root}/src/components/LandingPage.tsx`)).default;
let pass = 0, fail = 0;
const check = (l: string, ok: boolean, d?: unknown) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${l}${ok ? "" : "  -> " + JSON.stringify(d)}`); };
const plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const page = readFileSync(new URL(`${root}/index.html`), "utf8");
const tags = [...page.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]*)"/g)].map((m) => [m[1], m[2]] as const);
const meta = new Map(tags);
const SITE = "https://careerlens-ai-black.vercel.app/";

const html: string = renderToStaticMarkup(React.createElement(LandingPage, { onGetStarted: () => {}, onOpenFeature: () => {} }));
const hero = html.match(/<h1[\s\S]*?<\/h1>\s*<p[\s\S]*?<\/p>/)?.[0] ?? "";
const headline = plain(hero.match(/<h1[\s\S]*?<\/h1>/)?.[0] ?? "");
const description = plain(hero.match(/<p[\s\S]*<\/p>/)?.[0] ?? "");

console.log("--- wording matches the homepage");
check("homepage headline and description found", headline.startsWith("Don't Just Dream") && description.startsWith("From finding"), { headline, description });
check("page title is the brand and the headline", page.includes(`<title>CareerLens AI — ${headline}</title>`), page.match(/<title>.*<\/title>/)?.[0]);
for (const k of ["og:title", "twitter:title"]) check(`${k} is the headline`, meta.get(k) === headline, meta.get(k));
for (const k of ["description", "og:description", "twitter:description"]) check(`${k} is the homepage description`, meta.get(k) === description, meta.get(k));
check("the old tagline is gone from index.html", !/Discover Your Career/i.test(page), null);
check("no tag appears twice", new Set(tags.map(([k]) => k)).size === tags.length, tags.map(([k]) => k));

console.log("--- links and image");
check("og:url is the Production address, type and site name set", meta.get("og:url") === SITE && meta.get("og:type") === "website" && meta.get("og:site_name") === "CareerLens AI", meta.get("og:url"));
check("og:image and twitter:image are the same absolute https URL", meta.get("og:image") === `${SITE}og-image.png` && meta.get("twitter:image") === meta.get("og:image"), meta.get("og:image"));
check("X uses the large image card", meta.get("twitter:card") === "summary_large_image", meta.get("twitter:card"));
check("both images have alternative text", [meta.get("og:image:alt"), meta.get("twitter:image:alt")].every((a) => a?.includes(headline)), null);
{
  const png = readFileSync(new URL(`${root}/public/og-image.png`));
  const size = [png.readUInt32BE(16), png.readUInt32BE(20)].map(String);
  check("share image is a real PNG with the declared size (1200 x 630)", png.subarray(1, 4).toString() === "PNG" && size[0] === meta.get("og:image:width") && size[1] === meta.get("og:image:height") && size.join() === "1200,630", size);
  check(`share image is small enough for WhatsApp (${Math.round(png.length / 1024)} KB, under 300)`, png.length < 300 * 1024, png.length);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
