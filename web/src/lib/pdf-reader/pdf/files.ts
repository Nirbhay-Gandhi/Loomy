/* ============================================================
   files.ts — PDF file utilities.
   Ported from the open-pdf-reader package.
   ============================================================ */

/** Validate a PDF file (size, type). */
export async function validatePdfFile(file: File): Promise<{ ok: boolean; message?: string }> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return { ok: false, message: 'Please select a PDF file' };
  }
  if (file.size > 100 * 1024 * 1024) { // 100 MB limit
    return { ok: false, message: 'File too large (max 100 MB)' };
  }
  return { ok: true };
}

/** Generate an export filename with annotations/rotation suffix. */
export function makeExportFilename(
  originalName: string,
  hasAnnotations: boolean,
  hasRotation: boolean,
): string {
  const base = originalName.replace(/\.pdf$/i, '');
  const parts: string[] = [];
  if (hasAnnotations) parts.push('annotated');
  if (hasRotation) parts.push('rotated');
  const suffix = parts.length ? `-${parts.join('-')}` : '';
  return `${base}${suffix}.pdf`;
}

/** Convert base64 string to File object. */
export function base64ToFile(base64: string, filename: string, mimeType: string): File {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new File([bytes], filename, { type: mimeType });
}

/** Convert File object to base64 string. */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // strip data: prefix
      const base64 = result.split(',')[1] ?? result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}