import type { Annotation } from '../../../types';

/** Render order shared by the SVG overlay and the exported PDF. */
export function orderAnnotationsForRender(annotations: Annotation[]): Annotation[] {
  const order: Record<Annotation['kind'], number> = { highlight: 0, ink: 1, text: 2 };
  return [...annotations].sort((a, b) => order[a.kind] - order[b.kind]);
}