// The uploaded CV, shared by the Analyze and Improve tabs of the CV workspace,
// so a student uploads once and both tools use the same file. Moved unchanged
// from CvAnalyzer.tsx (Stage 4). Privacy: memory only, never persisted.
import { useEffect, useMemo, useRef, useState } from "react";
import type { CvUpload } from "./CvUploadPanel";
import { checkSelection, detectKind, moveItem, type CandidateFile } from "./lib/files";
import { blobToBase64, prepareImage } from "./lib/images";
import { extractDocxText } from "./lib/docx";
import { redactContactDetails, type RedactionResult } from "./lib/redaction";
import type { PreparedCv } from "./lib/request";
import { CV_LIMITS } from "../../shared/cvLimits";

const PAGE_BUDGET_BYTES = Math.floor(CV_LIMITS.maxTotalFileBytes / CV_LIMITS.maxImages);
let pageCounter = 0;

export interface CvUploadState {
  upload: CvUpload | null;
  processing: boolean;
  error: string | null;
  redact: boolean;
  redaction: RedactionResult | null;
  /** What would be sent: the (optionally redacted) DOCX text, the PDF or the page images. */
  prepared: PreparedCv | null;
  handleFiles(files: File[]): Promise<void>;
  removePage(index: number): void;
  movePage(from: number, to: number): void;
  clear(): void;
  setRedact(value: boolean): void;
}

export function useCvUpload(): CvUploadState {
  const [upload, setUpload] = useState<CvUpload | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redact, setRedact] = useState(true);

  // Object URLs (PDF preview, image thumbnails) are released when replaced or on unmount.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const releaseUrls = (keep: string[] = []) => {
    urls.current.filter((u) => !keep.includes(u)).forEach((u) => URL.revokeObjectURL(u));
    urls.current = urls.current.filter((u) => keep.includes(u));
  };

  const redaction = useMemo(
    () => (upload?.kind === "docx" && redact ? redactContactDetails(upload.text) : null),
    [upload, redact]
  );

  const prepared = useMemo<PreparedCv | null>(() => (!upload
    ? null
    : upload.kind === "docx"
      ? { kind: "text", text: redaction ? redaction.text : upload.text }
      : upload.kind === "pdf"
        ? { kind: "pdf", data: upload.data, bytes: upload.bytes }
        : { kind: "images", pages: upload.pages.map((p) => ({ data: p.image.data, mimeType: p.image.mimeType, bytes: p.image.bytes })) }),
  [upload, redaction]);

  async function handleFiles(files: File[]) {
    if (processing || files.length === 0) return;
    setError(null);
    const candidates: CandidateFile[] = await Promise.all(
      files.map(async (f) => ({ name: f.name, size: f.size, kind: detectKind(f.name, new Uint8Array(await f.slice(0, 16).arrayBuffer())) }))
    );
    const current = upload ? { kind: upload.kind === "images" ? ("image" as const) : upload.kind, count: upload.kind === "images" ? upload.pages.length : 1 } : null;
    const problem = checkSelection(candidates, current);
    if (problem) return setError(problem);

    const kind = candidates[0].kind;
    setProcessing(true);
    try {
      if (kind === "pdf") {
        const file = files[0];
        const previewUrl = URL.createObjectURL(file);
        releaseUrls();
        urls.current.push(previewUrl);
        setUpload({ kind: "pdf", name: file.name, bytes: file.size, data: await blobToBase64(file), previewUrl });
      } else if (kind === "docx") {
        const file = files[0];
        let text = "";
        try {
          text = (await extractDocxText(await file.arrayBuffer())).text;
        } catch {
          return setError("This DOCX file could not be read. Please check the file, or save it as a PDF and try again.");
        }
        if (text.replace(/\s/g, "").length < CV_LIMITS.minTextChars) {
          return setError("We couldn't find enough text in this DOCX file. If your CV is mostly images, upload it as a PDF or as page images instead.");
        }
        releaseUrls();
        setUpload({ kind: "docx", name: file.name, bytes: file.size, text });
      } else {
        const pages: Array<{ id: string; name: string; image: Awaited<ReturnType<typeof prepareImage>> }> = [];
        for (const file of files) {
          try {
            const image = await prepareImage(file, PAGE_BUDGET_BYTES);
            urls.current.push(image.previewUrl);
            pages.push({ id: `page-${++pageCounter}`, name: file.name, image });
          } catch {
            return setError(`"${file.name}" could not be opened as an image. Please check the file and try again.`);
          }
        }
        setUpload((prev) => {
          const kept = prev?.kind === "images" ? prev.pages : [];
          if (prev && prev.kind !== "images") releaseUrls(pages.map((p) => p.image.previewUrl));
          return { kind: "images", pages: [...kept, ...pages] };
        });
      }
    } finally {
      setProcessing(false);
    }
  }

  return {
    upload,
    processing,
    error,
    redact,
    redaction,
    prepared,
    handleFiles,
    removePage: (i) => setUpload((prev) => {
      if (prev?.kind !== "images") return prev;
      const removed = prev.pages[i];
      if (removed) { URL.revokeObjectURL(removed.image.previewUrl); urls.current = urls.current.filter((u) => u !== removed.image.previewUrl); }
      const pages = prev.pages.filter((_, j) => j !== i);
      return pages.length ? { kind: "images", pages } : null;
    }),
    movePage: (from, to) => setUpload((prev) => (prev?.kind === "images" ? { kind: "images", pages: moveItem(prev.pages, from, to) } : prev)),
    clear: () => {
      releaseUrls();
      setUpload(null);
      setError(null);
    },
    setRedact,
  };
}

/** A short description of the uploaded CV, e.g. "my-cv.pdf" or "3 page images". */
export function describeUpload(upload: CvUpload): string {
  if (upload.kind === "images") return `${upload.pages.length} page image${upload.pages.length === 1 ? "" : "s"}`;
  return upload.name;
}
