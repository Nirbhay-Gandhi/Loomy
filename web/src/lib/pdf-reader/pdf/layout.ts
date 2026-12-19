/* ============================================================
   layout.ts — zoom, fit, and page positioning logic.
   Ported from the open-pdf-reader package.
   ============================================================ */
import type { ReaderPageInfo, FitMode, ViewMode, Rotation } from '../../../types';
import { clamp, getDisplayRotation } from './geometry';

/** 1 PDF point = 1/72 inch. CSS px at 100% zoom (Chrome-style): 96/72. */
export const CSS_PX_PER_PT_AT_100_PERCENT = 96 / 72;

/** Padding above each page in continuous mode (px). */
export const CONTINUOUS_PAD_TOP = 10;

/** Zoom limits (percent). */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

/** Clamp zoom to allowed range. */
export function clampZoom(z: number): number {
  return clamp(z, MIN_ZOOM, MAX_ZOOM);
}

/** Step zoom up/down by one notch (25%, 33%, 50%, 75%, 100%, 125%, 150%, 200%, 300%, 400%). */
export function stepZoom(current: number, direction: 1 | -1): number {
  const steps = [0.1, 0.25, 0.33, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  const idx = steps.findIndex((s) => Math.abs(s - current) < 0.001);
  if (idx === -1) return clampZoom(current * (direction > 0 ? 1.2 : 0.8333));
  const nextIdx = clamp(idx + direction, 0, steps.length - 1);
  return steps[nextIdx];
}

/** Compute the zoom level for a fit mode. */
export function computeFitZoom(params: {
  viewMode: ViewMode;
  fitMode: FitMode;
  pages: ReaderPageInfo[];
  pageNumber: number;
  fitPageNumber: number;
  rotation: Rotation;
  viewportWidth: number;
  viewportHeight: number;
}): number {
  const { viewMode, fitMode, pages, fitPageNumber, rotation, viewportWidth, viewportHeight } = params;
  if (pages.length === 0) return 1;

  // Get the page to fit
  const page = pages[fitPageNumber - 1];
  if (!page) return 1;

  // Determine the page dimensions at 100% zoom (CSS pixels)
  const displayRotation = getDisplayRotation(page, rotation);
  const isSideways = displayRotation === 90 || displayRotation === 270;
  const pageWidthPt = isSideways ? page.baseHeight : page.baseWidth;
  const pageHeightPt = isSideways ? page.baseWidth : page.baseHeight;

  // Convert to CSS pixels at 100% zoom
  const pageWidthCss = pageWidthPt * CSS_PX_PER_PT_AT_100_PERCENT;
  const pageHeightCss = pageHeightPt * CSS_PX_PER_PT_AT_100_PERCENT;

  if (viewMode === 'continuous') {
    // In continuous mode, fit to viewport width (minus padding)
    const availableWidth = viewportWidth - 64; // 32px padding each side
    const availableHeight = viewportHeight;
    if (fitMode === 'fit-width') {
      return clampZoom(availableWidth / pageWidthCss);
    }
    if (fitMode === 'fit-page') {
      const scaleX = availableWidth / pageWidthCss;
      const scaleY = availableHeight / pageHeightCss;
      return clampZoom(Math.min(scaleX, scaleY));
    }
    return 1; // custom
  }

  // Book modes (single/spread)
  const availableWidth = viewportWidth - 144; // 72px padding each side
  const availableHeight = viewportHeight - 6; // small vertical padding

  if (fitMode === 'fit-width') {
    return clampZoom(availableWidth / pageWidthCss);
  }
  if (fitMode === 'fit-page') {
    const scaleX = availableWidth / pageWidthCss;
    const scaleY = availableHeight / pageHeightCss;
    return clampZoom(Math.min(scaleX, scaleY));
  }
  if (fitMode === 'fit-spread') {
    // For spread, fit two pages side by side
    const spreadWidth = pageWidthCss * 2;
    const scaleX = availableWidth / spreadWidth;
    const scaleY = availableHeight / pageHeightCss;
    return clampZoom(Math.min(scaleX, scaleY));
  }
  return 1;
}

/** Get the starting page number of a spread (1-based). */
export function getSpreadStart(pageNumber: number): number {
  return pageNumber % 2 === 1 ? pageNumber : pageNumber - 1;
}

/** Get the pages to display in book mode. */
export function getDisplayedPages(
  viewMode: Extract<ViewMode, 'single' | 'spread'>,
  currentPage: number,
  totalPages: number,
): number[] {
  if (viewMode === 'single') return [currentPage];
  const start = getSpreadStart(currentPage);
  const end = Math.min(totalPages, start + 1);
  return [start, end].filter((n) => n >= 1 && n <= totalPages);
}

/** Resolve the view after a resize. */
export function resolveResizeView(params: {
  viewMode: ViewMode;
  fitMode: FitMode;
  pages: ReaderPageInfo[];
  fitPageNumber: number;
  rotation: Rotation;
  viewportWidth: number;
  viewportHeight: number;
  zoom: number;
}): { zoom: number; fitMode: FitMode } | null {
  const { viewMode, fitMode, pages, fitPageNumber, rotation, viewportWidth, viewportHeight, zoom } = params;
  if (pages.length === 0 || fitMode === 'custom') return null;

  const nextZoom = computeFitZoom({
    viewMode,
    fitMode,
    pages,
    pageNumber: fitPageNumber,
    fitPageNumber,
    rotation,
    viewportWidth,
    viewportHeight,
  });

  if (Math.abs(nextZoom - zoom) > 0.001) {
    return { zoom: nextZoom, fitMode };
  }
  return null;
}