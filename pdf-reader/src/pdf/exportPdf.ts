import fontkit from '@pdf-lib/fontkit';
import {
  EncryptedPDFError,
  LineCapStyle,
  LineJoinStyle,
  PDFDocument,
  appendBezierCurve,
  degrees,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import fontUrl from '../assets/fonts/DejaVuSans.ttf?url';
import {
  HIGHLIGHT_OPACITY,
  TEXT_BASELINE_RATIO,
  TEXT_LINE_HEIGHT,
} from '../annotations/constants';
import { buildSmoothCurve } from '../annotations/curve';
import { orderAnnotationsForRender } from '../annotations/order';
import type {
  Annotation,
  NormalizedPoint,
  PageInfo,
  Rotation,
  TextAnnotation,
} from '../types';
import {
  baseToDisplay,
  displayToBase,
  getRotatedDimensions,
  normalizeRotation,
} from './geometry';

export class ExportError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ExportError';
  }
}

export class UnsupportedTextError extends ExportError {
  readonly characters: string[];
  readonly pages: number[];

  constructor(characters: string[], pages: number[]) {
    const pageList = pages.join(', ');
    const glyphList = characters
      .map((character) => {
        const codePoint = character.codePointAt(0) ?? 0;
        return `“${character}” (U+${codePoint.toString(16).toUpperCase().padStart(4, '0')})`;
      })
      .join(', ');
    super(
      `Some annotation text can’t be exported safely: ${glyphList} on page${pages.length > 1 ? 's' : ''} ${pageList}. ` +
        'The bundled export font supports Latin, Greek, Cyrillic, and common punctuation/symbols, but not emoji, CJK, or complex scripts. ' +
        'Replace or remove these characters and try again. Nothing was downloaded.',
    );
    this.name = 'UnsupportedTextError';
    this.characters = characters;
    this.pages = pages;
  }
}

export const SUPPORTED_FONT_DESCRIPTION =
  'DejaVu Sans (Latin, Greek, Cyrillic, and common punctuation/symbols)';

let bundledFontPromise: Promise<Uint8Array> | null = null;

/** Loads the bundled export font once; callers can inject bytes in tests. */
export function loadBundledFontBytes(): Promise<Uint8Array> {
  if (!bundledFontPromise) {
    bundledFontPromise = fetch(fontUrl)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Font request failed (${response.status})`);
        return new Uint8Array(await response.arrayBuffer());
      })
      .catch((error: unknown) => {
        bundledFontPromise = null;
        throw new ExportError(
          'The bundled PDF export font could not be loaded. Rebuild the app or reload the page, then try again.',
          { cause: error },
        );
      });
  }
  return bundledFontPromise;
}

/** Replaces characters that PDF text drawing treats as line breaks or spacing. */
export function normalizeAnnotationText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').normalize('NFC');
}

const SAFE_EXPORT_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0020, 0x024f], // Basic Latin, Latin-1, Latin Extended-A/B
  [0x0370, 0x03ff], // Greek and Coptic
  [0x0400, 0x052f], // Cyrillic and Cyrillic Supplement
  [0x1e00, 0x1eff], // Latin Extended Additional (precomposed)
  [0x2010, 0x2027], // General punctuation: dashes, quotes, ellipsis
  [0x2030, 0x205e], // Per mille, primes, brackets, etc.
  [0x20ac, 0x20ac], // Euro sign
  [0x2122, 0x2122], // Trade mark sign
  [0x2190, 0x2193], // Four simple arrows
  [0x2212, 0x2212], // Minus sign
  [0x2260, 0x2260], // Not equal
  [0x2264, 0x2265], // Less/greater than or equal
];

/**
 * Text is limited to scripts that pdf-lib can draw glyph-by-glyph without
 * shaping. This is deliberately conservative so export never replaces or
 * misplaces characters silently. `getCharacterSet` checks the actual font too.
 */
export function isExportSafeCodePoint(codePoint: number): boolean {
  return SAFE_EXPORT_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

function collectUnsupportedCharacters(
  annotations: Annotation[],
  font: PDFFont,
): UnsupportedTextError | null {
  const characterSet = new Set(font.getCharacterSet());
  const unsupported = new Map<string, { pages: Set<number> }>();
  for (const annotation of annotations) {
    if (annotation.kind !== 'text') continue;
    const text = normalizeAnnotationText(annotation.text);
    for (const character of Array.from(text)) {
      if (character === '\n') continue;
      const codePoint = character.codePointAt(0) ?? 0;
      if (isExportSafeCodePoint(codePoint) && characterSet.has(codePoint)) continue;
      const entry = unsupported.get(character) ?? { pages: new Set<number>() };
      entry.pages.add(annotation.pageNumber);
      unsupported.set(character, entry);
    }
  }
  if (unsupported.size === 0) return null;
  const pages = new Set<number>();
  for (const entry of unsupported.values()) {
    for (const page of entry.pages) pages.add(page);
  }
  return new UnsupportedTextError(
    [...unsupported.keys()],
    [...pages].sort((a, b) => a - b),
  );
}

export function hexToRgb(color: string): { red: number; green: number; blue: number } {
  const normalized = color.trim().replace(/^#/, '');
  const expanded =
    normalized.length === 3
      ? normalized
          .split('')
          .map((part) => part + part)
          .join('')
      : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    throw new ExportError(`The annotation color “${color}” isn't valid.`);
  }
  return {
    red: parseInt(expanded.slice(0, 2), 16) / 255,
    green: parseInt(expanded.slice(2, 4), 16) / 255,
    blue: parseInt(expanded.slice(4, 6), 16) / 255,
  };
}

function colorToRgb(color: string): ReturnType<typeof rgb> {
  const { red, green, blue } = hexToRgb(color);
  return rgb(red, green, blue);
}

interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function normalizedToPdfPoint(point: NormalizedPoint, crop: CropBox): { x: number; y: number } {
  return {
    x: crop.x + point.x * crop.width,
    y: crop.y + (1 - point.y) * crop.height,
  };
}

function drawStrokeAnnotation(
  pdfPage: PDFPage,
  annotation: Extract<Annotation, { kind: 'ink' | 'highlight' }>,
  crop: CropBox,
): void {
  const color = hexToRgb(annotation.color);
  const opacity = annotation.kind === 'highlight' ? HIGHLIGHT_OPACITY : 1;
  const curve = buildSmoothCurve(annotation.points, (point) =>
    normalizedToPdfPoint(point, crop),
  );

  const operators = [
    pushGraphicsState(),
    ...(opacity < 1
      ? [
          setGraphicsState(
            pdfPage.node.newExtGState(
              'ReaderOpacity',
              pdfPage.doc.context.obj({
                Type: 'ExtGState',
                ca: opacity,
                CA: opacity,
                BM: 'Normal',
              }),
            ),
          ),
        ]
      : []),
    setStrokingRgbColor(color.red, color.green, color.blue),
    setLineWidth(Math.max(annotation.size, 0.1)),
    setLineCap(LineCapStyle.Round),
    setLineJoin(LineJoinStyle.Round),
    moveTo(curve.start.x, curve.start.y),
    ...curve.segments.flatMap((segment) =>
      curve.isDot
        ? [lineTo(segment.end.x, segment.end.y)]
        : [
            appendBezierCurve(
              segment.c1.x,
              segment.c1.y,
              segment.c2.x,
              segment.c2.y,
              segment.end.x,
              segment.end.y,
            ),
          ],
    ),
    stroke(),
    popGraphicsState(),
  ];
  pdfPage.pushOperators(...operators);
}

/**
 * Computes the PDF-space baseline origin for a text annotation in the
 * unrotated page. PDF.js overlays draw text upright in the *rotated* page, so
 * the ink itself is counter-rotated in user space before `/Rotate` is applied.
 */
function getTextBaselineOrigin(
  annotation: TextAnnotation,
  crop: CropBox,
  finalRotation: Rotation,
): { x: number; y: number } {
  const displaySize = getRotatedDimensions(crop.width, crop.height, finalRotation);
  const displayAnchor = baseToDisplay({ x: annotation.x, y: annotation.y }, finalRotation);
  const baselineDisplay = {
    x: displayAnchor.x,
    y:
      displayAnchor.y +
      (annotation.size * TEXT_BASELINE_RATIO) / Math.max(displaySize.height, 0.01),
  };
  const baselineBase = displayToBase(baselineDisplay, finalRotation);
  return normalizedToPdfPoint(baselineBase, crop);
}

function drawTextAnnotation(
  pdfPage: PDFPage,
  annotation: TextAnnotation,
  font: PDFFont,
  crop: CropBox,
  finalRotation: Rotation,
): void {
  const text = normalizeAnnotationText(annotation.text);
  if (!text.trim()) return;
  const origin = getTextBaselineOrigin(annotation, crop, finalRotation);
  pdfPage.drawText(text, {
    x: origin.x,
    y: origin.y,
    size: annotation.size,
    font,
    color: colorToRgb(annotation.color),
    rotate: degrees(finalRotation),
    lineHeight: annotation.size * TEXT_LINE_HEIGHT,
  });
}

export interface ExportPdfOptions {
  source: ArrayBuffer | Uint8Array;
  pages: PageInfo[];
  annotations: Annotation[];
  userRotation: Rotation;
  /** Optional font bytes for deterministic tests. */
  fontBytes?: Uint8Array;
}

/**
 * Creates a real PDF with the original pages and content, plus vector ink,
 * translucent highlight strokes, embedded text, and the chosen page rotation.
 * The source document is never uploaded or mutated in place.
 */
export async function exportAnnotatedPdf(options: ExportPdfOptions): Promise<Uint8Array> {
  const { pages, annotations, userRotation } = options;
  if (pages.length === 0) {
    throw new ExportError('There are no pages to export.');
  }

  const sourceBytes =
    options.source instanceof Uint8Array ? options.source : new Uint8Array(options.source);
  let pdfDocument: PDFDocument;
  try {
    pdfDocument = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  } catch (error) {
    if (error instanceof EncryptedPDFError) {
      throw new ExportError(
        'This PDF is encrypted. Exporting password-protected PDFs isn’t supported; remove the password and try again.',
        { cause: error },
      );
    }
    throw new ExportError(
      'The original PDF could not be read for export. It may be damaged or use an unsupported encryption or compression feature.',
      { cause: error },
    );
  }

  if (pdfDocument.getPageCount() !== pages.length) {
    throw new ExportError(
      'The page count changed before export. Reopen the PDF, then try downloading again.',
    );
  }

  const textAnnotations = annotations.filter(
    (annotation): annotation is TextAnnotation => annotation.kind === 'text',
  );
  let font: PDFFont | null = null;
  if (textAnnotations.length > 0) {
    const fontBytes = options.fontBytes ?? (await loadBundledFontBytes());
    pdfDocument.registerFontkit(fontkit);
    try {
      font = await pdfDocument.embedFont(fontBytes, {
        subset: true,
        customName: 'PdfReaderDejaVuSans',
      });
    } catch (error) {
      throw new ExportError(
        'The PDF export font could not be embedded. Rebuild the app so the bundled font is available, then try again.',
        { cause: error },
      );
    }
    const unsupported = collectUnsupportedCharacters(textAnnotations, font);
    if (unsupported) throw unsupported;
  }

  const pdfPages = pdfDocument.getPages();
  for (let index = 0; index < pdfPages.length; index += 1) {
    const pdfPage = pdfPages[index] as PDFPage;
    const pageInfo = pages[index] as PageInfo;
    const existingRotation = normalizeRotation(pdfPage.getRotation().angle);
    const finalRotation = normalizeRotation(existingRotation + userRotation);
    pdfPage.setRotation(degrees(finalRotation));

    const pageAnnotations = orderAnnotationsForRender(
      annotations.filter((annotation) => annotation.pageNumber === pageInfo.pageNumber),
    );
    if (pageAnnotations.length === 0) continue;

    const crop = pdfPage.getCropBox();
    for (const annotation of pageAnnotations) {
      if (annotation.kind === 'text') {
        if (font) drawTextAnnotation(pdfPage, annotation, font, crop, finalRotation);
      } else {
        drawStrokeAnnotation(pdfPage, annotation, crop);
      }
    }
  }

  try {
    return await pdfDocument.save({ updateFieldAppearances: false });
  } catch (error) {
    throw new ExportError(
      'The annotated PDF could not be saved. Try again, or download an unmodified copy first.',
      { cause: error },
    );
  }
}
