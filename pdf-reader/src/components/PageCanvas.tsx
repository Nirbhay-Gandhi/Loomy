import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { Rotation } from '../types';
import {
  computePageBitmap,
  computeSnapTransform,
  snapTransformToCss,
} from '../pdf/devicePixels';
import { useDevicePixelRatio } from '../pdf/useDevicePixelRatio';

interface PageCanvasProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  /** Final (intrinsic + user) rotation in degrees. */
  rotation: Rotation;
  /** Fractional CSS size of the sheet the canvas is painted into. */
  cssWidth: number;
  cssHeight: number;
}

type RenderStatus = 'loading' | 'ready' | 'error';

const SCROLLER_SELECTOR = '.reading-view, .book-scroll';
const CANCELLATION_NAMES = new Set(['RenderingCancelledException', 'AbortException']);

/**
 * True while an ancestor of `host` (or the host itself) is running an
 * animated transform. Compensating the snap transform mid-animation would
 * make the canvas slide against its own sheet, so callers should leave the
 * transform alone until the animation settles.
 */
function hasRunningAncestorTransform(scroller: Element, host: HTMLElement): boolean {
  let animations: Animation[] = [];
  try {
    animations = scroller.getAnimations({ subtree: true });
  } catch {
    return false;
  }
  for (const animation of animations) {
    if (animation.playState !== 'running') continue;
    const target = (animation.effect as KeyframeEffect | null)?.target;
    if (!(target instanceof Element)) continue;
    if (target !== host && !target.contains(host)) continue;
    const keyframes =
      typeof (animation.effect as KeyframeEffect).getKeyframes === 'function'
        ? (animation.effect as KeyframeEffect).getKeyframes()
        : [];
    if (keyframes.some((frame) => Object.keys(frame).includes('transform'))) {
      return true;
    }
  }
  return false;
}

/**
 * Canvas that rasterizes one page at exactly the number of device pixels the
 * layout occupies, then snaps itself to a whole-device-pixel boundary.
 * This mirrors Chrome's PDF viewer and avoids resampling blur on HiDPI
 * displays (e.g. Windows at 125%).
 */
export function PageCanvas({ pdf, pageNumber, rotation, cssWidth, cssHeight }: PageCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const readyOnceRef = useRef(false);
  const [status, setStatus] = useState<RenderStatus>('loading');
  const dpr = useDevicePixelRatio();

  const bitmap = useMemo(
    () => computePageBitmap(cssWidth, cssHeight, dpr),
    [cssWidth, cssHeight, dpr],
  );

  // Render the page at bitmap resolution. Runs again whenever the effective
  // size changes (zoom, rotation, DPR move). Renders are serialized per canvas;
  // a superseded render is cancelled before the next starts.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let task: RenderTask | null = null;

    const run = async () => {
      // Never let two renders share this canvas — wait for the previous one.
      try {
        await renderTaskRef.current?.promise;
      } catch {
        // previous render failed or was cancelled; proceed regardless
      }
      if (cancelled) return;

      if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
      if (canvas.height !== bitmap.height) canvas.height = bitmap.height;

      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const unitViewport = page.getViewport({ scale: 1, rotation });
        const scale = bitmap.width / Math.max(1e-6, unitViewport.width);
        const viewport = page.getViewport({ scale, rotation });
        task = page.render({ canvas, viewport, background: '#ffffff' });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;
        readyOnceRef.current = true;
        setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        const name = (error as { name?: string } | null)?.name ?? '';
        if (CANCELLATION_NAMES.has(name)) return;
        console.error(`[pdf-reader] Failed to render page ${pageNumber}:`, error);
        setStatus('error');
      }
    };

    void run();

    return () => {
      cancelled = true;
      task?.cancel();
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
    // cssWidth/cssHeight are captured by bitmap; render scale follows bitmap.
  }, [pdf, pageNumber, rotation, bitmap, cssWidth, cssHeight]);

  const applySnap = () => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const scroller = host.closest<HTMLElement>(SCROLLER_SELECTOR);
    if (!scroller) return;
    if (hasRunningAncestorTransform(scroller, host)) return;
    const hostRect = host.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const localLeft =
      hostRect.left - (scrollerRect.left + scroller.clientLeft) + scroller.scrollLeft;
    const localTop =
      hostRect.top - (scrollerRect.top + scroller.clientTop) + scroller.scrollTop;
    const snap = computeSnapTransform({
      localLeft,
      localTop,
      hostWidth: hostRect.width,
      hostHeight: hostRect.height,
      bitmapWidth: bitmap.width,
      bitmapHeight: bitmap.height,
      devicePixelRatio: dpr,
    });
    canvas.style.transform = snapTransformToCss(snap);
  };

  const applySnapRef = useRef(applySnap);
  applySnapRef.current = applySnap;

  // Position-dependent effects: snap on layout, on resize, and continuously
  // while any transform animation runs inside the scroller (e.g. page turns).
  useLayoutEffect(() => {
    applySnapRef.current();
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const scroller = host.closest<HTMLElement>(SCROLLER_SELECTOR);

    const onResize = () => applySnapRef.current();
    const observer = new ResizeObserver(onResize);
    observer.observe(host);
    if (scroller) observer.observe(scroller);

    let raf = 0;
    const tick = () => {
      applySnapRef.current();
      // Stay alive only while a transform animation on an ancestor is running;
      // snap applies once it settles (applySnap no-ops during the animation).
      const active = scroller ? hasRunningAncestorTransform(scroller, host) : false;
      raf = active ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const animationProbe = (event: Event) => {
      if (event instanceof AnimationEvent) kick();
    };

    scroller?.addEventListener('animationstart', animationProbe, true);
    scroller?.addEventListener('transitionrun', kick, true);
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    return () => {
      observer.disconnect();
      scroller?.removeEventListener('animationstart', animationProbe, true);
      scroller?.removeEventListener('transitionrun', kick, true);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [bitmap.width, bitmap.height]);

  return (
    <>
      <div className="pdf-page-canvas-host" ref={hostRef} aria-hidden="true">
        <canvas className="pdf-page-canvas" ref={canvasRef} />
      </div>
      {status === 'loading' && !readyOnceRef.current ? (
        <div className="page-inner-loading" aria-hidden="true">
          <span className="page-inner-spinner" />
        </div>
      ) : null}
      {status === 'error' ? (
        <div className="page-inner-error" role="alert">
          Page {pageNumber} couldn’t be rendered.
        </div>
      ) : null}
    </>
  );
}
