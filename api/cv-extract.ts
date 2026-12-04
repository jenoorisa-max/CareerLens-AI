import { CV_LIMITS } from "../src/shared/cvLimits.ts";
import { handleCvExtract } from "../src/server/cv/extract.ts";

// Vercel serverless function: POST /api/cv-extract (CV Improver step 1).
// All logic lives in src/server/cv/ (shared with server.ts). Same request
// limit as /api/cv-analyze, because it receives the same uploaded files.
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (Number(req.headers?.["content-length"] ?? 0) > CV_LIMITS.maxRequestBytes) {
    return res.status(413).json({ error: "Request body is too large." });
  }

  let body: unknown;
  try {
    body = req.body; // Vercel parses JSON lazily and throws on malformed JSON
  } catch {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  const result = await handleCvExtract(body);
  return res.status(result.status).json(result.body);
}
