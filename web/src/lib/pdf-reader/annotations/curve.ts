import type { NormalizedPoint } from '../../../types';

export interface CurvePoint {
  x: number;
  y: number;
}

export interface BezierSegment {
  c1: CurvePoint;
  c2: CurvePoint;
  end: CurvePoint;
}

export interface SmoothCurve {
  start: CurvePoint;
  segments: BezierSegment[];
  /** A single tap is represented as a very short round-capped segment. */
  isDot: boolean;
}

/**
 * Builds a Catmull-Rom spline expressed as cubic Béziers. The same curve is
 * used by the SVG overlay and the pdf-lib exporter, so ink matches in both.
 */
export function buildSmoothCurve(
  points: NormalizedPoint[],
  transform: (point: NormalizedPoint) => CurvePoint,
): SmoothCurve {
  const mapped = points.map(transform);
  if (mapped.length === 0) {
    return { start: { x: 0, y: 0 }, segments: [], isDot: true };
  }
  if (mapped.length === 1) {
    const point = mapped[0] as CurvePoint;
    return {
      start: point,
      segments: [{ c1: point, c2: point, end: { x: point.x + 0.01, y: point.y } }],
      isDot: true,
    };
  }

  const segments: BezierSegment[] = [];
  for (let index = 0; index < mapped.length - 1; index += 1) {
    const p0 = mapped[Math.max(0, index - 1)] as CurvePoint;
    const p1 = mapped[index] as CurvePoint;
    const p2 = mapped[index + 1] as CurvePoint;
    const p3 = mapped[Math.min(mapped.length - 1, index + 2)] as CurvePoint;
    segments.push({
      c1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      c2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      end: p2,
    });
  }
  return { start: mapped[0] as CurvePoint, segments, isDot: false };
}

const format = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

export function smoothCurveToSvgPath(curve: SmoothCurve): string {
  const { start, segments } = curve;
  let path = `M ${format(start.x)} ${format(start.y)}`;
  for (const segment of segments) {
    path += ` C ${format(segment.c1.x)} ${format(segment.c1.y)} ${format(segment.c2.x)} ${format(segment.c2.y)} ${format(segment.end.x)} ${format(segment.end.y)}`;
  }
  return path;
}