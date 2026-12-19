export type FileValidationResult = { ok: true } | { ok: false; message: string };

/**
 * PDF headers may legally appear within the first 1024 bytes (for example after
 * a UTF-8 BOM or a small wrapper). Looking for the signature there avoids
 * trusting a misleading filename or MIME type without rejecting valid PDFs.
 */
export async function validatePdfFile(file: File): Promise<FileValidationResult> {
  if (file.size === 0) {
    return {
      ok: false,
      message: `“${file.name}” is empty. Choose a PDF file that contains a document.`,
    };
  }
  try {
    const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    const signature = new TextDecoder('latin1').decode(head);
    if (!signature.includes('%PDF-')) {
      return {
        ok: false,
        message: `“${file.name}” isn’t a PDF. Choose a file with PDF content, not an image, document, or renamed file.`,
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: `“${file.name}” couldn’t be read. Check that the file is available and try again.`,
    };
  }
}

export function stripPdfExtension(name: string): string {
  return name.replace(/\.pdf$/i, '').trim() || 'document';
}

export function makeExportFilename(
  originalName: string,
  hasAnnotations: boolean,
  hasRotation: boolean,
): string {
  const base = stripPdfExtension(originalName);
  if (hasAnnotations) return `${base}-annotated.pdf`;
  if (hasRotation) return `${base}-rotated.pdf`;
  return `${base}.pdf`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
