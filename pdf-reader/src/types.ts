/** Shared domain types for the PDF reader, annotation tools, and exporter. */

export type Rotation = 0 | 90 | 180 | 270;
export type ViewMode = 'continuous' | 'single' | 'spread';
export type FitMode = 'custom' | 'fit-width' | 'fit-page' | 'fit-spread';
export type AnnotationTool = 'select' | 'ink' | 'highlight' | 'text' | 'eraser';

/**
 * Page dimensions are in PDF points (72/inch). `base*` describes the page
 * after its CropBox is applied but before `/Rotate` or a user rotation.
 * At a labelled zoom of 100% (Chrome-style), 1pt is rendered as 96/72 CSS px;
 * see `CSS_PX_PER_PT_AT_100_PERCENT` in `pdf/geometry.ts`.
 */
export interface PageInfo {
  pageNumber: number;
  baseWidth: number;
  baseHeight: number;
  intrinsicRotation: Rotation;
  viewWidth: number;
  viewHeight: number;
}

/** Normalized coordinates in the unrotated CropBox, origin at top-left. */
export interface NormalizedPoint {
  x: number;
  y: number;
}

interface AnnotationBase {
  id: string;
  pageNumber: number;
  color: string;
  /** Stroke width or font size, measured in PDF points. */
  size: number;
}

export interface InkAnnotation extends AnnotationBase {
  kind: 'ink';
  points: NormalizedPoint[];
}

export interface HighlightAnnotation extends AnnotationBase {
  kind: 'highlight';
  points: NormalizedPoint[];
}

export interface TextAnnotation extends AnnotationBase {
  kind: 'text';
  /** Top-left corner of the text block, normalized to the unrotated CropBox. */
  x: number;
  y: number;
  text: string;
}

export type Annotation = InkAnnotation | HighlightAnnotation | TextAnnotation;
export type StrokeAnnotation = InkAnnotation | HighlightAnnotation;

export interface ToolStyle {
  color: string;
  size: number;
}

export interface ToolSettings {
  ink: ToolStyle;
  highlight: ToolStyle;
  text: ToolStyle;
}

/** The in-progress text editor, kept outside annotation history until commit. */
export interface TextEditDraft {
  id: string;
  pageNumber: number;
  x: number;
  y: number;
  value: string;
  originalText: string;
  color: string;
  size: number;
  isNew: boolean;
}

export type NoticeKind = 'info' | 'success' | 'error';

export interface Notice {
  id: number;
  kind: NoticeKind;
  message: string;
}
