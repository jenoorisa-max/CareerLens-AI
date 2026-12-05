import React, { Component, Suspense, lazy, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, Loader2, RefreshCw, RotateCw } from "lucide-react";
import type { RunShared } from "./workspaceState";

interface CvWorkspaceProps {
  runShared: RunShared;
  cooldownSeconds: number;
  pageOpen?: boolean;
}

/** Shown while the CV Workspace code downloads (first visit to the CV page only). */
export function CvWorkspaceLoading() {
  return (
    <section role="status" aria-live="polite" className="cl-card p-6 sm:p-8" data-testid="cv-workspace-loading">
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">Loading CV Workspace…</p>
      </div>
      <div className="cl-loading-bar mt-4" aria-hidden="true" />
    </section>
  );
}

/** Shown if the CV Workspace code can't be downloaded (for example, the connection dropped). */
export function CvWorkspaceLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <section role="alert" className="cl-card flex flex-col gap-4 border-red-200 p-5 sm:flex-row sm:items-center sm:justify-between" data-testid="cv-workspace-error">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-ink">The CV Workspace couldn't be loaded</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Please check your internet connection and try again. Any CV work saved in this tab is kept.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" className="cl-btn cl-btn-primary" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
        </button>
        <button type="button" className="cl-btn cl-btn-secondary" onClick={() => window.location.reload()}>
          <RotateCw className="h-4 w-4" aria-hidden="true" /> Reload page
        </button>
      </div>
    </section>
  );
}

/** Catches a failed download of the CV Workspace code and offers a retry. */
class LoadBoundary extends Component<{ onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <CvWorkspaceLoadError onRetry={this.props.onRetry} /> : this.props.children;
  }
}

/**
 * The CV Workspace, downloaded only when the CV page is first opened, so its
 * code is not part of the app's initial download. Same props and behaviour as
 * CvWorkspace. A failed download shows a recoverable error: "Try again" starts
 * a fresh download (React keeps a failed lazy import, so each attempt gets its
 * own), and "Reload page" is always available.
 */
export default function LazyCvWorkspace(props: CvWorkspaceProps) {
  const [attempt, setAttempt] = useState(0);
  const Workspace = useMemo(() => lazy(() => import("./CvWorkspace")), [attempt]);
  return (
    <LoadBoundary key={attempt} onRetry={() => setAttempt((n) => n + 1)}>
      <Suspense fallback={<CvWorkspaceLoading />}>
        <Workspace {...props} />
      </Suspense>
    </LoadBoundary>
  );
}
