import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageInfo, Rotation } from '../types';
import { normalizeRotation } from './geometry';

const METADATA_WORKERS = 6;

export type MetadataProgress = (loaded: number, total: number) => void;

/**
 * Reads every page's unrotated CropBox dimensions and intrinsic `/Rotate`.
 * Running a small worker pool keeps metadata loading responsive for large PDFs.
 */
export async function loadPageMetadata(
  pdf: PDFDocumentProxy,
  onProgress?: MetadataProgress,
  isCancelled: () => boolean = () => false,
): Promise<PageInfo[]> {
  const total = pdf.numPages;
  const result: PageInfo[] = new Array<PageInfo>(total);
  let nextPage = 1;
  let completed = 0;

  const worker = async (): Promise<void> => {
    while (!isCancelled()) {
      const pageNumber = nextPage;
      nextPage += 1;
      if (pageNumber > total) return;

      const page = await pdf.getPage(pageNumber);
      if (isCancelled()) return;
      const baseViewport = page.getViewport({ scale: 1, rotation: 0 });
      const intrinsicRotation: Rotation = normalizeRotation(page.rotate);
      const viewport = page.getViewport({ scale: 1, rotation: intrinsicRotation });
      result[pageNumber - 1] = {
        pageNumber,
        baseWidth: baseViewport.width,
        baseHeight: baseViewport.height,
        intrinsicRotation,
        viewWidth: viewport.width,
        viewHeight: viewport.height,
      };
      completed += 1;
      onProgress?.(completed, total);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(METADATA_WORKERS, total) }, () => worker()),
  );
  if (isCancelled()) throw new DOMException('Metadata loading cancelled', 'AbortError');
  return result;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return fallback;
}

/** Maps PDF.js/pdf-lib exceptions to concise, actionable reader messages. */
export function describePdfError(error: unknown): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const message = getErrorMessage(error, '');
  const combined = `${name} ${message}`.toLowerCase();

  if (combined.includes('password') || combined.includes('encrypted')) {
    return 'This PDF is password-protected. Remove its password, then open it again.';
  }
  if (combined.includes('invalidpdf') || combined.includes('invalid pdf')) {
    return 'This file is damaged or isn’t a valid PDF. The document could not be opened.';
  }
  if (combined.includes('missingpdf')) {
    return 'The PDF could not be read. Check that the file is still available, then try again.';
  }
  if (combined.includes('worker')) {
    return 'The PDF rendering engine could not start. Reload the page and try again.';
  }
  return message.trim()
    ? `The PDF could not be opened: ${message}`
    : 'The PDF could not be opened. It may be damaged or unsupported.';
}
