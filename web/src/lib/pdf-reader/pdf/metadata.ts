/* ============================================================
   metadata.ts — PDF page metadata loading.
   Ported from the open-pdf-reader package.
   ============================================================ */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ReaderPageInfo } from '../../../types';
import { normalizeRotation } from './geometry';

/** Error with a user-facing message. */
export class PdfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfError';
  }
}

export function describePdfError(error: unknown): string {
  if (error instanceof PdfError) return error.message;
  if (error instanceof Error) return error.message;
  return 'An unknown error occurred while loading the PDF';
}

export function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof PdfError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

/** Load metadata for all pages (dimensions, rotation). */
export async function loadPageMetadata(
  pdf: PDFDocumentProxy,
  onProgress: (loaded: number, total: number) => void,
  shouldAbort: () => boolean,
): Promise<ReaderPageInfo[]> {
  const total = pdf.numPages;
  const pages: ReaderPageInfo[] = [];

  for (let i = 1; i <= total; i++) {
    if (shouldAbort()) throw new DOMException('Aborted', 'AbortError');
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const rotation = normalizeRotation(page.rotate || 0);
    pages.push({
      pageNumber: i,
      baseWidth: viewport.width,
      baseHeight: viewport.height,
      intrinsicRotation: rotation,
      viewWidth: viewport.width,
      viewHeight: viewport.height,
    });
    onProgress(i, total);
  }
  return pages;
}