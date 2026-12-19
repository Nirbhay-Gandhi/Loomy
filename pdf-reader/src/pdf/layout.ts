import type { FitMode, PageInfo, Rotation, ViewMode } from '../types';
import {
  CSS_PX_PER_PT_AT_100_PERCENT,
  clamp,
  getDisplayDimensions,
} from './geometry';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export const CONTINUOUS_PAD_X = 32;
/** Minimal top gap so the first page hugs the toolbar, like Chrome's viewer. */
export const CONTINUOUS_PAD_TOP = 3;
export const CONTINUOUS_PAD_BOTTOM = 28;
export const CONTINUOUS_GAP = 10;
export const SPREAD_GAP = 14;
/** Minimal vertical gap in book modes so pages hug the toolbar. */
export const BOOK_PAD_Y = 3;
export const FIT_SCROLLBAR_ALLOWANCE = 18;

export function getBookPaddingX(viewportWidth: number): number {
  if (viewportWidth < 640) return 38;
  if (viewportWidth < 900) return 56;
  return 72;
}

export function getBookPaddingY(): number {
  return BOOK_PAD_Y;
}

export function getSpreadStart(pageNumber: number): number {
  return Math.floor((pageNumber - 1) / 2) * 2 + 1;
}

export function getDisplayedPages(
  mode: ViewMode,
  pageNumber: number,
  totalPages: number,
): number[] {
  const safeTotal = Math.max(0, totalPages);
  if (safeTotal === 0) return [];
  const current = clamp(Math.round(pageNumber), 1, safeTotal);
  if (mode === 'single') return [current];
  if (mode === 'spread') {
    const start = getSpreadStart(current);
    return start + 1 <= safeTotal ? [start, start + 1] : [start];
  }
  return [current];
}

export interface FitInput {
  viewMode: ViewMode;
  fitMode: FitMode;
  pages: PageInfo[];
  pageNumber: number;
  /** In continuous mode, the page that was selected when Fit was invoked. */
  fitPageNumber?: number;
  rotation: Rotation;
  viewportWidth: number;
  viewportHeight: number;
}

/** Computes the zoom for a fit command. Fit-page and fit-spread share layout. */
export function computeFitZoom(input: FitInput): number {
  const {
    viewMode,
    fitMode,
    pages,
    pageNumber,
    rotation,
    viewportWidth,
    viewportHeight,
  } = input;
  if (pages.length === 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return 1;
  }

  const wanted =
    viewMode === 'continuous'
      ? (input.fitPageNumber ?? clamp(pageNumber, 1, pages.length))
      : clamp(pageNumber, 1, pages.length);
  const targets =
    viewMode === 'continuous'
      ? [wanted]
      : getDisplayedPages(viewMode, wanted, pages.length);
  const dims = targets
    .map((number) => pages[number - 1])
    .filter((page): page is PageInfo => Boolean(page))
    .map((page) => getDisplayDimensions(page, rotation));
  if (dims.length === 0) return 1;

  const gap = viewMode === 'spread' ? SPREAD_GAP : 0;
  // Page sizes are in PDF points; convert to CSS px at a labelled 100% zoom
  // (96/72) so the returned zoom uses the same Chrome-style definition as
  // the toolbar percentage. The spread gap is a fixed CSS-px layout gap.
  const totalWidthPt = dims.reduce((sum, dim) => sum + dim.width, 0);
  const maxHeightPt = Math.max(...dims.map((dim) => dim.height));
  const cssWidthAt100 = totalWidthPt * CSS_PX_PER_PT_AT_100_PERCENT;
  const cssHeightAt100 = maxHeightPt * CSS_PX_PER_PT_AT_100_PERCENT;
  const totalGapCss = gap * Math.max(0, dims.length - 1);

  const isBook = viewMode !== 'continuous';
  const padX = isBook ? getBookPaddingX(viewportWidth) : CONTINUOUS_PAD_X;
  const padY = isBook ? getBookPaddingY() : (CONTINUOUS_PAD_TOP + CONTINUOUS_PAD_BOTTOM) / 2;
  const availableWidth = viewportWidth - padX * 2 - FIT_SCROLLBAR_ALLOWANCE;
  const availableHeight = viewportHeight - padY * 2 - (isBook ? 0 : FIT_SCROLLBAR_ALLOWANCE);

  const zoom =
    fitMode === 'fit-width'
      ? (availableWidth - totalGapCss) / cssWidthAt100
      : Math.min(
          (availableWidth - totalGapCss) / cssWidthAt100,
          availableHeight / cssHeightAt100,
        );
  return clamp(Number.isFinite(zoom) ? zoom : 1, MIN_ZOOM, MAX_ZOOM);
}

export const ZOOM_STEPS = [10, 25, 33, 50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300, 350, 400];

export interface ResizeInput extends FitInput {
  /** The labelled zoom in effect before the resize. */
  zoom: number;
}

/**
 * Decides how a workspace resize should affect the zoom.
 *
 * Explicit fit modes always re-fit to the new pane size. A custom zoom (the
 * default 125% or a zoom the user typed/stepped to) is kept while the page
 * still fits horizontally; once the pane becomes narrower than the page, the
 * view switches to fit-width so shrinking the window never leaves a
 * horizontally scrollable page. Returns null when nothing should change.
 */
export function resolveResizeView(
  input: ResizeInput,
): { zoom: number; fitMode: FitMode } | null {
  if (input.pages.length === 0 || input.viewportWidth <= 0 || input.viewportHeight <= 0) {
    return null;
  }
  if (input.fitMode !== 'custom') {
    return { zoom: computeFitZoom(input), fitMode: input.fitMode };
  }
  const fitWidth = computeFitZoom({ ...input, fitMode: 'fit-width' });
  if (input.zoom > fitWidth + 0.0005) {
    return { zoom: fitWidth, fitMode: 'fit-width' };
  }
  return null;
}

/** Next zoom value for +/- controls. `direction` is +1 (in) or -1 (out). */
export function stepZoom(currentZoom: number, direction: 1 | -1): number {
  const percent = currentZoom * 100;
  if (direction > 0) {
    const next = ZOOM_STEPS.find((step) => step > percent + 0.5);
    return clamp((next ?? Math.round(percent * 1.1)) / 100, MIN_ZOOM, MAX_ZOOM);
  }
  const previous = [...ZOOM_STEPS].reverse().find((step) => step < percent - 0.5);
  return clamp((previous ?? Math.round(percent / 1.1)) / 100, MIN_ZOOM, MAX_ZOOM);
}

export function zoomFromPercent(percent: number): number {
  return clamp(percent / 100, MIN_ZOOM, MAX_ZOOM);
}

export function zoomToPercent(zoom: number): number {
  return Math.round(zoom * 100);
}

export function clampZoom(zoom: number): number {
  return clamp(zoom, MIN_ZOOM, MAX_ZOOM);
}
