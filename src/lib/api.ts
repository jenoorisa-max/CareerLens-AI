// Safe JSON POST helper for the browser. It never throws: every outcome is
// returned as a result object, including network failures, client timeouts
// and non-JSON responses such as a platform HTML error page.

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  /** `code` / `detail`: optional machine-readable extras some endpoints send (CV Analyzer). */
  | { ok: false; status: number; message: string; code?: string; detail?: string };

/**
 * The server always answers within its 75s Gemini budget, so this only stops
 * an endless spinner if something between the browser and the server hangs.
 */
export const CLIENT_TIMEOUT_MS = 95_000;

/**
 * Used only when no usable server message arrives (e.g. a platform HTML error
 * page). Same wording as the server (src/server/gemini.ts USER_MESSAGES). A
 * 429 without the server's JSON cannot tell a per-minute limit from the daily
 * quota, so it gets the neutral quota message rather than a guess.
 */
export const CLIENT_MESSAGES = {
  network: "Could not reach CareerLens AI. Please check your connection and try again.",
  tooLarge: "Your details are too long to process. Please shorten them and try again.",
  quotaUnknown: "Our free AI capacity is under heavy demand right now. Please try again later.",
  temporary: "Something went wrong while processing your request. Please try again shortly.",
} as const;

/** CV features add the same reassurance the server adds. */
const CV_SAFE = " Your CV is safe.";

function messageForStatus(status: number, fallback: string, cv: boolean): string {
  const safe = cv ? CV_SAFE : "";
  if (status === 413) return CLIENT_MESSAGES.tooLarge;
  if (status === 429) return CLIENT_MESSAGES.quotaUnknown + safe;
  if (status >= 500) return CLIENT_MESSAGES.temporary + safe;
  return fallback;
}

export interface PostOptions {
  /** CV features: fallback messages end with "Your CV is safe." like the server's. */
  cv?: boolean;
}

function parseJSON(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * POSTs `body` as JSON and expects `{ data }` on success or `{ error }` on
 * failure (the existing CareerLens API format). `fallbackMessage` is used when
 * a failed response carries no usable error text. `status` is 0 when no HTTP
 * response was received (network failure or client timeout).
 */
export async function postJSON<T>(
  url: string,
  body: unknown,
  fallbackMessage: string,
  options: PostOptions = {}
): Promise<ApiResult<T>> {
  const cv = options.cv === true;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLIENT_TIMEOUT_MS);

  try {
    let response: Response;
    let text: string;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      text = await response.text();
    } catch {
      return { ok: false, status: 0, message: timedOut ? CLIENT_MESSAGES.temporary + (cv ? CV_SAFE : "") : CLIENT_MESSAGES.network };
    }

    const payload = parseJSON(text);
    const record =
      payload !== null && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as { data?: unknown; error?: unknown; code?: unknown; detail?: unknown })
        : null;

    if (response.ok && record && record.data !== undefined && record.data !== null) {
      return { ok: true, status: response.status, data: record.data as T };
    }

    const serverMessage =
      record && typeof record.error === "string" && record.error.trim()
        ? record.error.trim()
        : null;

    const code = record && typeof record.code === "string" ? record.code : undefined;
    const detail = record && typeof record.detail === "string" && record.detail.trim() ? record.detail.trim() : undefined;
    return {
      ok: false,
      status: response.status,
      message: serverMessage ?? messageForStatus(response.status, fallbackMessage, cv),
      ...(code ? { code } : {}),
      ...(detail ? { detail } : {}),
    };
  } finally {
    clearTimeout(timer);
  }
}
