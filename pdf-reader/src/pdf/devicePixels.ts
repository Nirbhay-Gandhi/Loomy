/**
 * Helpers for keeping canvas-rendered pages pixel-perfect.
 *
 * Chrome's PDF viewer rasterizes pages at the device pixel ratio and then
 * snaps the bitmap to whole device pixels, so text stays crisp. We do the
 * same: render a bitmap that is an integer number of device pixels, place it
 * on an integer device-pixel boundary, and let the transform below do the
 * sub-pixel correction inside the layer the compositor already owns.
 */

export const MAX_BITMAP_PIXELS = 96_000_000;

export interface PageBitmapPlan {
  /** Bitmap width in physical pixels. */
  width: number;
  /** Bitmap height in physical pixels. */
  height: number;
  /** Bitmap pixels per CSS px, after budget clamping. */
  ratio: number;
}

/** Clamp a device pixel ratio into a sane range for bitmap sizing. */
export function effectiveDpr(dpr: number): number {
  if (!Number.isFinite(dpr) || dpr <= 0) return 1;
  return Math.min(Math.max(dpr, 0.5), 4);
}

/**
 * Chooses the bitmap size for a page sheet of the given CSS size.
 * Prefers the native device pixel ratio (like Chrome/PDFium) and only
 * downscales when the page would exceed the memory budget.
 */
export function computePageBitmap(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): PageBitmapPlan {
  const dpr = effectiveDpr(devicePixelRatio);
  const width = Math.max(1, cssWidth);
  const height = Math.max(1, cssHeight);
  const budgetRatio = Math.sqrt(MAX_BITMAP_PIXELS / (width * height));
  const ratio = Math.min(dpr, budgetRatio);
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    ratio,
  };
}

export interface SnapTransformInput {
  /** Host (sheet) position in scroller-local CSS px (excludes scroll). */
  localLeft: number;
  localTop: number;
  /** Host (sheet) border-box size in CSS px. */
  hostWidth: number;
  hostHeight: number;
  /** Canvas bitmap size in physical pixels. */
  bitmapWidth: number;
  bitmapHeight: number;
  devicePixelRatio: number;
}

export interface SnapTransform {
  tx: number;
  ty: number;
  scaleX: number;
  scaleY: number;
}

/**
 * Computes the CSS transform that lands the canvas on an integer device-pixel
 * boundary, so Chrome's compositor can composite it 1:1 without resampling.
 *
 * `localLeft`/`localTop` are scroller-local (scroll-independent) positions.
 * Rounding the origin to whole CSS px and then nudging by the residual places
 * the layer exactly on a device-pixel boundary at common DPRs (1, 1.25,
 * 1.5, 1.75, 2, 3 …). Verified against Chrome's rasterizer.
 */
export function computeSnapTransform(input: SnapTransformInput): SnapTransform {
  const {
    localLeft,
    localTop,
    hostWidth,
    hostHeight,
    bitmapWidth,
    bitmapHeight,
    devicePixelRatio,
  } = input;
  const dpr = effectiveDpr(devicePixelRatio);
  const left = Math.round(localLeft);
  const top = Math.round(localTop);
  const tx = (Math.round(left * dpr) - left * dpr) / dpr;
  const ty = (Math.round(top * dpr) - top * dpr) / dpr;
  const snappedWidth = Math.max(1, Math.round(hostWidth));
  const snappedHeight = Math.max(1, Math.round(hostHeight));
  return {
    tx,
    ty,
    scaleX: bitmapWidth / (snappedWidth * dpr),
    scaleY: bitmapHeight / (snappedHeight * dpr),
  };
}

/** Serialises a snap transform for `canvas.style.transform`. */
export function snapTransformToCss(snap: SnapTransform): string {
  const { tx, ty, scaleX, scaleY } = snap;
  const round = (v: number) => Math.round(v * 10000) / 10000;
  return `translate(${round(tx)}px, ${round(ty)}px) scale(${round(scaleX)}, ${round(scaleY)})`;
}
