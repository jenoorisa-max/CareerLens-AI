import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle, ClipboardCopy, ExternalLink, FileCheck2, FileUp, Info, ListChecks, Loader2, RefreshCw, RotateCcw, ShieldCheck, Sparkles, Target, Users, Wand2,
} from "lucide-react";
import CvUploadPanel from "./CvUploadPanel";
import CvContentEditor from "./CvContentEditor";
import CvSuggestions, { WithPlaceholders } from "./CvSuggestions";
import { GEMINI_TERMS_URL } from "./CvAnalyzer";
import { describeUpload } from "./useCvUpload";
import { buildCvAnalyzeRequest, checkBeforeSend } from "./lib/request";
import {
  applyDecisions, buildImproveRequest, checkDocument, checkImproveOptions, decide, documentToPlainText, hintsFromAnalysis,
  IMPROVE_MESSAGES, prepareDocument, reviewProgress, undecide, type CvExtractResponse, type CvImproveRequest, type Decisions,
} from "./lib/improve";
import { useCvWorkspaceState, type CvWorkspaceState, type RunShared } from "./workspaceState";
import { CV_DOCUMENT_LIMITS } from "../../shared/cvDocument";
import { CV_LIMITS } from "../../shared/cvLimits";
import { postJSON } from "../../lib/api";
import type { CvAnalyzeRequest } from "../../types/cv";
import type { CvDocument, CvImprovementResult } from "../../types/cvDocument";
import { SECTION_LABELS } from "./CvContentEditor";
import CvPdfPanel from "./CvPdfPanel";
import CvCompare from "./CvCompare";
import { EMPTY_CONTACT, type CvContact } from "./lib/pdf";
import { CV_KEPT_IN_TAB_TEXT, uploadIdOf, type SavedImprover } from "./cvSession";

/** Same wording as the server's daily-quota message. */
export const DAILY_LIMIT_MESSAGE = "Our free AI capacity has reached its limit for today. Please come back tomorrow and try again. Thank you for your patience!";

export const CV_EXTRACT_KEY = "cv-extract";
export const CV_IMPROVE_KEY = "cv-improve";

type Stage = "extract" | "improve";
type Failure = { stage: Stage; message: string; code?: string; detail?: string; status: number };

interface Extraction {
  /** The student's editable copy. */
  document: CvDocument;
  unverified: Set<string>;
  verified: boolean;
  removedContactDetails: number;
  /** Random id of the upload it was read from. */
  sourceId: string | null;
  sourceName: string;
}

interface Suggestions {
  /** Exactly what was sent; suggestions refer to its line ids. */
  document: CvDocument;
  result: CvImprovementResult;
  usedAnalysis: boolean;
}

interface CvImproverProps {
  runShared: RunShared;
  cooldownSeconds: number;
  workspace?: CvWorkspaceState;
  /** Opens the Analyze tab. */
  onAnalyze?: () => void;
}

/** Transparent note: the free AI capacity is shared by everyone using CareerLens. */
export function FreeCapacityNote() {
  return (
    <p className="flex items-start gap-2 rounded-control border border-line bg-canvas px-3.5 py-3 text-xs text-ink-muted" data-testid="cv-capacity-note">
      <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span>
        CareerLens AI is free to use and runs on Google's free Gemini API tier. This free AI capacity is limited and shared by
        everyone using CareerLens, so at busy times you may be asked to wait a moment, and if the daily limit is reached you can
        come back tomorrow. Reading your CV and suggesting improvements each use one AI request.
      </span>
    </p>
  );
}

function StepHeading({ id, icon: Icon, title, text, headingRef }: { id: string; icon: typeof Info; title: string; text?: string; headingRef?: React.Ref<HTMLHeadingElement> }) {
  return (
    <div className="flex items-start gap-3">
      <span className="cl-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-control">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <h2 id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined} className="font-display text-lg font-bold text-ink focus:outline-none">{title}</h2>
        {text && <p className="mt-0.5 text-sm text-ink-muted">{text}</p>}
      </div>
    </div>
  );
}

/**
 * CV Improver (Improve tab). Reuses the CV uploaded in the workspace and, for
 * the same CV, its analysis. Flow: read the CV into editable sections → the
 * student checks/corrects them → suggestions for descriptions, bullets and
 * the summary → the student decides on every suggestion.
 * Privacy: the file stays in memory only. In the CV Workspace the content,
 * suggestions, decisions, open edits, target role and contact details are kept
 * in this browser tab (see cvSession.ts); consent and the "I've checked this
 * content" tick are never restored, and restoring never sends anything.
 */
export default function CvImprover({ runShared, cooldownSeconds, workspace, onAnalyze }: CvImproverProps) {
  const own = useCvWorkspaceState();
  const ws = workspace ?? own;
  const { cv } = ws;
  const upload = cv.upload;
  // Work restored after a refresh (read once, when this tab opens).
  const [saved] = useState(() => ws.restored?.improver ?? null);

  // Consent and the "I've checked this content" tick always start unticked.
  const [consent, setConsent] = useState(false);
  const [extraction, setExtraction] = useState<Extraction | null>(() => saved?.extraction
    ? { ...saved.extraction, unverified: new Set(saved.extraction.unverified) } : null);
  const [reviewed, setReviewed] = useState(false);
  const [targetRole, setTargetRole] = useState(() => saved?.targetRole ?? "");
  const [useAnalysis, setUseAnalysis] = useState(() => saved?.useAnalysis ?? true);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(() => saved?.suggestions ?? null);
  const [decisions, setDecisions] = useState<Decisions>(() => saved?.decisions ?? {});
  /** Suggestion edits still open (line id -> text being typed), kept so a refresh doesn't lose them. */
  const [edits, setEdits] = useState<Record<string, string>>(() => saved?.edits ?? {});
  const [confirmReedit, setConfirmReedit] = useState(false);
  const [loading, setLoading] = useState<Stage | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [contact, setContact] = useState<CvContact>(() => saved?.contact ?? EMPTY_CONTACT);
  /** Final content view: the updated CV (default) or a read-only before/after comparison. */
  const [finalView, setFinalView] = useState<"updated" | "compare">(() => saved?.finalView ?? "updated");
  const sending = useRef(false);
  const lastSend = useRef<(() => void) | null>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const [focusStep, setFocusStep] = useState(0);

  // Report the work for saving in this browser tab (never the file, consent or ticks).
  const { reportImprover } = ws;
  useEffect(() => {
    reportImprover?.({
      extraction: extraction && { ...extraction, unverified: [...extraction.unverified] },
      targetRole, useAnalysis, suggestions, decisions, edits, contact, finalView,
    } satisfies SavedImprover);
  }, [reportImprover, extraction, targetRole, useAnalysis, suggestions, decisions, edits, contact, finalView]);

  // Move focus to the new step's heading after a step change (keyboard and screen-reader users).
  useEffect(() => {
    if (!focusStep) return;
    window.scrollTo({ top: 0 });
    stepHeading.current?.focus();
  }, [focusStep]);

  const busy = cv.processing || loading !== null;

  // Tell the workspace while a read or suggest request runs (every path that
  // sends sets `loading`, and every ending clears it), and when this tab goes away.
  const { reportBusy } = ws;
  useEffect(() => { reportBusy?.("improve", loading !== null); }, [reportBusy, loading]);
  useEffect(() => () => reportBusy?.("improve", false), [reportBusy]);
  // After a daily-quota error no further AI request is sent from this tab
  // until the page is reloaded (memory only; the cooldown ending does not reset it).
  const locked = ws.dailyQuotaReached;
  const coolingDown = cooldownSeconds > 0;
  // The CV in use: the uploaded file, or after a refresh the earlier file (its contents are not kept).
  const currentSourceId = ws.sourceId !== undefined ? ws.sourceId : upload ? uploadIdOf(upload) : null;
  const analysis = ws.analysis && ws.analysis.uploadId === (extraction ? extraction.sourceId : currentSourceId) ? ws.analysis.result : null;
  const hints = useAnalysis ? hintsFromAnalysis(analysis) : undefined;

  function run<T>(stage: Stage, key: string, url: string, body: unknown, fallback: string, onOk: (data: T) => void) {
    if (sending.current || ws.dailyQuotaReached) return; // duplicate clicks; daily free quota used up
    const pending = runShared<T>(key, () => postJSON<T>(url, body, fallback, { cv: true }));
    if (!pending) return; // shared cooldown: the button already shows the countdown
    const epoch = ws.epoch?.current;
    sending.current = true;
    lastSend.current = () => run(stage, key, url, body, fallback, onOk);
    setLoading(stage);
    setFailure(null);
    setFormError(null);
    void pending
      .then((outcome) => {
        if (ws.epoch?.current !== epoch) return; // "Clear CV data" was used while this request ran
        if (outcome.ok) {
          lastSend.current = null;
          onOk(outcome.data);
        } else {
          setFailure({ stage, message: outcome.message, code: outcome.code, detail: outcome.detail, status: outcome.status });
          if (outcome.code === "daily_quota") ws.setDailyQuotaReached(true);
        }
      })
      .finally(() => {
        sending.current = false;
        setLoading(null);
      });
  }

  function readCv() {
    if (!cv.prepared || busy) return;
    const problem = checkBeforeSend(cv.prepared, { consent, jobDescription: "" });
    if (problem) return setFormError(problem);
    // The job description is not needed to read the CV, so it is not sent.
    const body: CvAnalyzeRequest = buildCvAnalyzeRequest(cv.prepared, { jobDescription: "" });
    const source = upload;
    const sourceId = upload ? uploadIdOf(upload) : null;
    run<CvExtractResponse>("extract", CV_EXTRACT_KEY, "/api/cv-extract", body, "We couldn't read your CV. Please try again.", (data) => {
      setExtraction({
        document: data.document,
        unverified: new Set(data.unverifiedIds ?? []),
        verified: data.verified === true,
        removedContactDetails: data.removedContactDetails ?? 0,
        sourceId,
        sourceName: source ? describeUpload(source) : "your CV",
      });
      setReviewed(false);
      setAnnouncement("Your CV content is ready to check.");
      setFocusStep((n) => n + 1);
    });
  }

  const prepared = extraction ? prepareDocument(extraction.document) : null;

  function requestSuggestions() {
    if (!extraction || !prepared || busy) return;
    if (!reviewed) return setFormError(IMPROVE_MESSAGES.reviewed);
    const problem = checkDocument(prepared.document) ?? checkImproveOptions({ targetRole, jobDescription: ws.jobDescription });
    if (problem) return setFormError(problem);
    const sent = prepared.document;
    const usedAnalysis = Boolean(hints);
    const body: CvImproveRequest = buildImproveRequest(sent, { targetRole, jobDescription: ws.jobDescription, hints });
    run<CvImprovementResult>("improve", CV_IMPROVE_KEY, "/api/cv-improve", body, "We couldn't improve your CV. Please try again.", (data) => {
      setSuggestions({ document: sent, result: data, usedAnalysis });
      setDecisions({});
      setEdits({});
      setConfirmReedit(false);
      const c = data.counts;
      setAnnouncement(`Suggestions ready: ${c.improved} suggested change${c.improved === 1 ? "" : "s"}, ${c.blocked} blocked, ${c.unchanged} with no change needed.`);
      setFocusStep((n) => n + 1);
    });
  }

  function startOver() {
    setExtraction(null);
    setSuggestions(null);
    setDecisions({});
    setEdits({});
    setConsent(false);
    setReviewed(false);
    setTargetRole("");
    setFailure(null);
    setFormError(null);
    setConfirmReedit(false);
    lastSend.current = null;
    setFocusStep((n) => n + 1);
  }

  function backToContent() {
    setSuggestions(null);
    setDecisions({});
    setEdits({});
    setConfirmReedit(false);
    setFocusStep((n) => n + 1);
  }

  async function copyText(doc: CvDocument) {
    try {
      await navigator.clipboard.writeText(documentToPlainText(doc));
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  const retryable = failure && lastSend.current && failure.code !== "daily_quota" &&
    (failure.status >= 500 || failure.status === 429 || failure.status === 408 || failure.status === 0);
  const jdLength = ws.jobDescription.trim().length;
  const step = suggestions ? 3 : extraction ? 2 : 1;
  const progress = suggestions ? reviewProgress(suggestions.result, decisions) : null;
  const finalDocument = suggestions ? applyDecisions(suggestions.document, suggestions.result, decisions) : null;
  const sourceChanged = extraction !== null && extraction.sourceId !== currentSourceId;

  const lockedNote = locked && !(failure && failure.code === "daily_quota") && (
    <p role="status" className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900" data-testid="cv-daily-locked">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{DAILY_LIMIT_MESSAGE} Your content and decisions are kept{suggestions ? ", and you can still review them and create your PDF" : ""}.</span>
    </p>
  );

  const failureBox = failure && !loading && (
    <section role="alert" className="cl-card flex flex-col gap-4 border-red-200 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-ink">
            {failure.code === "unreadable" || failure.code === "no_content" ? "We couldn't read your CV" : failure.stage === "extract" ? "Your CV wasn't read" : "No suggestions yet"}
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">{failure.message}</p>
          {failure.detail && <p className="mt-1 text-sm text-ink-muted"><span className="font-semibold text-ink">Details: </span>{failure.detail}</p>}
        </div>
      </div>
      {retryable && (
        <button type="button" onClick={() => lastSend.current?.()} disabled={coolingDown} className="cl-btn cl-btn-secondary shrink-0 self-start sm:self-center">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {coolingDown ? `Try again in ${cooldownSeconds}s` : "Try again"}
        </button>
      )}
    </section>
  );

  const loadingBox = (title: string, text: string) => (
    <section role="status" className="cl-card p-5" aria-busy="true">
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="text-xs text-ink-muted">{text}</p>
        </div>
      </div>
      <div className="cl-loading-bar mt-4" aria-hidden="true" />
    </section>
  );

  const formErrorBox = formError && (
    <p role="alert" className="flex items-start gap-2 rounded-control border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{formError}
    </p>
  );

  return (
    <div className="space-y-6 animate-enter">
      <section className="cl-card cl-card-hero p-6 sm:p-8">
        <p className="cl-eyebrow">CV Improver</p>
        <h1 className="mt-2 text-heading font-bold text-ink">Improve your CV's wording, honestly</h1>
        <p className="mt-2 max-w-2xl text-ink-muted">
          Get clearer, more professional wording for your descriptions, bullet points and summary. Suggestions never add facts,
          numbers, skills or responsibilities, and nothing changes until you approve it.
        </p>
        <ol className="mt-4 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Steps">
          {["Read your CV", "Check the content", "Review each suggestion"].map((label, i) => (
            <li key={label} aria-current={step === i + 1 ? "step" : undefined}
              className={`rounded-pill px-3 py-1 ${step === i + 1 ? "bg-primary text-white" : step > i + 1 ? "bg-lavender-soft text-primary-deep" : "border border-line bg-surface text-ink-muted"}`}>
              {i + 1}. {label}
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ step 1: read the CV */}
      {step === 1 && (
        <>
          {upload && (
            <p className="flex items-start gap-2 rounded-control border border-lavender bg-lavender-soft/50 px-3.5 py-3 text-sm text-ink" data-testid="cv-reuse-note">
              <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Using the CV you already uploaded (<strong>{describeUpload(upload)}</strong>), so there's no need to upload it again.
                {analysis ? " Its analysis will be used to focus the suggestions." : ""}
              </span>
            </p>
          )}
          {ws.restoredSource && !upload && (
            <p className="flex items-start gap-2 rounded-control border border-lavender bg-lavender-soft/50 px-3.5 py-3 text-sm text-ink" data-testid="cv-improve-reupload-note">
              <FileUp className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                To read your CV, please upload it again. Your original file (<strong>{ws.restoredSource.name}</strong>) is never saved, so it
                isn't available after a refresh.
              </span>
            </p>
          )}
          <CvUploadPanel
            idPrefix="cv-improve"
            title="1. Your CV"
            purpose="reading"
            upload={upload}
            processing={cv.processing}
            error={cv.error}
            disabled={busy}
            redact={cv.redact}
            redaction={cv.redaction}
            onFiles={(f) => { if (!busy) { setFailure(null); void cv.handleFiles(f); } }}
            onRemovePage={cv.removePage}
            onMovePage={cv.movePage}
            onClear={() => { cv.clear(); setFailure(null); }}
            onRedactChange={cv.setRedact}
          />

          <section className="cl-card cl-card-tint p-6 sm:p-8" aria-labelledby="cv-improve-consent-title">
            <StepHeading id="cv-improve-consent-title" icon={ShieldCheck} title="2. Privacy and consent" headingRef={step === 1 ? stepHeading : undefined} />
            <ul className="mt-3 space-y-1.5 text-sm text-ink" data-testid="cv-improve-consent-text">
              <li>• To read your CV, it is sent to <strong>Google's Gemini API (free tier)</strong>.</li>
              <li>
                • <strong>PDF and photo uploads are sent as the original file</strong>, including any contact details in it (such as your
                name, email address, phone number or home address). They are not removed from PDF or image files before upload. If you
                don't want to share them, cover or delete them in your file first.
              </li>
              <li>• For DOCX files, only the text shown above is sent, with contact details replaced if you ticked that option.</li>
              <li>
                • The content you get back to check leaves out your name and contact details, and CareerLens removes any contact details
                it detects before asking for improvements. Automatic detection can miss details, so please check the content.
              </li>
              <li>• <strong>CareerLens does not permanently store your CV.</strong> {CV_KEPT_IN_TAB_TEXT}</li>
              <li>
                • Google's handling of free-tier data is governed by{" "}
                <a href={GEMINI_TERMS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-strong underline">
                  Google's own terms<ExternalLink className="h-3 w-3" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                </a>
                , which may allow Google to use it to improve its services.
              </li>
            </ul>
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5">
              <input id="cv-improve-consent" type="checkbox" checked={consent} disabled={busy} onChange={(e) => { setConsent(e.target.checked); setFormError(null); }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary)]" />
              <span className="text-sm font-semibold text-ink">
                I understand, and I agree to send my CV (including any contact details in a PDF or photo) to Google's Gemini API so it can be read and improved.
              </span>
            </label>
          </section>

          <section className="cl-card space-y-4 p-6" aria-label="Read your CV">
            <FreeCapacityNote />
            {lockedNote}
            {formErrorBox}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p id="cv-read-help" className="text-sm text-ink-muted">
                {locked ? "AI requests are paused until tomorrow." : !upload ? (ws.restoredSource ? "Upload your CV again to continue." : "Upload your CV to continue.") : !consent ? "Please confirm the privacy notice to continue."
                  : coolingDown ? `The AI service is busy. You can try again in ${cooldownSeconds}s.` : "Reading your CV usually takes 10–30 seconds."}
              </p>
              <button type="button" onClick={readCv} disabled={!cv.prepared || !consent || busy || coolingDown || locked} aria-describedby="cv-read-help" className="cl-btn cl-btn-primary shrink-0 px-6 py-3">
                {loading === "extract" ? <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Reading your CV…</>
                  : locked ? <span>Daily limit reached</span>
                  : coolingDown ? <span>Try again in {cooldownSeconds}s</span>
                  : <><FileCheck2 className="h-4 w-4" aria-hidden="true" /> Read my CV</>}
              </button>
            </div>
          </section>
          {loading === "extract" && loadingBox("CareerLens AI is reading your CV…", "Copying its content, word for word, into sections you can check.")}
          {failure?.stage === "extract" && failureBox}
        </>
      )}

      {/* ------------------------------------------------ step 2: check the content */}
      {step === 2 && extraction && (
        <>
          <section className="cl-card p-6 sm:p-8" aria-labelledby="cv-content-title">
            <StepHeading id="cv-content-title" icon={ListChecks} title="Check your CV content" headingRef={stepHeading}
              text={`Read from ${extraction.sourceName}. Correct anything that was read wrongly before asking for suggestions.`} />
            <div className="mt-4 space-y-2">
              {extraction.verified ? (
                extraction.unverified.size > 0 ? (
                  <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {extraction.unverified.size} item{extraction.unverified.size === 1 ? " doesn't" : "s don't"} match your file word for word. They're marked below: please check them.
                  </p>
                ) : (
                  <p className="flex items-start gap-2 rounded-control border border-line bg-canvas px-3.5 py-3 text-sm text-ink-muted">
                    <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    Everything was found word for word in your file. Please still read it through.
                  </p>
                )
              ) : (
                <p className="flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Content read from a PDF or photo can't be checked automatically. Please compare it carefully with your CV and correct any mistakes.
                </p>
              )}
              {extraction.removedContactDetails > 0 && (
                <p className="flex items-start gap-2 rounded-control border border-line bg-canvas px-3.5 py-3 text-sm text-ink-muted">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {extraction.removedContactDetails} contact detail{extraction.removedContactDetails === 1 ? " was" : "s were"} found in the content and removed.
                </p>
              )}
              {sourceChanged && (
                <p className="flex items-start gap-2 rounded-control border border-line bg-canvas px-3.5 py-3 text-sm text-ink-muted">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  You've changed the uploaded CV since this content was read. Start over to use the new file.
                </p>
              )}
            </div>
            <div className="mt-5">
              <CvContentEditor document={extraction.document} unverified={extraction.unverified} disabled={busy}
                onChange={(document, editedId) => {
                  setFormError(null);
                  setExtraction((prev) => {
                    if (!prev) return prev;
                    const unverified = new Set(prev.unverified);
                    if (editedId) unverified.delete(editedId);
                    return { ...prev, document, unverified };
                  });
                }} />
            </div>
          </section>

          <section className="cl-card p-6 sm:p-8" aria-labelledby="cv-improve-options-title">
            <StepHeading id="cv-improve-options-title" icon={Target} title="Target a role (optional)" text="Suggestions can use a role or job advert for tone and relevance. Requirements are never copied into your CV as if you have them." />
            <div className="mt-4 grid gap-4">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="cv-improve-role" className="cl-label mb-0">Target role</label>
                  <span className="text-xs tabular-nums text-ink-muted">{targetRole.trim().length}/{CV_DOCUMENT_LIMITS.maxTargetRoleChars}</span>
                </div>
                <input id="cv-improve-role" className="cl-input mt-1.5" value={targetRole} maxLength={CV_DOCUMENT_LIMITS.maxTargetRoleChars} disabled={busy}
                  placeholder="e.g. Junior mobile developer" onChange={(e) => setTargetRole(e.target.value)} />
              </div>
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="cv-improve-job" className="cl-label mb-0">Job description</label>
                  <span id="cv-improve-job-count" className={`text-xs tabular-nums ${jdLength > CV_LIMITS.maxJobDescriptionChars ? "font-semibold text-red-700" : "text-ink-muted"}`}>
                    {jdLength.toLocaleString("en-US")}/{CV_LIMITS.maxJobDescriptionChars.toLocaleString("en-US")}
                  </span>
                </div>
                <textarea id="cv-improve-job" rows={4} value={ws.jobDescription} disabled={busy} aria-describedby="cv-improve-job-count"
                  aria-invalid={jdLength > CV_LIMITS.maxJobDescriptionChars} onChange={(e) => ws.setJobDescription(e.target.value)}
                  placeholder="Optional: paste the job advert or its requirements here" className="cl-input mt-1.5 resize-y" />
              </div>
              {analysis && (
                <label className="flex cursor-pointer items-start gap-3">
                  <input id="cv-improve-use-analysis" type="checkbox" checked={useAnalysis} disabled={busy} onChange={(e) => setUseAnalysis(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary)]" />
                  <span className="text-sm"><span className="font-semibold text-ink">Use my CV analysis to focus the suggestions</span>
                    <span className="block text-ink-muted">Sends the weak descriptions and tips from your analysis along with the content.</span></span>
                </label>
              )}
            </div>
          </section>

          <section className="cl-card space-y-4 p-6" aria-label="Get suggestions">
            <label className="flex cursor-pointer items-start gap-3 rounded-control border border-line bg-surface p-3.5">
              <input id="cv-improve-reviewed" type="checkbox" checked={reviewed} disabled={busy} onChange={(e) => { setReviewed(e.target.checked); setFormError(null); }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary)]" />
              <span className="text-sm font-semibold text-ink">I've checked that this content matches my CV and corrected any mistakes.</span>
            </label>
            {prepared && prepared.removed > 0 && (
              <p className="flex items-start gap-2 text-xs text-ink-muted" data-testid="cv-improve-contact-note">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {prepared.removed} contact detail{prepared.removed === 1 ? "" : "s"} in the content will be left out of the request.
              </p>
            )}
            <p className="text-xs text-ink-muted">
              Only descriptions, bullet points and your summary are rewritten. Titles, organisations, dates, qualifications and skills stay exactly as you confirm them.
            </p>
            <FreeCapacityNote />
            {lockedNote}
            {formErrorBox}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" onClick={startOver} disabled={busy} className="cl-btn cl-btn-ghost self-start">
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over
              </button>
              <button type="button" onClick={requestSuggestions} disabled={!reviewed || busy || coolingDown || locked || !prepared?.document.sections.length} className="cl-btn cl-btn-primary shrink-0 px-6 py-3">
                {loading === "improve" ? <><Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> Writing suggestions…</>
                  : locked ? <span>Daily limit reached</span>
                  : coolingDown ? <span>Try again in {cooldownSeconds}s</span>
                  : <><Sparkles className="h-4 w-4" aria-hidden="true" /> Suggest improvements</>}
              </button>
            </div>
          </section>
          {loading === "improve" && loadingBox("CareerLens AI is writing suggestions…", "Every suggestion is checked so it can't add facts that aren't in your CV.")}
          {failure?.stage === "improve" && failureBox}
        </>
      )}

      {/* ------------------------------------------------ step 3: review suggestions */}
      {step === 3 && suggestions && progress && finalDocument && (
        <>
          <section className="cl-card cl-card-accent p-6 sm:p-8" aria-labelledby="cv-suggestions-title">
            <StepHeading id="cv-suggestions-title" icon={Wand2} title="Review each suggestion" headingRef={stepHeading}
              text="Accept, keep your original, or edit each one. Nothing changes without your decision." />
            <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
              {[["Suggested changes", suggestions.result.counts.improved], ["Blocked", suggestions.result.counts.blocked], ["No change needed", suggestions.result.counts.unchanged]].map(([label, n]) => (
                <div key={label} className="rounded-control border border-line bg-surface p-3">
                  <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
                  <dd className="font-display text-2xl font-extrabold tabular-nums text-ink">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-ink" aria-live="polite" data-testid="cv-review-progress">
              {progress.total === 0 ? "There are no suggested changes to review." : `${progress.reviewed} of ${progress.total} suggested change${progress.total === 1 ? "" : "s"} reviewed.`}
            </p>
            {suggestions.result.counts.blocked > 0 && (
              <p className="mt-2 text-xs text-ink-muted">
                Blocked suggestions added information that isn't in your CV (such as a number, name, technology or a bigger role), so they were not applied.
              </p>
            )}
            {suggestions.usedAnalysis && <p className="mt-2 text-xs text-ink-muted">Suggestions were focused using your CV analysis.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {confirmReedit ? (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-canvas p-2.5" role="group" aria-label="Confirm editing the content again">
                  <span className="text-sm text-ink">This clears these suggestions and your decisions.{locked ? " New suggestions can't be requested until tomorrow." : ""}</span>
                  <button type="button" className="cl-btn cl-btn-secondary" onClick={backToContent}>Yes, edit content</button>
                  <button type="button" className="cl-btn cl-btn-ghost" onClick={() => setConfirmReedit(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="cl-btn cl-btn-secondary" onClick={() => setConfirmReedit(true)}>
                  <ListChecks className="h-4 w-4" aria-hidden="true" /> Edit content again
                </button>
              )}
              <button type="button" className="cl-btn cl-btn-ghost" onClick={startOver}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over
              </button>
            </div>
          </section>

          <CvSuggestions document={suggestions.document} result={suggestions.result} decisions={decisions} disabled={busy}
            edits={edits} onEditChange={(id, text) => setEdits((prev) => {
              const next = { ...prev };
              if (text === null) delete next[id]; else next[id] = text;
              return next;
            })}
            onDecide={(item, d) => setDecisions((prev) => decide(prev, item, d))}
            onUndo={(id) => setDecisions((prev) => undecide(prev, id))} />

          <section className="cl-card p-6 sm:p-8" aria-labelledby="cv-final-title">
            <StepHeading id="cv-final-title" icon={FileCheck2} title="Your updated CV content"
              text="Your decisions applied. Lines you haven't decided on keep your original wording." />
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="How to show your updated content">
              {([["updated", "Updated CV"], ["compare", "Compare before and after"]] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={finalView === key} onClick={() => setFinalView(key)}
                  className={`cl-btn px-3 py-1.5 text-xs ${finalView === key ? "cl-btn-primary" : "cl-btn-secondary"}`}>
                  {label}
                </button>
              ))}
            </div>
            {progress.placeholdersLeft > 0 && (
              <p className="mt-4 flex items-start gap-2 rounded-control border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {progress.placeholdersLeft} highlighted detail{progress.placeholdersLeft === 1 ? " still needs" : "s still need"} your real value. Use Edit to fill {progress.placeholdersLeft === 1 ? "it" : "them"} in or remove {progress.placeholdersLeft === 1 ? "it" : "them"}.
              </p>
            )}
            {finalView === "compare" && <CvCompare before={suggestions.document} after={finalDocument} />}
            {finalView === "updated" && <div className="mt-4 space-y-5" data-testid="cv-final-content">
              {finalDocument.sections.map((s) => (
                <div key={s.id}>
                  <h3 className="border-b border-line pb-1 text-sm font-bold uppercase tracking-wide text-ink">{s.heading || SECTION_LABELS[s.kind]}</h3>
                  {s.entries.map((e) => (
                    <div key={e.id} className="mt-2.5">
                      {(e.title || e.organization || e.dates || e.location) && (
                        <p className="text-sm text-ink">
                          <span className="font-semibold">{[e.title, e.organization].filter(Boolean).join(" — ")}</span>
                          {(e.dates || e.location) && <span className="text-ink-muted">{(e.title || e.organization) ? " · " : ""}{[e.dates, e.location].filter(Boolean).join(" · ")}</span>}
                        </p>
                      )}
                      {s.kind === "summary" ? (
                        <p className="mt-1 text-sm leading-relaxed text-ink">{e.lines.map((l, i) => <React.Fragment key={l.id}>{i ? " " : ""}<WithPlaceholders text={l.text} /></React.Fragment>)}</p>
                      ) : s.kind === "skills" ? (
                        <p className="mt-1 text-sm text-ink">{e.lines.map((l) => l.text).join(", ")}</p>
                      ) : (
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink">
                          {e.lines.map((l) => <li key={l.id}><WithPlaceholders text={l.text} /></li>)}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" className="cl-btn cl-btn-secondary" onClick={() => void copyText(finalDocument)}>
                <ClipboardCopy className="h-4 w-4" aria-hidden="true" /> Copy as text
              </button>
              <span className="text-xs text-ink-muted" aria-live="polite">
                {copied === "ok" ? "Copied to your clipboard." : copied === "failed" ? "Copying isn't available in this browser. Please select the text instead." : ""}
              </span>
            </div>
            <p className="mt-4 text-xs text-ink-muted">Your name and contact details aren't part of this content. Add them below for your PDF.</p>
          </section>

          {lockedNote}
          <CvPdfPanel document={finalDocument} contact={contact} onContactChange={setContact} undecided={progress.total - progress.reviewed} />
        </>
      )}

      {onAnalyze && step === 1 && !analysis && (
        <p className="text-sm text-ink-muted">
          Want a score and feedback first?{" "}
          <button type="button" className="font-semibold text-primary-strong underline" onClick={onAnalyze}>Analyze your CV</button>
        </p>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Suggestions are generated by AI and can be wrong. Only use wording that is true for you.
      </p>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </div>
  );
}
