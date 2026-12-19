import { describe, expect, it } from 'vitest';
import {
  CSS_PX_PER_PT_AT_100_PERCENT,
  pdfScaleToZoom,
  zoomToPdfScale,
} from '../src/pdf/geometry';
import { computeFitZoom, resolveResizeView } from '../src/pdf/layout';
import type { PageInfo } from '../src/types';

function page(pageNumber: number, width: number, height: number): PageInfo {
  return {
    pageNumber,
    baseWidth: width,
    baseHeight: height,
    intrinsicRotation: 0,
    viewWidth: width,
    viewHeight: height,
  };
}

// US Letter in PDF points (72/inch).
const letter = page(1, 612, 792);

describe('Chrome-compatible zoom definition', () => {
  it('maps labelled 100% to a PDF.js scale of 96/72', () => {
    expect(CSS_PX_PER_PT_AT_100_PERCENT).toBeCloseTo(96 / 72);
    expect(zoomToPdfScale(1)).toBeCloseTo(96 / 72);
    // A Letter page at labelled 100% is 8.5in * 96 CSS px/inch = 816 CSS px,
    // matching Chrome's PDF viewer (PDFium) rather than PDF.js' raw scale 1.
    expect(612 * zoomToPdfScale(1)).toBeCloseTo(816);
  });

  it('treats the default 125% as a PDF.js scale of 5/3', () => {
    expect(zoomToPdfScale(1.25)).toBeCloseTo(5 / 3);
  });

  it('round-trips labelled zoom and PDF.js scale', () => {
    expect(pdfScaleToZoom(zoomToPdfScale(1.75))).toBeCloseTo(1.75);
    expect(zoomToPdfScale(pdfScaleToZoom(2))).toBeCloseTo(2);
  });

  it('computes fit-width in labelled zoom', () => {
    // Pane 1000px wide: available = 1000 - 32*2 padding - 18 scrollbar = 918.
    // CSS width at 100% = 612 * 96/72 = 816, so zoom = 918 / 816 = 1.125.
    const zoom = computeFitZoom({
      viewMode: 'continuous',
      fitMode: 'fit-width',
      pages: [letter],
      pageNumber: 1,
      fitPageNumber: 1,
      rotation: 0,
      viewportWidth: 1000,
      viewportHeight: 800,
    });
    expect(zoom).toBeCloseTo(918 / 816);
    // And the rendered CSS width at that zoom fits the available width.
    expect(612 * zoomToPdfScale(zoom)).toBeCloseTo(918);
  });

  it('computes fit-page from the tighter dimension', () => {
    // Continuous vertical padding averages 3px top + 28px bottom = 15.5px, so
    // available height = 800 - 15.5*2 - 18 scrollbar allowance = 751.
    // CSS height at 100% = 792 * 96/72 = 1056, so zoom = 751 / 1056.
    const zoom = computeFitZoom({
      viewMode: 'continuous',
      fitMode: 'fit-page',
      pages: [letter],
      pageNumber: 1,
      fitPageNumber: 1,
      rotation: 0,
      viewportWidth: 1000,
      viewportHeight: 800,
    });
    expect(zoom).toBeCloseTo(751 / 1056);
  });

  it('accounts for the fixed CSS spread gap in two-page fit', () => {
    const pages = [letter, page(2, 612, 792)];
    // Book mode, pane 1600x1000: padX = 72, padY = 3.
    // Width: (1600 - 144 - 18 - 14 gap) / (1224 * 96/72) = 1424 / 1632.
    // Height: (1000 - 6) / (792 * 96/72) = 994 / 1056 (looser), so width wins.
    const zoom = computeFitZoom({
      viewMode: 'spread',
      fitMode: 'fit-spread',
      pages,
      pageNumber: 1,
      rotation: 0,
      viewportWidth: 1600,
      viewportHeight: 1000,
    });
    expect(zoom).toBeCloseTo(1424 / 1632);
  });
});

describe('responsive resize fitting', () => {
  const base = {
    viewMode: 'continuous' as const,
    pages: [letter],
    pageNumber: 1,
    fitPageNumber: 1,
    rotation: 0 as const,
    viewportHeight: 900,
  };

  it('keeps the default 125% on a wide pane', () => {
    // Pane 1400px: fit-width = (1400 - 64 - 18) / 816 ≈ 1.615 > 1.25.
    expect(
      resolveResizeView({ ...base, fitMode: 'custom', zoom: 1.25, viewportWidth: 1400 }),
    ).toBeNull();
  });

  it('switches a custom zoom to fit-width when the pane shrinks past the page width', () => {
    // Half-screen pane 950px: fit-width = (950 - 64 - 18) / 816 ≈ 1.064 < 1.25.
    // Without this the 125% page (1020px) would overflow and scroll sideways.
    const next = resolveResizeView({
      ...base,
      fitMode: 'custom',
      zoom: 1.25,
      viewportWidth: 950,
    });
    expect(next).not.toBeNull();
    expect(next?.fitMode).toBe('fit-width');
    expect(next?.zoom).toBeCloseTo(868 / 816);
    // The rendered page at that zoom fits inside the pane's content box.
    expect(612 * zoomToPdfScale(next!.zoom)).toBeCloseTo(868);
  });

  it('keeps a small custom zoom untouched', () => {
    expect(
      resolveResizeView({ ...base, fitMode: 'custom', zoom: 0.75, viewportWidth: 950 }),
    ).toBeNull();
  });

  it('always re-fits explicit fit modes as the pane changes', () => {
    const next = resolveResizeView({
      ...base,
      fitMode: 'fit-width',
      zoom: 1.5,
      viewportWidth: 950,
    });
    expect(next?.fitMode).toBe('fit-width');
    expect(next?.zoom).toBeCloseTo(868 / 816);

    const pageFit = resolveResizeView({
      ...base,
      fitMode: 'fit-page',
      zoom: 1.5,
      viewportWidth: 950,
      viewportHeight: 600,
    });
    expect(pageFit?.fitMode).toBe('fit-page');
    // Height-limited: (600 - 31 - 18) / 1056 = 551 / 1056.
    expect(pageFit?.zoom).toBeCloseTo(551 / 1056);
  });
});
