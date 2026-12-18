import { handleInterview } from "../src/server/interview/handlers.ts";

// Vercel serverless function: POST /api/interview (Interview Preparation:
// Test Yourself: practice questions, then one evaluation of all the answers;
// Get Suggestions: one interview guide). All logic lives in
// src/server/interview/ (shared with server.ts). Text only, so the same 1 MB
// request limit as the other text endpoints (matching the local Express server).
const MAX_BODY_BYTES = 1024 * 1024;

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (Number(req.headers?.["content-length"] ?? 0) > MAX_BODY_BYTES) {
    return res.status(413).json({ error: "Request body is too large." });
  }

  let body: unknown;
  try {
    body = req.body; // Vercel parses JSON lazily and throws on malformed JSON
  } catch {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  const result = await handleInterview(body);
  return res.status(result.status).json(result.body);
}
