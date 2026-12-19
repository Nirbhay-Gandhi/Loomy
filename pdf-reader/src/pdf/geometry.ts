import type { NormalizedPoint, PageInfo, Rotation } from '../types';

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number): number => clamp(value, 0, 1);

/**
 * CSS pixels per PDF point at a labelled zoom of 100%.
 *
 * PDF points are defined at 72 per inch, whereas CSS pixels are defined at
 * 96 per inch. PDF.js uses a scale of 1 to mean "1pt = 1 CSS px" (i.e. 72dpi),
 * but Chrome's PDF viewer (PDFium, like Adobe) defines 100% as the document's
 * actual size on a 96dpi display, so 1pt = 96/72 CSS px. Without this factor
 * the same labelled percentage renders 25% smaller than in Chrome.
 * The reader's `zoom` state is the labelled (Chrome-style) zoom; conversion
 * to a PDF.js scale happens only at page-rendering/layout boundaries.
 */
export const CSS_PX_PER_PT_AT_100_PERCENT = 96 / 72;

/** Labelled zoom (1 = 100%, Chrome-style) → PDF.js viewport scale. */
export function zoomToPdfScale(zoom: number): number {
  return zoom * CSS_PX_PER_PT_AT_100_PERCENT;
}

/** PDF.js viewport scale → labelled zoom (1 = 100%, Chrome-style). */
export function pdfScaleToZoom(scale: number): number {
  return scale / CSS_PX_PER_PT_AT_100_PERCENT;
}

/** Rounds a rotation to the nearest quarter turn and constrains it to [0, 360). */
export function normalizeRotation(degrees: number): Rotation {
  const snapped = Math.round(degrees / 90) * 90;
  return (((snapped % 360) + 360) % 360) as Rotation;
}

export function getDisplayRotation(page: PageInfo, userRotation: Rotation): Rotation {
  return normalizeRotation(page.intrinsicRotation + userRotation);
}

/**
 * Maps a point in unrotated CropBox coordinates to the page's displayed
 * orientation. Positive rotation is clockwise, matching PDF `/Rotate`.
 */
export function baseToDisplay(point: NormalizedPoint, rotation: Rotation): NormalizedPoint {
  switch (rotation) {
    case 90:
      return { x: 1 - point.y, y: point.x };
    case 180:
      return { x: 1 - point.x, y: 1 - point.y };
    case 270:
      return { x: point.y, y: 1 - point.x };
    default:
      return { x: point.x, y: point.y };
  }
}

/** Inverse of `baseToDisplay`. */
export function displayToBase(point: NormalizedPoint, rotation: Rotation): NormalizedPoint {
  switch (rotation) {
    case 90:
      return { x: point.y, y: 1 - point.x };
    case 180:
      return { x: 1 - point.x, y: 1 - point.y };
    case 270:
      return { x: 1 - point.y, y: point.x };
    default:
      return { x: point.x, y: point.y };
  }
}

/** Dimensions after a clockwise rotation, in PDF points. */
export function getRotatedDimensions(
  baseWidth: number,
  baseHeight: number,
  rotation: Rotation,
): { width: number; height: number } {
  return rotation === 90 || rotation === 270
    ? { width: baseHeight, height: baseWidth }
    : { width: baseWidth, height: baseHeight };
}

export function getDisplayDimensions(
  page: PageInfo,
  userRotation: Rotation,
): { width: number; height: number } {
  return getRotatedDimensions(
    page.baseWidth,
    page.baseHeight,
    getDisplayRotation(page, userRotation),
  );
}

/** Converts a displayed pixel inside a page overlay into base PDF points. */
export function displayPxToBasePdfPoint(
  xPx: number,
  yPx: number,
  displayWidthPx: number,
  displayHeightPx: number,
  rotation: Rotation,
  page: PageInfo,
): { x: number; y: number } {
  const displayPoint = {
    x: displayWidthPx > 0 ? xPx / displayWidthPx : 0,
    y: displayHeightPx > 0 ? yPx / displayHeightPx : 0,
  };
  const base = displayToBase(displayPoint, rotation);
  return { x: base.x * page.baseWidth, y: base.y * page.baseHeight };
}

/** Converts base CropBox coordinates (0..1) to displayed normalized coords. */
export function baseToDisplayWithPage(
  page: PageInfo,
  userRotation: Rotation,
  point: NormalizedPoint,
): NormalizedPoint {
  return baseToDisplay(point, getDisplayRotation(page, userRotation));
}

export function displayToBaseWithPage(
  page: PageInfo,
  userRotation: Rotation,
  point: NormalizedPoint,
): NormalizedPoint {
  return displayToBase(point, getDisplayRotation(page, userRotation));
}

/** Client-space point (e.g. a pointer event) → normalized base coordinates. */
export function clientPointToBase(
  clientX: number,
  clientY: number,
  overlayRect: { left: number; top: number; width: number; height: number },
  rotation: Rotation,
): NormalizedPoint {
  const displayed = {
    x: overlayRect.width > 0 ? (clientX - overlayRect.left) / overlayRect.width : 0,
    y: overlayRect.height > 0 ? (clientY - overlayRect.top) / overlayRect.height : 0,
  };
  const base = displayToBase(displayed, rotation);
  return { x: base.x, y: base.y };
}
