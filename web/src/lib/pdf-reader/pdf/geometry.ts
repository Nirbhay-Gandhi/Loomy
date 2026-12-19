/* ============================================================
   geometry.ts — shared coordinate math for the PDF reader.
   Ported from the open-pdf-reader package.
   ============================================================ */
import type { ReaderPageInfo } from '../../../types';

/** 1 PDF point = 1/72 inch. CSS px at 100% zoom (Chrome-style): 96/72. */
export const CSS_PX_PER_PT_AT_100_PERCENT = 96 / 72;

/** Normalize rotation to 0/90/180/270. */
export function normalizeRotation(r: number): 0 | 90 | 180 | 270 {
  const mod = ((r % 360) + 360) % 360;
  if (mod === 0) return 0;
  if (mod === 90) return 90;
  if (mod === 180) return 180;
  return 270;
}

/** Get the display rotation for a page (intrinsic + user). */
export function getDisplayRotation(
  page: { intrinsicRotation: 0 | 90 | 180 | 270 },
  userRotation: 0 | 90 | 180 | 270,
): 0 | 90 | 180 | 270 {
  return normalizeRotation(page.intrinsicRotation + userRotation);
}

/** Get display dimensions after rotation. */
export function getDisplayDimensions(
  page: ReaderPageInfo,
  userRotation: 0 | 90 | 180 | 270,
): { width: number; height: number } {
  const rotation = getDisplayRotation(page, userRotation);
  const isSideways = rotation === 90 || rotation === 270;
  return {
    width: isSideways ? page.baseHeight : page.baseWidth,
    height: isSideways ? page.baseWidth : page.baseHeight,
  };
}

/** Convert displayed (rotated) normalized point → base (unrotated) normalized point. */
export function displayToBase(
  { x, y }: { x: number; y: number },
  rotation: 0 | 90 | 180 | 270,
): { x: number; y: number } {
  switch (rotation) {
    case 0:
      return { x, y };
    case 90:
      return { x: 1 - y, y: x };
    case 180:
      return { x: 1 - x, y: 1 - y };
    case 270:
      return { x: y, y: 1 - x };
  }
}

/** Convert base (unrotated) normalized point → displayed (rotated) normalized point. */
export function baseToDisplay(
  { x, y }: { x: number; y: number },
  rotation: 0 | 90 | 180 | 270,
): { x: number; y: number } {
  switch (rotation) {
    case 0:
      return { x, y };
    case 90:
      return { x: y, y: 1 - x };
    case 180:
      return { x: 1 - x, y: 1 - y };
    case 270:
      return { x: 1 - y, y: x };
  }
}

/** Clamp a number to [min, max]. */
export function clamp<T extends number>(value: T, min: number, max: number): T {
  return Math.min(max, Math.max(min, value)) as T;
}

/** Clamp to [0, 1]. */
export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Convert client point to base normalized coordinates. */
export function clientPointToBase(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  rotation: 0 | 90 | 180 | 270,
): { x: number; y: number } {
  const x = (clientX - rect.left) / Math.max(rect.width, 1);
  const y = (clientY - rect.top) / Math.max(rect.height, 1);
  return displayToBase({ x, y }, rotation);
}

/** Convert zoom factor to PDF.js scale. */
export function zoomToPdfScale(zoom: number): number {
  return zoom * CSS_PX_PER_PT_AT_100_PERCENT;
}