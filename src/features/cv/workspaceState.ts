// State shared by the CV workspace tabs (Analyze, Improve): the uploaded CV,
// its latest analysis and the optional job description. Memory only: never
// written to localStorage, sessionStorage or the saved app session.
import { useState } from "react";
import { useCvUpload, type CvUploadState } from "./useCvUpload";
import type { CvUpload } from "./CvUploadPanel";
import type { CvAnalysis } from "../../types/cv";
import type { ApiResult } from "../../lib/api";

/** The shared coordinator's runShared(): global cooldown + duplicate protection. */
export type RunShared = <T>(key: string, send: () => Promise<ApiResult<T>>) => Promise<ApiResult<T>> | null;

export interface AnalysisRecord {
  result: CvAnalysis;
  /** The upload that was analysed (identity), so hints are only reused for the same CV. */
  upload: CvUpload | null;
}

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
}

export function useCvWorkspaceState(): CvWorkspaceState {
  const cv = useCvUpload();
  const [analysis, setAnalysis] = useState<AnalysisRecord | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [dailyQuotaReached, setDailyQuotaReached] = useState(false);
  return { cv, analysis, setAnalysis, jobDescription, setJobDescription, dailyQuotaReached, setDailyQuotaReached };
}
