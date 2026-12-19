import type {
  Annotation,
  NormalizedPoint,
  ReaderPageInfo,
  StrokeAnnotation,
  TextAnnotation,
} from '../../../types';
import { TEXT_HIT_WIDTH_RATIO, TEXT_LINE_HEIGHT } from './constants';

interface BasePoint {
  x: number;
  y: number;
}

interface BaseRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function toBasePdfPoint(point: NormalizedPoint, page: ReaderPageInfo): BasePoint {
  return { x: point.x * page.baseWidth, y: point.y * page.baseHeight };
}

export function pointToSegmentDistance(
  point: BasePoint,
  start: BasePoint,
  end: BasePoint,
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }
  const t = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
  );
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function orientation(a: BasePoint, b: BasePoint, c: BasePoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: BasePoint, b: BasePoint, p: BasePoint): boolean {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}

function segmentsIntersect(a: BasePoint, b: BasePoint, c: BasePoint, d: BasePoint): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) {
    if ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0)) {
      return true;
    }
  }
  return (
    (o1 === 0 && onSegment(a, b, c)) ||
    (o2 === 0 && onSegment(a, b, d)) ||
    (o3 === 0 && onSegment(c, d, a)) ||
    (o4 === 0 && onSegment(c, d, b))
  );
}

export function segmentToSegmentDistance(
  a: BasePoint,
  b: BasePoint,
  c: BasePoint,
  d: BasePoint,
): number {
  if (segmentsIntersect(a, b, c, d)) {
    return 0;
  }
  return Math.min(
    pointToSegmentDistance(a, c, d),
    pointToSegmentDistance(b, c, d),
    pointToSegmentDistance(c, a, b),
    pointToSegmentDistance(d, a, b),
  );
}

export function getTextBaseRect(annotation: TextAnnotation, page: ReaderPageInfo): BaseRect {
  const lines = annotation.text.split('\n');
  const longest = Math.max(1, ...lines.map((line) => line.length));
  const width = longest * annotation.size * TEXT_HIT_WIDTH_RATIO;
  const height = Math.max(1, lines.length) * annotation.size * TEXT_LINE_HEIGHT;
  const x = annotation.x * page.baseWidth;
  const y = annotation.y * page.baseHeight;
  return { minX: x, minY: y, maxX: x + width, maxY: y + height };
}

function rectIntersectsSegment(rect: BaseRect, a: BasePoint, b: BasePoint): boolean {
  if (a.x >= rect.minX && a.x <= rect.maxX && a.y >= rect.minY && a.y <= rect.maxY) {
    return true;
  }
  if (b.x >= rect.minX && b.x <= rect.maxX && b.y >= rect.minY && b.y <= rect.maxY) {
    return true;
  }
  const topLeft = { x: rect.minX, y: rect.minY };
  const topRight = { x: rect.maxX, y: rect.minY };
  const bottomRight = { x: rect.maxX, y: rect.maxY };
  const bottomLeft = { x: rect.minX, y: rect.maxY };
  return (
    segmentsIntersect(a, b, topLeft, topRight) ||
    segmentsIntersect(a, b, topRight, bottomRight) ||
    segmentsIntersect(a, b, bottomRight, bottomLeft) ||
    segmentsIntersect(a, b, bottomLeft, topLeft)
  );
}

function strokeHitsSegment(
  annotation: StrokeAnnotation,
  a: BasePoint,
  b: BasePoint,
  page: ReaderPageInfo,
  radius: number,
): boolean {
  const points = annotation.points.map((point) => toBasePdfPoint(point, page));
  if (points.length === 0) {
    return false;
  }
  if (points.length === 1) {
    return pointToSegmentDistance(points[0] as BasePoint, a, b) <= radius;
  }
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index] as BasePoint;
    const to = points[index + 1] as BasePoint;
    if (segmentToSegmentDistance(a, b, from, to) <= radius) {
      return true;
    }
  }
  return false;
}

/**
 * True when the eraser swipe segment (in normalized base coords) touches an
 * annotation. Testing the segment, rather than only sampled points, means a
 * fast swipe cannot jump over a thin stroke between two pointer events.
 */
export function annotationHitsSegment(
  annotation: Annotation,
  pageNumber: number,
  from: NormalizedPoint,
  to: NormalizedPoint,
  page: ReaderPageInfo,
  /** PDF.js scale (CSS px per PDF point), used to convert px tolerance to points. */
  pdfScale: number,
  tolerancePx = 10,
): boolean {
  if (annotation.pageNumber !== pageNumber) {
    return false;
  }
  const a = toBasePdfPoint(from, page);
  const b = toBasePdfPoint(to, page);
  const tolerance = tolerancePx / Math.max(pdfScale, 0.01);
  if (annotation.kind === 'text') {
    const rect = getTextBaseRect(annotation, page);
    const expanded: BaseRect = {
      minX: rect.minX - tolerance,
      minY: rect.minY - tolerance,
      maxX: rect.maxX + tolerance,
      maxY: rect.maxY + tolerance,
    };
    return rectIntersectsSegment(expanded, a, b);
  }
  return strokeHitsSegment(annotation, a, b, page, annotation.size / 2 + tolerance);
}

export function annotationHitAtPoint(
  annotation: Annotation,
  pageNumber: number,
  point: NormalizedPoint,
  page: ReaderPageInfo,
  pdfScale: number,
  tolerancePx = 8,
): boolean {
  return annotationHitsSegment(annotation, pageNumber, point, point, page, pdfScale, tolerancePx);
}

export function findErasedAnnotationIds(
  annotations: Annotation[],
  pageNumber: number,
  from: NormalizedPoint,
  to: NormalizedPoint,
  page: ReaderPageInfo,
  pdfScale: number,
  tolerancePx = 10,
): Set<string> {
  const erased = new Set<string>();
  for (const annotation of annotations) {
    if (annotationHitsSegment(annotation, pageNumber, from, to, page, pdfScale, tolerancePx)) {
      erased.add(annotation.id);
    }
  }
  return erased;
}