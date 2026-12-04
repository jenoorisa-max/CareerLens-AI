import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, ExternalLink, FileText, Loader2, Printer, RefreshCw, ShieldCheck } from "lucide-react";
import { CONTACT_LIMITS, createCvPdf, cvToPrintHtml, findUnresolved, unsupportedCharacters, type CvContact } from "./lib/pdf";
import type { CvDocument } from "../../types/cvDocument";

const FIELDS: Array<[keyof CvContact, string, string, string]> = [
  ["name", "Full name", "name", "e.g. Amina Tariq"],
  ["headline", "Headline (optional)", "off", "e.g. Computer Science Student"],
  ["email", "Email", "email", ""],
  ["phone", "Phone", "tel", ""],
  ["location", "City / country", "address-level2", "e.g. Lahore, Pakistan"],
  ["links", "LinkedIn or portfolio (optional)", "url", ""],
];

interface Preview { url: string; pageCount: number; fileName: string; signature: string }

interface CvPdfPanelProps {
  /** Final content: the student's decisions already applied. */
  document: CvDocument;
  contact: CvContact;
  onContactChange: (contact: CvContact) => void;
  /** Suggested changes the student hasn't decided on yet (their original wording is used). */
  undecided: number;
}

/**
 * Stage 5C: the student's CV as a PDF, made in this browser. Contact details
 * are typed here, used only in the PDF, and never sent anywhere. The PDF is
 * blocked while placeholders or "[… removed]" markers remain.
 */
export default function CvPdfPanel({ document, contact, onContactChange, undecided }: CvPdfPanelProps) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const unresolved = useMemo(() => findUnresolved(document, contact), [document, contact]);
  const unsupported = useMemo(() => unsupportedCharacters(document, contact), [document, contact]);
  const signature = useMemo(() => JSON.stringify([document, contact]), [document, contact]);
  const outdated = preview !== null && preview.signature !== signature;
  const ready = unresolved.length === 0 && unsupported.length === 0;

  async function generate() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { blob, pageCount, fileName } = await createCvPdf(document, contact);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setPreview({ url, pageCount, fileName, signature });
    } catch {
      setError("Your PDF couldn't be created. Please try again, or use Print / Save as PDF.");
    } finally {
      setBusy(false);
    }
  }

  function printFallback() {
    // A separate, invisible frame: only the CV is printed, nothing is uploaded.
    const frame = window.document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    window.document.body.appendChild(frame);
    const w = frame.contentWindow;
    if (!w) return frame.remove();
    w.document.open();
    w.document.write(cvToPrintHtml(document, contact));
    w.document.close();
    w.addEventListener("afterprint", () => frame.remove());
    setTimeout(() => { w.focus(); w.print(); }, 50);
    setTimeout(() => frame.isConnected && frame.remove(), 60_000);
  }

  return (
    <section className="cl-card p-6 sm:p-8" aria-labelledby="cv-pdf-title" data-testid="cv-pdf-panel">
      <div className="flex items-start gap-3">
        <span className="cl-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-control">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="cv-pdf-title" className="font-display text-lg font-bold text-ink">Create your CV as a PDF</h2>
          <p className="mt-0.5 text-sm text-ink-muted">A clean, single-column layout that applicant tracking systems can read. Made in your browser from the content above.</p>
        </div>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-bold text-ink">Your details for the PDF</legend>
        <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          These stay in this browser tab and are only added to your PDF. They are never sent to the AI or stored.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {FIELDS.map(([key, label, autoComplete, placeholder]) => (
            <div key={key}>
              <label htmlFor={`cv-pdf-${key}`} className="cl-label mb-0">{label}</label>
              <input id={`cv-pdf-${key}`} className="cl-input mt-1" value={contact[key]} maxLength={CONTACT_LIMITS[key]} autoComplete={autoComplete}
                placeholder={placeholder} onChange={(e) => onContactChange({ ...contact, [key]: e.target.value })} />
            </div>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 space-y-2" aria-live="polite">
        {unresolved.length > 0 && (
          <div role="status" className="rounded-control border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900" data-testid="cv-pdf-blocked">
            <p className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Your PDF can't be created yet: {unresolved.length} detail{unresolved.length === 1 ? " needs" : "s need"} your real information.
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-9">
              {unresolved.map((u, i) => <li key={i}><strong>{u.token}</strong> in {u.where}</li>)}
            </ul>
            <p className="mt-1.5 pl-6">Use Edit on that line to fill it in or reword it, or Remove from CV. Details outside the suggestions can be changed with "Edit content again".</p>
          </div>
        )}
        {unsupported.length > 0 && (
          <div className="rounded-control border border-line bg-canvas p-3.5 text-sm text-ink" data-testid="cv-pdf-unsupported">
            <p>
              Your CV uses characters the built-in PDF font can't show ({unsupported.slice(0, 6).join(" ")}). To keep every word exactly
              right, use your browser's <strong>Print / Save as PDF</strong> instead and choose "Save as PDF".
            </p>
            <p className="mt-1.5 text-ink-muted">
              Urdu and other right-to-left text is printed right to left, using fonts already installed on your device.
            </p>
            <button type="button" className="cl-btn cl-btn-secondary mt-3" onClick={printFallback} disabled={unresolved.length > 0}>
              <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save as PDF
            </button>
          </div>
        )}
        {ready && undecided > 0 && (
          <p className="text-xs text-ink-muted">{undecided} suggested change{undecided === 1 ? " hasn't" : "s haven't"} been reviewed yet, so your original wording is used there.</p>
        )}
        {outdated && (
          <p className="flex items-start gap-2 text-sm font-medium text-ink" data-testid="cv-pdf-outdated">
            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            Your content has changed since this preview. Update the PDF to include your latest changes.
          </p>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="cl-btn cl-btn-primary" onClick={() => void generate()} disabled={!ready || busy}>
          {busy ? <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Creating your PDF…</>
            : <><FileText className="h-4 w-4" aria-hidden="true" /> {preview ? "Update PDF preview" : "Create PDF preview"}</>}
        </button>
        {preview && !outdated && (
          <a href={preview.url} download={preview.fileName} className="cl-btn cl-btn-secondary" data-testid="cv-pdf-download">
            <Download className="h-4 w-4" aria-hidden="true" /> Download PDF
          </a>
        )}
      </div>

      {preview && (
        <div className={`mt-5 overflow-hidden rounded-control border border-line ${outdated ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-canvas px-3.5 py-2.5 text-sm">
            <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 truncate font-semibold text-ink">{preview.fileName}</span>
            <span className="text-xs text-ink-muted" data-testid="cv-pdf-pages">{preview.pageCount} page{preview.pageCount === 1 ? "" : "s"}</span>
            <a href={preview.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-primary-strong underline">
              Open in a new tab<ExternalLink className="h-3 w-3" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
          <iframe src={preview.url} title="Preview of your CV PDF" className="block h-[32rem] w-full bg-surface" />
        </div>
      )}
    </section>
  );
}
