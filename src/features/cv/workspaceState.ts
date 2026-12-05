// State shared by the CV workspace tabs (Analyze, Improve): the uploaded CV,
// its latest analysis and the optional job description.
//
// Persistence (only for the CV Workspace page, `persist: true`): text-based CV
// work is kept in this browser tab through src/features/cv/cvSession.ts, so a
// refresh or interruption doesn't lose it. The original file is never saved:
// after a refresh only its description remains (`restoredSource`), and
// anything that needs the file asks for it to be uploaded again. Restoring
// never sends a request. The daily-limit lock stays in memory only.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCvUpload, describeUpload, type CvUploadState } from "./useCvUpload";
import type { CvUpload } from "./CvUploadPanel";
import type { CvAnalysis } from "../../types/cv";
import type { ApiResult } from "../../lib/api";
import {
  clearCvSession, loadCvSession, saveCvSession, uploadIdOf,
  type CvTab, type SavedCv, type SavedImprover, type SavedSource, type SaveOutcome,
} from "./cvSession";

/** The shared coordinator's runShared(): global cooldown + duplicate protection. */
export type RunShared = <T>(key: string, send: () => Promise<ApiResult<T>>) => Promise<ApiResult<T>> | null;

export interface AnalysisRecord {
  result: CvAnalysis;
  /** Random id of the upload that was analysed, so hints are only reused for the same CV. */
  uploadId: string | null;
}

export interface CvWorkspaceUi {
  tab: CvTab;
  improveOpened: boolean;
  pageOpen: boolean;
}

/** Delay before CV work is written (it is also written at once when the tab is hidden or left). */
export const CV_SAVE_DELAY_MS = 300;

export interface CvWorkspaceState {
  cv: CvUploadState;
  analysis: AnalysisRecord | null;
  setAnalysis(value: AnalysisRecord | null): void;
  jobDescription: string;
  setJobDescription(value: string): void;
  /**
   * Set when Gemini's free DAILY quota is used up. CV Improver requests stay
   * disabled for the rest of this workspace session (memory only: a page
   * reload starts a new session, and nothing is stored in the browser).
   */
  dailyQuotaReached: boolean;
  setDailyQuotaReached(value: boolean): void;
  /** Id of the CV in use: the uploaded file's, or after a refresh the earlier file's (its contents are not kept). */
  sourceId?: string | null;
  /** After a refresh: the earlier file's description. Actions that need the file ask for it again. */
  restoredSource?: SavedSource | null;
  /** The CV work restored when the page opened (null once cleared). */
  restored?: SavedCv | null;
  /** The Improve tab's work, reported for saving. */
  reportImprover?(state: SavedImprover): void;
  /** Which tab is open and whether the CV page is showing, reported for saving. */
  reportUi?(ui: CvWorkspaceUi): void;
  /** Saving skipped: "too-large" (size guard) or "failed" (storage full or blocked). */
  saveProblem?: Exclude<SaveOutcome, "saved" | "cleared"> | null;
  /** Clear CV data: removes the CV work from this tab and from the screen. */
  clearAll?(): void;
  /** Changes on clearAll(), so a request that was running can't bring cleared work back. */
  epoch?: { readonly current: number };
  /** True while a CV request (analyze, read or suggest) is running in either tab. */
  requestBusy?: boolean;
  /** Each tab reports whether its CV request is running (Clear CV data waits for it). */
  reportBusy?(tab: CvTab, busy: boolean): void;
}

export function useCvWorkspaceState(options: { persist?: boolean } = {}): CvWorkspaceState {
  const persist = options.persist === true;
  const [restored, setRestored] = useState<SavedCv | null>(() => (persist ? loadCvSession() : null));
  const upload = useCvUpload();
  const [analysis, setAnalysis] = useState<AnalysisRecord | null>(() => restored?.analysis ?? null);
  const [jobDescription, setJobDescription] = useState(() => restored?.jobDescription ?? "");
  const [dailyQuotaReached, setDailyQuotaReached] = useState(false);
  const [restoredSource, setRestoredSource] = useState<SavedSource | null>(() => restored?.source ?? null);
  const [saveProblem, setSaveProblem] = useState<CvWorkspaceState["saveProblem"]>(null);
  const epoch = useRef(0);
  // A request still running for the cleared CV could otherwise hand its result
  // to a request for a new CV (the shared coordinator reuses a running request
  // with the same key), so Clear CV data is disabled while one runs.
  const [busy, setBusy] = useState<Record<CvTab, boolean>>({ analyze: false, improve: false });
  const reportBusy = useCallback((tab: CvTab, value: boolean) => {
    setBusy((b) => (b[tab] === value ? b : { ...b, [tab]: value }));
  }, []);

  // A new upload replaces the earlier file's description.
  useEffect(() => { if (upload.upload) setRestoredSource(null); }, [upload.upload]);

  const source: SavedSource | null = upload.upload ? describeSource(upload.upload) : restoredSource;
  const sourceId = source?.id ?? null;

  // Removing the CV also forgets the earlier file's description.
  const cv = useMemo<CvUploadState>(() => ({ ...upload, clear: () => { upload.clear(); setRestoredSource(null); } }), [upload]);

  // ------------------------------------------------------------ saving
  const latest = useRef<SavedCv>({
    tab: restored?.tab ?? "analyze", improveOpened: restored?.improveOpened ?? false, pageOpen: restored?.pageOpen ?? false,
    jobDescription, source, analysis, improver: restored?.improver ?? null,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!persist) return;
    const outcome = saveCvSession(latest.current);
    setSaveProblem(outcome === "too-large" || outcome === "failed" ? outcome : null);
  }, [persist]);

  const schedule = useCallback(() => {
    if (!persist) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, CV_SAVE_DELAY_MS);
  }, [persist, flush]);

  useEffect(() => {
    latest.current = { ...latest.current, jobDescription, source, analysis };
    schedule();
    // `source` is derived from these two.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobDescription, analysis, upload.upload, restoredSource, schedule]);

  // Written at once when the tab is hidden (phone call, app switch, screen
  // lock) or the page is left, and when the workspace unmounts.
  useEffect(() => {
    if (!persist) return;
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      if (timer.current) flush();
    };
  }, [persist, flush]);

  const reportImprover = useCallback((state: SavedImprover) => {
    latest.current = { ...latest.current, improver: state };
    schedule();
  }, [schedule]);

  const reportUi = useCallback((ui: CvWorkspaceUi) => {
    latest.current = { ...latest.current, ...ui };
    schedule();
  }, [schedule]);

  const clearAll = useCallback(() => {
    epoch.current += 1;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    upload.clear();
    setRestoredSource(null);
    setAnalysis(null);
    setJobDescription("");
    setRestored(null);
    latest.current = { tab: "analyze", improveOpened: false, pageOpen: latest.current.pageOpen, jobDescription: "", source: null, analysis: null, improver: null };
    clearCvSession();
    setSaveProblem(null);
  }, [upload]);

  return {
    cv, analysis, setAnalysis, jobDescription, setJobDescription, dailyQuotaReached, setDailyQuotaReached,
    sourceId, restoredSource: upload.upload ? null : restoredSource, restored, reportImprover, reportUi, saveProblem, clearAll, epoch,
    requestBusy: busy.analyze || busy.improve, reportBusy,
  };
}

/** What is kept about an uploaded file: its random id, kind and name (never its contents). */
function describeSource(upload: CvUpload): SavedSource {
  return { id: uploadIdOf(upload), kind: upload.kind, name: describeUpload(upload) };
}
