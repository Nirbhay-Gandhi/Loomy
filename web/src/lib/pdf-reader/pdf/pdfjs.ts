/* ============================================================
   pdfjs.ts — pdfjs-dist configuration for the PDF reader.
   Ported from the open-pdf-reader package.
   ============================================================ */

// Use the local worker (bundled by vite-plugin-static-copy in the original)
// For Loomy, we'll use the CDN worker URL
const WORKER_SRC = `https://unpkg.com/pdfjs-dist@${'6.5.438'}/build/pdf.worker.min.mjs`;

export const PDF_DOCUMENT_OPTIONS = {
  useSystemFonts: true,
  standardFontDataUrl: 'https://unpkg.com/pdfjs-dist@6.5.438/standard_fonts/',
  cMapUrl: 'https://unpkg.com/pdfjs-dist@6.5.438/cmaps/',
  cMapPacked: true,
  disableFontFace: false,
  disableCreateObjectURL: false,
  verbosity: 0,
} as const;

// Configure the worker
if (typeof window !== 'undefined') {
  const gwo = window as unknown as { __pdfjsWorkerConfigured?: boolean };
  if (!gwo.__pdfjsWorkerConfigured) {
    // @ts-expect-error - setting global worker options
    window.pdfjsDistGlobalWorkerOptions = { workerSrc: WORKER_SRC };
    gwo.__pdfjsWorkerConfigured = true;
  }
}