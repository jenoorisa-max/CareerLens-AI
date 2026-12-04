// Stage 5C: professional CV PDF, generated entirely in the browser with jsPDF
// (open source, already a dependency). No AI call, no server, no storage.
//
// Content rules:
// - the PDF is built ONLY from the student's final content (their decisions
//   applied by applyDecisions: accepted suggestions, edits, or the original
//   wording; blocked suggestions carry no text and can never appear);
// - nothing is added: no qualifications, skills, organisations, dates,
//   numbers or achievements. Only the student's own contact details (typed
//   locally, never sent anywhere) are added as the header;
// - generation is refused while "[add …]"/"[insert …]" placeholders or
//   "[… removed]" markers remain.
//
// Layout: single column (ATS friendly), A4, Helvetica (real, selectable text),
// consistent spacing, section headings kept with their first item, entry
// headings kept with their first bullet, bullets never split across pages
// (unless a single bullet is taller than a page), "Page X of Y" footer.
import { REDACTION_MARKERS } from "./redaction";
import { sectionTitle } from "../../../shared/cvDocument";
import type { CvDocument } from "../../../types/cvDocument";

export interface CvContact {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: string;
}

export const EMPTY_CONTACT: CvContact = { name: "", headline: "", email: "", phone: "", location: "", links: "" };

export const CONTACT_LIMITS: Record<keyof CvContact, number> = { name: 80, headline: 120, email: 120, phone: 40, location: 80, links: 200 };

// ------------------------------------------------------------ readiness checks

/** Any "[add …]" / "[insert …]" placeholder, including ones with digits (never printed). */
const PLACEHOLDER_ANY = /\[(?:add|insert)\b[^\]\n]*\]/gi;
const MARKERS = Object.values(REDACTION_MARKERS);

export interface Unresolved {
  token: string;
  /** Where it is, e.g. "Projects · Attendance App". */
  where: string;
}

function eachText(doc: CvDocument, contact: CvContact, fn: (text: string, where: string) => void) {
  for (const [key, value] of Object.entries(contact)) fn(value, `Your details (${key})`);
  for (const s of doc.sections) {
    const section = sectionTitle(s);
    fn(s.heading, section);
    for (const e of s.entries) {
      const where = [section, e.title || e.organization].filter(Boolean).join(" · ");
      for (const t of [e.title, e.organization, e.dates, e.location, ...e.lines.map((l) => l.text)]) fn(t, where);
    }
  }
}

/** Placeholders and contact-removal markers still in the content: the PDF is blocked until they are resolved. */
export function findUnresolved(doc: CvDocument, contact: CvContact = EMPTY_CONTACT): Unresolved[] {
  const out: Unresolved[] = [];
  eachText(doc, contact, (text, where) => {
    for (const m of text.match(PLACEHOLDER_ANY) ?? []) out.push({ token: m, where });
    for (const marker of MARKERS) if (text.includes(marker)) out.push({ token: marker, where });
  });
  return out;
}

// Characters the built-in PDF font (Helvetica, WinAnsi encoding) can show.
const WIN_ANSI_EXTRA = new Set([..."€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ"]);
const isWinAnsi = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return c === 0x09 || c === 0x0a || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch);
};

/**
 * Characters the built-in font cannot show (e.g. Urdu, Arabic, Chinese,
 * emoji). If any are present, the browser's own Print / Save as PDF is used
 * instead, so no text is ever dropped or garbled.
 */
export function unsupportedCharacters(doc: CvDocument, contact: CvContact = EMPTY_CONTACT): string[] {
  const found = new Set<string>();
  eachText(doc, contact, (text) => { for (const ch of text) if (!isWinAnsi(ch)) found.add(ch); });
  return [...found];
}

// ------------------------------------------------------------ layout (pure)

export interface Font { size: number; bold?: boolean; italic?: boolean }
/** Width of `text` in points for `font`. */
export type Measure = (text: string, font: Font) => number;
type Rgb = [number, number, number];

export type DrawOp =
  | { type: "text"; page: number; x: number; y: number; text: string; font: Font; color: Rgb; align: "left" | "right" | "center"; width: number }
  | { type: "rule"; page: number; x1: number; x2: number; y: number; color: Rgb; thickness: number };

export interface CvLayout {
  pageCount: number;
  pageWidth: number;
  pageHeight: number;
  margin: { top: number; right: number; bottom: number; left: number };
  ops: DrawOp[];
}

export const PDF_PAGE = { width: 595.28, height: 841.89 } as const; // A4 in points
const MARGIN = { top: 54, right: 54, bottom: 60, left: 54 };
const COLOR = { ink: [23, 21, 43] as Rgb, meta: [72, 69, 92] as Rgb, accent: [85, 57, 176] as Rgb, rule: [200, 194, 226] as Rgb, footer: [110, 106, 130] as Rgb };
const LEADING = 1.32;

/** Word wrap to `width`; very long words (e.g. URLs) are broken so nothing is clipped. */
export function wrapText(text: string, width: number, font: Font, measure: Measure): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let word of words) {
    while (measure(word, font) > width) {
      // Break an over-long word at the largest prefix that fits.
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut), font) > width) cut--;
      if (line) { lines.push(line); line = ""; }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, font) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

interface Item { x: number; text: string; font: Font; color: Rgb; align: "left" | "right" | "center"; width: number }
interface Row { height: number; items: Item[]; rule?: { color: Rgb; thickness: number } }
interface Block { rows: Row[]; spaceBefore: number; keepWithNext: boolean }

const rowHeight = (font: Font) => font.size * LEADING;

/** Lays out the CV on A4 pages. Pure: the same content always gives the same layout. */
export function layoutCv(doc: CvDocument, contact: CvContact, measure: Measure): CvLayout {
  const left = MARGIN.left, right = PDF_PAGE.width - MARGIN.right, width = right - left;
  const blocks: Block[] = [];
  const textRows = (text: string, font: Font, color: Rgb, x = left, w = width): Row[] =>
    wrapText(text, w, font, measure).map((t) => ({ height: rowHeight(font), items: [{ x, text: t, font, color, align: "left", width: measure(t, font) }] }));

  // Header: the student's own details only.
  const header: Row[] = [];
  const name = contact.name.trim();
  if (name) header.push(...textRows(name, { size: 20, bold: true }, COLOR.ink));
  if (contact.headline.trim()) header.push(...textRows(contact.headline.trim(), { size: 11 }, COLOR.accent));
  const details = [contact.email, contact.phone, contact.location, contact.links].map((s) => s.trim()).filter(Boolean).join("  |  ");
  if (details) header.push(...textRows(details, { size: 9.5 }, COLOR.meta));
  if (header.length) {
    header.push({ height: 10, items: [], rule: { color: COLOR.rule, thickness: 0.8 } });
    blocks.push({ rows: header, spaceBefore: 0, keepWithNext: true });
  }

  for (const section of doc.sections) {
    const entries = section.entries.filter((e) => e.title || e.organization || e.dates || e.location || e.lines.length);
    if (!entries.length) continue;
    const heading = sectionTitle(section).toUpperCase();
    const headingFont: Font = { size: 11, bold: true };
    blocks.push({
      rows: [...textRows(heading, headingFont, COLOR.accent), { height: 7, items: [], rule: { color: COLOR.rule, thickness: 0.6 } }],
      spaceBefore: blocks.length ? 14 : 0,
      keepWithNext: true,
    });

    entries.forEach((entry, index) => {
      const bodyFont: Font = { size: 10 };
      if (section.kind === "summary") {
        const text = entry.lines.map((l) => l.text).join(" ");
        if (text) blocks.push({ rows: textRows(text, bodyFont, COLOR.ink), spaceBefore: index ? 6 : 0, keepWithNext: false });
        return;
      }
      if (section.kind === "skills") {
        const label = entry.title.trim();
        const list = entry.lines.map((l) => l.text.trim()).filter(Boolean).join(", ");
        const labelFont: Font = { size: 10, bold: true };
        if (label && list) {
          const labelText = `${label}: `;
          const labelWidth = measure(labelText, labelFont);
          if (labelWidth < width * 0.4) {
            const lines = wrapText(list, width - labelWidth, bodyFont, measure);
            blocks.push({
              rows: lines.map((t, i) => ({ height: rowHeight(bodyFont), items: [
                ...(i === 0 ? [{ x: left, text: labelText, font: labelFont, color: COLOR.ink, align: "left" as const, width: labelWidth }] : []),
                { x: left + labelWidth, text: t, font: bodyFont, color: COLOR.ink, align: "left" as const, width: measure(t, bodyFont) },
              ] })),
              spaceBefore: index ? 3 : 0, keepWithNext: false,
            });
            return;
          }
        }
        const rows = [...(label ? textRows(label, labelFont, COLOR.ink) : []), ...(list ? textRows(list, bodyFont, COLOR.ink) : [])];
        if (rows.length) blocks.push({ rows, spaceBefore: index ? 3 : 0, keepWithNext: false });
        return;
      }

      // Entry heading: title (bold) with dates on the right, then organisation · location.
      const headRows: Row[] = [];
      const titleFont: Font = { size: 10.5, bold: true }, metaFont: Font = { size: 9.5 };
      const title = entry.title || entry.organization;
      const org = entry.title ? entry.organization : "";
      const dates = entry.dates.trim();
      const datesWidth = dates ? measure(dates, metaFont) : 0;
      if (title) {
        const titleWidth = dates && datesWidth < width * 0.45 ? width - datesWidth - 14 : width;
        const lines = wrapText(title, titleWidth, titleFont, measure);
        lines.forEach((t, i) => headRows.push({ height: rowHeight(titleFont), items: [
          { x: left, text: t, font: titleFont, color: COLOR.ink, align: "left", width: measure(t, titleFont) },
          ...(i === 0 && dates && titleWidth < width ? [{ x: right, text: dates, font: metaFont, color: COLOR.meta, align: "right" as const, width: datesWidth }] : []),
        ] }));
        if (dates && titleWidth === width) headRows.push(...textRows(dates, metaFont, COLOR.meta));
      } else if (dates) {
        headRows.push(...textRows(dates, metaFont, COLOR.meta));
      }
      const sub = [org, entry.location].filter(Boolean).join(" · ");
      if (sub) headRows.push(...textRows(sub, { size: 10, italic: true }, COLOR.meta));
      if (headRows.length) blocks.push({ rows: headRows, spaceBefore: index ? 9 : 0, keepWithNext: entry.lines.length > 0 });

      // Bullets with a hanging indent; each bullet is kept together.
      const indent = 12;
      entry.lines.forEach((line, i) => {
        const lines = wrapText(line.text, width - indent, bodyFont, measure);
        blocks.push({
          rows: lines.map((t, j) => ({ height: rowHeight(bodyFont), items: [
            ...(j === 0 ? [{ x: left + 2, text: "•", font: bodyFont, color: COLOR.accent, align: "left" as const, width: measure("•", bodyFont) }] : []),
            { x: left + indent, text: t, font: bodyFont, color: COLOR.ink, align: "left" as const, width: measure(t, bodyFont) },
          ] })),
          spaceBefore: i === 0 ? (headRows.length ? 2 : index ? 9 : 0) : 2,
          keepWithNext: false,
        });
      });
    });
  }

  // Pagination.
  const top = MARGIN.top, bottom = PDF_PAGE.height - MARGIN.bottom;
  const ops: DrawOp[] = [];
  let page = 1, y = top;
  const heightOf = (b: Block) => b.rows.reduce((n, r) => n + r.height, 0);
  const newPage = () => { page++; y = top; };
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    // Keep a heading with what follows it: the chain of keepWithNext blocks plus the next block.
    let needed = heightOf(block);
    for (let j = i; blocks[j]?.keepWithNext && blocks[j + 1]; j++) needed += blocks[j + 1].spaceBefore + heightOf(blocks[j + 1]);
    const space = y === top ? 0 : block.spaceBefore;
    if (y > top && y + space + Math.min(needed, bottom - top) > bottom) newPage();
    else y += space;
    for (const row of block.rows) {
      if (y + row.height > bottom) newPage(); // only for a block taller than a whole page
      const baseline = y + row.height * 0.78;
      for (const it of row.items) ops.push({ type: "text", page, x: it.x, y: baseline, text: it.text, font: it.font, color: it.color, align: it.align, width: it.width });
      if (row.rule) ops.push({ type: "rule", page, x1: left, x2: right, y: y + row.height * 0.45, color: row.rule.color, thickness: row.rule.thickness });
      y += row.height;
    }
  }
  const pageCount = page;
  const footerFont: Font = { size: 8.5 };
  for (let p = 1; p <= pageCount; p++) {
    const t = `Page ${p} of ${pageCount}`;
    ops.push({ type: "text", page: p, x: PDF_PAGE.width / 2, y: PDF_PAGE.height - 30, text: t, font: footerFont, color: COLOR.footer, align: "center", width: measure(t, footerFont) });
  }
  return { pageCount, pageWidth: PDF_PAGE.width, pageHeight: PDF_PAGE.height, margin: MARGIN, ops };
}

// ------------------------------------------------------------ rendering (jsPDF)

/** Minimal part of the jsPDF API used here (keeps this module testable in Node). */
export interface JsPdfLike {
  setFont(name: string, style: string): unknown;
  setFontSize(size: number): unknown;
  getStringUnitWidth(text: string): number;
  setTextColor(r: number, g: number, b: number): unknown;
  setDrawColor(r: number, g: number, b: number): unknown;
  setLineWidth(width: number): unknown;
  line(x1: number, y1: number, x2: number, y2: number): unknown;
  text(text: string, x: number, y: number, options?: { align?: "left" | "right" | "center" }): unknown;
  addPage(): unknown;
  setPage(n: number): unknown;
  setProperties(p: Record<string, string>): unknown;
  output(type: "blob"): Blob;
  output(type: "arraybuffer"): ArrayBuffer;
}
export type JsPdfConstructor = new (options: { unit: "pt"; format: "a4"; compress: boolean; putOnlyUsedFonts?: boolean }) => JsPdfLike;

export class PdfNotReadyError extends Error {}

const style = (f: Font) => (f.bold && f.italic ? "bolditalic" : f.bold ? "bold" : f.italic ? "italic" : "normal");

export function fileNameFor(contact: CvContact): string {
  const slug = contact.name.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60);
  return `${slug || "my"}-cv.pdf`;
}

/** Builds the PDF. Refuses (throws) if anything is unresolved or cannot be shown by the font. */
export function buildCvPdf(JsPdf: JsPdfConstructor, doc: CvDocument, contact: CvContact, options: { compress?: boolean } = {}) {
  const unresolved = findUnresolved(doc, contact);
  if (unresolved.length) throw new PdfNotReadyError(`Unresolved: ${unresolved.map((u) => u.token).join(", ")}`);
  if (unsupportedCharacters(doc, contact).length) throw new PdfNotReadyError("Unsupported characters");
  const pdf = new JsPdf({ unit: "pt", format: "a4", compress: options.compress ?? true, putOnlyUsedFonts: true });
  const measure: Measure = (text, font) => {
    pdf.setFont("helvetica", style(font));
    pdf.setFontSize(font.size);
    return pdf.getStringUnitWidth(text) * font.size;
  };
  const layout = layoutCv(doc, contact, measure);
  for (let p = 2; p <= layout.pageCount; p++) pdf.addPage();
  for (const op of layout.ops) {
    pdf.setPage(op.page);
    if (op.type === "rule") {
      pdf.setDrawColor(...op.color);
      pdf.setLineWidth(op.thickness);
      pdf.line(op.x1, op.y, op.x2, op.y);
    } else {
      pdf.setFont("helvetica", style(op.font));
      pdf.setFontSize(op.font.size);
      pdf.setTextColor(...op.color);
      pdf.text(op.text, op.x, op.y, { align: op.align });
    }
  }
  const name = contact.name.trim();
  pdf.setProperties({ title: name ? `${name} – CV` : "CV", creator: "CareerLens AI" });
  return { pdf, layout, fileName: fileNameFor(contact) };
}

/** Browser: loads jsPDF on demand (not part of the main bundle) and returns the PDF file. */
export async function createCvPdf(doc: CvDocument, contact: CvContact): Promise<{ blob: Blob; pageCount: number; fileName: string }> {
  const { jsPDF } = await import("jspdf");
  const { pdf, layout, fileName } = buildCvPdf(jsPDF as unknown as JsPdfConstructor, doc, contact);
  return { blob: pdf.output("blob"), pageCount: layout.pageCount, fileName };
}

// ------------------------------------------------------------ print fallback (any language)

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Arabic-script letters (Urdu, Arabic, Persian), including presentation forms. */
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
/** Letters used in Urdu but not in Arabic (ٹ ڈ ڑ ں ھ ہ ۂ ۃ ے ۓ). */
const URDU_LETTERS = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06C2\u06C3\u06D2\u06D3]/;

/** Language of a piece of text for the print view: "ur", "ar", or undefined (inherits English). */
export function printLanguageOf(text: string): "ur" | "ar" | undefined {
  if (!ARABIC_SCRIPT.test(text)) return undefined;
  return URDU_LETTERS.test(text) ? "ur" : "ar";
}

/**
 * Attributes for one block of text: dir="auto" lets the browser pick the
 * direction from the text itself (Urdu right-to-left, English left-to-right,
 * so mixed CVs work line by line); lang selects suitable fonts and shaping.
 */
const textAttrs = (text: string) => {
  const lang = printLanguageOf(text);
  return ` dir="auto"${lang ? ` lang="${lang}"` : ""}`;
};

/**
 * Print-ready HTML of the same content, for the browser's own Print / Save as
 * PDF (used when the CV contains characters the built-in PDF font can't show,
 * e.g. Urdu). The browser shapes the text, so Urdu is joined and ordered
 * correctly. Only fonts already installed on the device are used (no font
 * files are downloaded): Nastaliq fonts first for Urdu, then Naskh fallbacks.
 */
export function cvToPrintHtml(doc: CvDocument, contact: CvContact): string {
  const name = contact.name.trim();
  const headline = contact.headline.trim();
  const details = [contact.email, contact.phone, contact.location, contact.links].map((s) => s.trim()).filter(Boolean);
  const body: string[] = [];
  if (name) body.push(`<h1${textAttrs(name)}>${esc(name)}</h1>`);
  if (headline) body.push(`<p class="headline"${textAttrs(headline)}>${esc(headline)}</p>`);
  if (details.length) body.push(`<p class="details"${textAttrs(details.join(" "))}>${details.map(esc).join(" &nbsp;|&nbsp; ")}</p>`);
  if (name || details.length || headline) body.push("<hr>");
  for (const s of doc.sections) {
    const entries = s.entries.filter((e) => e.title || e.organization || e.dates || e.location || e.lines.length);
    if (!entries.length) continue;
    const heading = sectionTitle(s);
    body.push(`<section><h2${textAttrs(heading)}>${esc(heading)}</h2>`);
    for (const e of entries) {
      if (s.kind === "summary") {
        const text = e.lines.map((l) => l.text).join(" ");
        body.push(`<p${textAttrs(text)}>${esc(text)}</p>`);
        continue;
      }
      if (s.kind === "skills") {
        const skills = e.lines.map((l) => l.text).join(", ");
        body.push(`<p${textAttrs(`${e.title} ${skills}`)}>${e.title ? `<strong>${esc(e.title)}:</strong> ` : ""}${esc(skills)}</p>`);
        continue;
      }
      const title = e.title || e.organization, org = e.title ? e.organization : "";
      body.push(`<div class="entry">`);
      if (title || e.dates) {
        body.push(`<div class="head" dir="auto"><strong${textAttrs(title)}>${esc(title)}</strong><span${textAttrs(e.dates)}>${esc(e.dates)}</span></div>`);
      }
      const sub = [org, e.location].filter(Boolean).join(" · ");
      if (sub) body.push(`<div class="sub"${textAttrs(sub)}>${esc(sub)}</div>`);
      if (e.lines.length) {
        // Containers get a direction only; each line carries its own language.
        body.push(`<ul dir="auto">${e.lines.map((l) => `<li${textAttrs(l.text)}>${esc(l.text)}</li>`).join("")}</ul>`);
      }
      body.push(`</div>`);
    }
    body.push(`</section>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(name ? `${name} – CV` : "CV")}</title><style>
@page { size: A4; margin: 19mm 19mm 21mm; @bottom-center { content: "Page " counter(page) " of " counter(pages); font: 8.5pt sans-serif; color: #6e6a82; } }
body { font: 10pt/1.35 "Segoe UI", Arial, "Noto Sans", sans-serif; color: #17152b; margin: 0; }
h1 { font-size: 20pt; margin: 0 0 2pt; } .headline { color: #5539b0; font-size: 11pt; margin: 0 0 2pt; } .details { color: #48455c; font-size: 9.5pt; margin: 0; }
hr { border: 0; border-top: 0.8pt solid #c8c2e2; margin: 8pt 0 4pt; }
h2 { color: #5539b0; font-size: 11pt; text-transform: uppercase; letter-spacing: .03em; border-bottom: 0.6pt solid #c8c2e2; padding-bottom: 2pt; margin: 14pt 0 6pt; break-after: avoid; }
.entry { margin-top: 8pt; } .head { display: flex; justify-content: space-between; gap: 12pt; break-after: avoid; } .head span { color: #48455c; font-size: 9.5pt; white-space: nowrap; }
.sub { color: #48455c; font-style: italic; break-after: avoid; } ul { margin: 2pt 0 0; padding-inline-start: 14pt; } li { margin-top: 2pt; break-inside: avoid; } p { margin: 0 0 3pt; }
/* Urdu and Arabic: system fonts only (Nastaliq first for Urdu), taller lines for the script, no letter-spacing (it breaks joined letters), no italics. */
:lang(ur) { font-family: "Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", "Urdu Typesetting", "Noto Naskh Arabic", "Segoe UI", "Geeza Pro", Arial, sans-serif; line-height: 1.9; }
:lang(ar) { font-family: "Noto Naskh Arabic", "Segoe UI", "Geeza Pro", "Arabic Typesetting", Arial, sans-serif; line-height: 1.6; }
:lang(ur), :lang(ar) { letter-spacing: 0; font-style: normal; }
</style></head><body>${body.join("\n")}</body></html>`;
}
