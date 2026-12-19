import { pdfjs } from 'react-pdf';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Vite fingerprints and emits this asset, and the URL respects the deployed
// base path. The worker version always matches react-pdf's pdfjs-dist version.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function assetDirectory(folder: string): string {
  const base =
    typeof window === 'undefined'
      ? new URL('http://localhost/')
      : new URL(import.meta.env.BASE_URL || '/', window.location.href);
  return new URL(`pdfjs/${folder}/`, base).href;
}

/**
 * Static PDF.js resources copied by vite-plugin-static-copy. A single stable
 * object avoids reloading the document when React renders.
 */
export const PDF_DOCUMENT_OPTIONS = {
  cMapUrl: assetDirectory('cmaps'),
  cMapPacked: true,
  standardFontDataUrl: assetDirectory('standard_fonts'),
  wasmUrl: assetDirectory('wasm'),
  iccUrl: assetDirectory('iccs'),
};

export { pdfjs };
