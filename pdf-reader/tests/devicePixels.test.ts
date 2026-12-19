import { describe, expect, it } from 'vitest';
import {
  computePageBitmap,
  computeSnapTransform,
  effectiveDpr,
  snapTransformToCss,
} from '../src/pdf/devicePixels';

describe('effectiveDpr', () => {
  it('passes through sane ratios', () => {
    expect(effectiveDpr(1)).toBe(1);
    expect(effectiveDpr(1.25)).toBe(1.25);
    expect(effectiveDpr(2)).toBe(2);
  });

  it('clamps nonsense values', () => {
    expect(effectiveDpr(0)).toBe(1);
    expect(effectiveDpr(Number.NaN)).toBe(1);
    expect(effectiveDpr(100)).toBe(4);
  });
});

describe('computePageBitmap', () => {
  it('renders at the native device pixel ratio like Chrome does', () => {
    const bitmap = computePageBitmap(793.65, 1122.45, 1.25);
    expect(bitmap.width).toBe(Math.floor(793.65 * 1.25));
    expect(bitmap.height).toBe(Math.floor(1122.45 * 1.25));
    expect(bitmap.ratio).toBeCloseTo(1.25);
  });

  it('keeps integer bitmaps at DPR 1', () => {
    const bitmap = computePageBitmap(794, 1123, 1);
    expect(bitmap).toEqual({ width: 794, height: 1123, ratio: 1 });
  });

  it('clamps to the pixel budget for huge zoomed pages', () => {
    const bitmap = computePageBitmap(20000, 28000, 4);
    expect(bitmap.width * bitmap.height).toBeLessThanOrEqual(96_000_000);
    expect(bitmap.ratio).toBeLessThan(4);
  });

  it('never returns a zero-sized bitmap', () => {
    const bitmap = computePageBitmap(0.2, 0.2, 1);
    expect(bitmap.width).toBeGreaterThanOrEqual(1);
    expect(bitmap.height).toBeGreaterThanOrEqual(1);
  });
});

describe('computeSnapTransform', () => {
  const base = {
    localLeft: 361.171875,
    localTop: 1,
    hostWidth: 793.65,
    hostHeight: 1122.45,
    bitmapWidth: 992,
    bitmapHeight: 1403,
    devicePixelRatio: 1.25,
  };

  it('lands the canvas on a whole device pixel at 125% scale', () => {
    const snap = computeSnapTransform(base);
    // Sheet starts at 361.17 CSS px -> snapped to the surrounding device pixel grid.
    const placedLeft = Math.round(base.localLeft) + snap.tx;
    expect(placedLeft * base.devicePixelRatio).toBeCloseTo(
      Math.round(Math.round(base.localLeft) * base.devicePixelRatio),
      6,
    );
    expect(snap.tx).toBeCloseTo(-0.2, 5);
    const placedTop = Math.round(base.localTop) + snap.ty;
    expect(placedTop * base.devicePixelRatio).toBeCloseTo(
      Math.round(Math.round(base.localTop) * base.devicePixelRatio),
      6,
    );
  });

  it('maps bitmap pixels 1:1 onto device pixels', () => {
    const snap = computeSnapTransform(base);
    // A 992 device px bitmap should cover 992 physical pixels after scaling.
    const covered = 793.65 * snap.scaleX * base.devicePixelRatio;
    expect(covered).toBeLessThanOrEqual(992.01);
    expect(covered).toBeGreaterThan(990);
  });

  it('is identity for integer layouts at DPR 1', () => {
    const snap = computeSnapTransform({
      ...base,
      localLeft: 200,
      localTop: 3,
      hostWidth: 794,
      hostHeight: 1123,
      bitmapWidth: 794,
      bitmapHeight: 1123,
      devicePixelRatio: 1,
    });
    expect(snap.tx).toBe(0);
    expect(snap.ty).toBe(0);
    expect(snap.scaleX).toBe(1);
    expect(snap.scaleY).toBe(1);
  });

  it('handles negative tx/ty (sheet just past a device-pixel boundary)', () => {
    const snap = computeSnapTransform({ ...base, localLeft: 262.9 });
    expect(snap.tx).toBeLessThanOrEqual(0.5);
    expect(Number.isFinite(snap.scaleX)).toBe(true);
  });
});

describe('snapTransformToCss', () => {
  it('serializes rounded values', () => {
    const css = snapTransformToCss({ tx: -0.199999, ty: 0.6, scaleX: 0.9994966, scaleY: 1.0003567 });
    expect(css).toBe('translate(-0.2px, 0.6px) scale(0.9995, 1.0004)');
  });
});
