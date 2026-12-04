// Deterministic fact guard for the CV Improver. A rewrite may only rephrase:
// it must not add numbers, dates, links, names, technologies, achievement
// claims, or a higher level of responsibility than the original line states.
// Pure functions (no AI, no I/O), shared by the server and later the browser.
import type { FactViolation } from "../types/cvDocument";

/**
 * A placeholder asks the student for a detail instead of inventing it, e.g.
 * "[add number of users]". Only "[add …]" / "[insert …]" without digits count,
 * so a placeholder can never be used to slip in a number or fact.
 */
const PLACEHOLDER = /\[(?:add|insert)\s[^\[\]\d\n]{2,80}\]/gi;

export function findPlaceholders(text: string): string[] {
  return [...new Set(text.match(PLACEHOLDER) ?? [])];
}

const NUMBER_WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "fifteen", "twenty", "thirty",
  "forty", "fifty", "hundred", "hundreds", "thousand", "thousands", "million", "millions", "dozen", "dozens", "double", "doubled", "tripled", "half"];
// "May" is left out on purpose (it is also an ordinary word).
const MONTHS = /\b(january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/gi;
const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[a-z0-9-]+\.(?:com|org|net|io|dev|app|edu|gov|co|me|ai|pk|uk|in)(?:\/[^\s,;)]*)?/gi;

/** Common technologies written in lower case, so capitalisation cannot hide them. */
const TECHNOLOGIES = ["python", "java", "javascript", "typescript", "react", "angular", "vue", "node", "nodejs", "express", "django", "flask",
  "spring", "kotlin", "swift", "flutter", "dart", "firebase", "android", "ios", "html", "css", "sass", "tailwind", "bootstrap", "jquery",
  "php", "laravel", "ruby", "rails", "golang", "rust", "scala", "matlab", "r", "sql", "mysql", "postgresql", "postgres", "mongodb", "redis",
  "oracle", "sqlite", "excel", "tableau", "powerbi", "power bi", "looker", "figma", "photoshop", "illustrator", "canva", "git", "github",
  "gitlab", "docker", "kubernetes", "jenkins", "terraform", "linux", "aws", "azure", "gcp", "tensorflow", "pytorch", "keras", "pandas",
  "numpy", "scikit-learn", "sklearn", "opencv", "spark", "hadoop", "kafka", "graphql", "rest", "api", "apis", "jira", "trello", "salesforce",
  "sap", "wordpress", "shopify", "unity", "unreal", "c", "c++", "c#", ".net", "autocad", "solidworks", "spss", "stata", "sas", "seo",
  "google analytics", "hubspot", "mailchimp", "notion", "slack", "selenium", "cypress", "jest", "postman", "nlp", "llm", "chatgpt", "openai"];

/** Achievement and status claims that must already be in the CV. */
const CLAIMS = ["award", "awards", "awarded", "award-winning", "winner", "won", "champion", "ranked", "top-ranked", "first place", "second place",
  "certified", "certification", "published", "publication", "patent", "patented", "scholarship", "honours", "honors", "distinction", "expert",
  "senior", "promoted", "promotion", "record-breaking", "acclaimed", "recognised", "recognized", "featured", "keynote"];

/**
 * Leadership verbs by family. A rewrite may use one only if the ORIGINAL LINE
 * already uses the same family ("assisted with" must never become "led").
 */
const LEADERSHIP: Record<string, RegExp> = {
  lead: /\b(lead|leads|led|leading|leader|leadership)\b/i,
  manage: /\b(manag(e|es|ed|ing|er|ement))\b/i,
  head: /\b(head|heads|headed|heading)\b/i,
  direct: /\b(direct(ed|s|ing|or)?)\b/i,
  supervise: /\b(supervis(e|es|ed|ing|or|ion))\b/i,
  oversee: /\b(oversee|oversees|oversaw|overseen|overseeing)\b/i,
  spearhead: /\b(spearhead(s|ed|ing)?)\b/i,
  own: /\b(own(s|ed|ing)?|ownership)\b/i,
  orchestrate: /\b(orchestrat(e|es|ed|ing))\b/i,
  chair: /\b(chair(s|ed|ing|person)?)\b/i,
  coordinate: /\b(coordinat(e|es|ed|ing|or))\b/i,
  mentor: /\b(mentor(s|ed|ing)?)\b/i,
  found: /\b(founded|co-founded|founder|cofounder|co-founder)\b/i,
  architect: /\b(architected)\b/i,
};

/** Capitalised words that are ordinary at the start of a sentence or bullet. */
const COMMON_STARTERS = new Set(("a an the this these that my our in on at for with by to from as and or but also while during through " +
  "achieved acted adapted addressed analysed analyzed applied arranged assembled assessed assisted attended automated built calculated " +
  "collaborated collected communicated compiled completed composed conducted contributed created debugged defined delivered demonstrated " +
  "deployed described designed developed documented drafted edited enabled engaged enhanced ensured established evaluated examined executed " +
  "explored facilitated formatted gathered generated guided helped identified illustrated implemented improved increased informed " +
  "integrated interpreted interviewed investigated joined learned learnt maintained mapped measured modelled modeled monitored " +
  "operated optimised optimized organised organized participated performed planned prepared presented processed produced programmed " +
  "promoted proposed prototyped provided published raised recorded reduced refactored refined reported represented researched resolved " +
  "reviewed revised scheduled served shadowed simplified solved streamlined strengthened studied submitted summarised summarized " +
  "supported surveyed taught tested trained translated troubleshot tutored updated upgraded used utilised utilized validated visualised " +
  "visualized volunteered wrote worked gained practised practiced handled answered greeted assisting supporting helping working " +
  "currently previously responsible experience experienced skilled strong proficient familiar motivated passionate dedicated detail " +
  "student graduate aspiring seeking eager hardworking enthusiastic final undergraduate bachelor bachelors master masters").split(/\s+/));

const squash = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const wordsOf = (s: string) => new Set(squash(s).match(/[a-z0-9][a-z0-9+#.&'-]*/g)?.map((w) => w.replace(/[.'-]+$/, "")) ?? []);
const numbersOf = (s: string) => new Set((s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "")));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasPhrase = (text: string, phrase: string) => new RegExp(`(^|[^a-z0-9+#])${escapeRe(phrase)}($|[^a-z0-9+#])`, "i").test(text);

/**
 * Returns what the rewrite adds that is not supported by the original line or
 * its `context`. An empty list means the rewrite only rephrases.
 * `context` is what the rewrite may draw on besides the original line: the
 * line's own CV entry for bullets/descriptions (so facts are never moved
 * between jobs or projects), or the whole CV for the summary.
 * The responsibility check always compares with the original line only.
 */
export function checkRewrite(original: string, improved: string, context: string): FactViolation[] {
  const text = improved.replace(PLACEHOLDER, " ");
  const source = `${original}\n${context}`;
  const sourceSquashed = squash(source);
  const sourceWords = wordsOf(source);
  const sourceNumbers = numbersOf(source);
  const found = new Map<string, FactViolation>();
  const add = (type: FactViolation["type"], token: string) => {
    const key = `${type}:${token.toLowerCase()}`;
    if (!found.has(key)) found.set(key, { type, token });
  };

  // Numbers (including years) and number words.
  for (const n of text.match(/\d+(?:[.,]\d+)*/g) ?? []) {
    if (!sourceNumbers.has(n.replace(/,/g, ""))) add(/^(19|20)\d{2}$/.test(n) ? "date" : "number", n);
  }
  for (const w of NUMBER_WORDS) if (hasPhrase(text, w) && !hasPhrase(source, w)) add("number", w);

  // Months.
  for (const m of text.match(MONTHS) ?? []) if (!hasPhrase(source, m)) add("date", m);

  // Links and email addresses.
  for (const l of text.match(LINK) ?? []) if (!sourceSquashed.includes(squash(l))) add("link", l);

  // Capitalised words: names of organisations, people, products, technologies.
  const sentences = text.split(/(?<=[.!?;:])\s+|\n/);
  for (const sentence of sentences) {
    const tokens = sentence.match(/[A-Za-z][A-Za-z0-9+#.&'-]*/g) ?? [];
    tokens.forEach((raw, i) => {
      const token = raw.replace(/'s$/i, "").replace(/[.'-]+$/, "");
      if (!/[A-Z]/.test(token)) return;
      const lower = token.toLowerCase();
      if (sourceWords.has(lower) || hasPhrase(source, lower)) return;
      const techLike = /[a-z][A-Z]|[0-9+#.]|^[A-Z]{2,}$/.test(token);
      // First word of a sentence/bullet: ordinary words and verb forms ("Engineered", "Leading") are not names.
      if (i === 0 && !techLike && (COMMON_STARTERS.has(lower) || /(ed|ing)$/.test(lower))) return;
      if (token === "I") return;
      // Reported by the dedicated month and responsibility checks below.
      if (new RegExp(MONTHS.source, "i").test(token) || Object.values(LEADERSHIP).some((re) => re.test(token))) return;
      add(techLike ? "technology" : "name", token);
    });
  }

  // Lower-case technologies.
  for (const t of TECHNOLOGIES) if (hasPhrase(text, t) && !hasPhrase(source, t)) add("technology", t);

  // Achievement / status claims.
  for (const c of CLAIMS) if (hasPhrase(text, c) && !hasPhrase(source, c)) add("claim", c);

  // Responsibility level: compared with the ORIGINAL LINE only.
  for (const re of Object.values(LEADERSHIP)) {
    const m = text.match(re);
    if (m && !re.test(original)) add("responsibility", m[0]);
  }
  return [...found.values()];
}

export const VIOLATION_LABELS: Record<FactViolation["type"], string> = {
  number: "a number that isn't in your CV",
  date: "a date that isn't in your CV",
  link: "a link or email that isn't in your CV",
  name: "a name or organisation that isn't in your CV",
  technology: "a skill or technology that isn't in your CV",
  claim: "an achievement claim that isn't in your CV",
  responsibility: "a higher level of responsibility than your original wording",
};
