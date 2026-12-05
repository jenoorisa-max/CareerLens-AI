// The one piece of CV persistence the app needs before the CV Workspace code
// has loaded: was the CV page open when this tab was last saved? Kept tiny and
// free of CV imports, so App.tsx can use it without loading the CV Workspace
// (which is downloaded only when the CV page is opened: LazyCvWorkspace.tsx).
// sessionStorage only; read-only here. Full validation, saving and clearing
// live in cvSession.ts.

/** The CV Workspace's sessionStorage key (text-based work only, never the file). */
export const CV_SESSION_KEY = "careerlens:cv:v1";

/** After a refresh with no Career Finder session: was the CV page open? */
export function cvPageWasOpen(): boolean {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(CV_SESSION_KEY) ?? "null");
    return raw !== null && typeof raw === "object" && (raw as { version?: unknown }).version === 1 && (raw as { pageOpen?: unknown }).pageOpen === true;
  } catch {
    return false; // corrupt data or storage unavailable (cvSession.ts removes invalid data when the page opens)
  }
}
