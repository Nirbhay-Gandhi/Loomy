import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  HIGHLIGHT_OPACITY,
  TEXT_HIT_WIDTH_RATIO,
  TEXT_LINE_HEIGHT,
} from '../annotations/constants';
import { buildSmoothCurve, smoothCurveToSvgPath } from '../annotations/curve';
import { findErasedAnnotationIds } from '../annotations/hitTest';
import { orderAnnotationsForRender } from '../annotations/order';
import {
  baseToDisplay,
  clamp,
  clamp01,
  clientPointToBase,
  getDisplayRotation,
  zoomToPdfScale,
} from '../pdf/geometry';
import type {
  Annotation,
  AnnotationTool,
  HighlightAnnotation,
  InkAnnotation,
  NormalizedPoint,
  PageInfo,
  Rotation,
  TextAnnotation,
  TextEditDraft,
} from '../types';

export interface AnnotationActions {
  onSelect: (id: string | null) => void;
  onCommitPage: (pageNumber: number, next: Annotation[]) => void;
  onPreviewPage: (pageNumber: number, next: Annotation[]) => void;
  onFinishPreview: (pageNumber: number, basePage: Annotation[]) => void;
  onStartTextEdit: (draft: TextEditDraft) => void;
  onUpdateTextEdit: (value: string) => void;
  onFinishTextEdit: () => void;
}

interface AnnotationOverlayProps {
  page: PageInfo;
  userRotation: Rotation;
  zoom: number;
  displayWidth: number;
  displayHeight: number;
  annotations: Annotation[];
  annotateMode: boolean;
  tool: AnnotationTool;
  toolColor: string;
  toolSize: number;
  selectedId: string | null;
  editingText: TextEditDraft | null;
  actions: AnnotationActions;
}

interface DraftState {
  kind: 'ink' | 'highlight';
  points: NormalizedPoint[];
  color: string;
  size: number;
}

type Gesture =
  | {
      type: 'draw';
      pointerId: number;
      kind: 'ink' | 'highlight';
      color: string;
      size: number;
      points: NormalizedPoint[];
    }
  | {
      type: 'drag';
      pointerId: number;
      id: string;
      startBase: NormalizedPoint;
      basePage: Annotation[];
      moved: boolean;
    }
  | {
      type: 'erase';
      pointerId: number;
      lastBase: NormalizedPoint;
      basePage: Annotation[];
      changed: boolean;
    };

interface SelectionRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

let annotationSequence = 0;
function createAnnotationId(kind: string): string {
  annotationSequence += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${kind}-${crypto.randomUUID()}`;
  }
  return `${kind}-${Date.now().toString(36)}-${annotationSequence}`;
}

function isTextAnnotation(annotation: Annotation): annotation is TextAnnotation {
  return annotation.kind === 'text';
}

function moveAnnotation(
  annotation: Annotation,
  dx: number,
  dy: number,
  page: PageInfo,
): Annotation {
  if (isTextAnnotation(annotation)) {
    const lines = annotation.text.split('\n');
    const longest = Math.max(1, ...lines.map((line) => line.length));
    const widthFraction = Math.min(
      1,
      (longest * annotation.size * TEXT_HIT_WIDTH_RATIO) / page.baseWidth,
    );
    const heightFraction = Math.min(
      1,
      (Math.max(1, lines.length) * annotation.size * TEXT_LINE_HEIGHT) / page.baseHeight,
    );
    return {
      ...annotation,
      x: clamp(annotation.x + dx, 0, Math.max(0, 1 - widthFraction)),
      y: clamp(annotation.y + dy, 0, Math.max(0, 1 - heightFraction)),
    };
  }
  return {
    ...annotation,
    points: annotation.points.map((point) => ({
      x: clamp01(point.x + dx),
      y: clamp01(point.y + dy),
    })),
  };
}

/**
 * One page's annotation surface. Base coordinates are normalized to the
 * unrotated CropBox; every render maps them through the current display
 * rotation, zoom, and page dimensions. Nothing here is measured in screen
 * pixels when stored, which is what keeps annotations aligned after zoom,
 * rotation, mode changes, resize, and export.
 */
export function AnnotationOverlay({
  page,
  userRotation,
  zoom,
  displayWidth,
  displayHeight,
  annotations,
  annotateMode,
  tool,
  toolColor,
  toolSize,
  selectedId,
  editingText,
  actions,
}: AnnotationOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const draftRef = useRef<DraftState | null>(null);
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const editingRef = useRef(editingText);
  editingRef.current = editingText;

  const [draft, setDraft] = useState<DraftState | null>(null);
  const [textSelectionBox, setTextSelectionBox] = useState<SelectionRect | null>(null);

  const displayRotation = getDisplayRotation(page, userRotation);
  // Annotation sizes are stored in PDF points. Converting a point length to
  // CSS px needs the PDF.js scale (labelled zoom × 96/72), not the labelled
  // zoom itself — otherwise ink/text would render 25% too small on the page.
  const pdfScale = zoomToPdfScale(zoom);
  const orderedAnnotations = useMemo(
    () => orderAnnotationsForRender(annotations),
    [annotations],
  );
  const selected =
    selectedId !== null ? (annotations.find((item) => item.id === selectedId) ?? null) : null;
  const editingThisPage = editingText && editingText.pageNumber === page.pageNumber;
  const selectedTextId =
    selected && selected.kind === 'text' && editingText?.id !== selected.id ? selected.id : null;

  const basePointFromClient = (clientX: number, clientY: number): NormalizedPoint => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const point = clientPointToBase(clientX, clientY, rect, displayRotation);
    return { x: clamp01(point.x), y: clamp01(point.y) };
  };

  const pointToDisplayPx = (point: NormalizedPoint): { x: number; y: number } => {
    const displayed = baseToDisplay(point, displayRotation);
    return { x: displayed.x * displayWidth, y: displayed.y * displayHeight };
  };

  const capturePointer = (pointerId: number) => {
    try {
      overlayRef.current?.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is best-effort; pointer events still work while inside.
    }
  };

  const releasePointer = (pointerId: number) => {
    try {
      if (overlayRef.current?.hasPointerCapture(pointerId)) {
        overlayRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore capture release errors after cancellation/unmount.
    }
  };

  const clearDraft = () => {
    draftRef.current = null;
    setDraft(null);
  };

  const appendDraftPoint = (point: NormalizedPoint) => {
    const current = draftRef.current;
    if (!current) return;
    const last = current.points[current.points.length - 1];
    if (last) {
      const deltaX = (point.x - last.x) * page.baseWidth;
      const deltaY = (point.y - last.y) * page.baseHeight;
      if (Math.hypot(deltaX, deltaY) * pdfScale < 1.1) return;
    }
    const next = { ...current, points: [...current.points, point] };
    draftRef.current = next;
    setDraft(next);
  };

  const beginAnnotationDrag = (event: ReactPointerEvent, id: string) => {
    if (!annotateMode || tool !== 'select') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (editingRef.current) actionsRef.current.onFinishTextEdit();
    actionsRef.current.onSelect(id);
    const base = basePointFromClient(event.clientX, event.clientY);
    gestureRef.current = {
      type: 'drag',
      pointerId: event.pointerId,
      id,
      startBase: base,
      basePage: annotationsRef.current,
      moved: false,
    };
    capturePointer(event.pointerId);
  };

  const beginExistingTextEdit = (event: ReactPointerEvent, annotation: TextAnnotation) => {
    if (!annotateMode || tool !== 'text') return;
    event.preventDefault();
    event.stopPropagation();
    if (editingRef.current && editingRef.current.id !== annotation.id) {
      actionsRef.current.onFinishTextEdit();
    }
    actionsRef.current.onSelect(null);
    actionsRef.current.onStartTextEdit({
      id: annotation.id,
      pageNumber: annotation.pageNumber,
      x: annotation.x,
      y: annotation.y,
      value: annotation.text,
      originalText: annotation.text,
      color: annotation.color,
      size: annotation.size,
      isNew: false,
    });
  };

  const handleOverlayPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!annotateMode) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (editingRef.current) actionsRef.current.onFinishTextEdit();

    const base = basePointFromClient(event.clientX, event.clientY);
    if (tool === 'select') {
      actionsRef.current.onSelect(null);
      return;
    }

    if (tool === 'text') {
      actionsRef.current.onSelect(null);
      actionsRef.current.onStartTextEdit({
        id: createAnnotationId('text'),
        pageNumber: page.pageNumber,
        x: clamp(base.x, 0.005, 0.94),
        y: clamp(base.y, 0.005, 0.92),
        value: '',
        originalText: '',
        color: toolColor,
        size: toolSize,
        isNew: true,
      });
      event.preventDefault();
      return;
    }

    event.preventDefault();
    if (tool === 'ink' || tool === 'highlight') {
      const nextDraft: DraftState = {
        kind: tool,
        points: [base],
        color: toolColor,
        size: toolSize,
      };
      draftRef.current = nextDraft;
      gestureRef.current = {
        type: 'draw',
        pointerId: event.pointerId,
        kind: tool,
        color: toolColor,
        size: toolSize,
        points: [base],
      };
      setDraft(nextDraft);
      capturePointer(event.pointerId);
      return;
    }

    // Eraser: remember the whole page snapshot so a swipe is one history step.
    gestureRef.current = {
      type: 'erase',
      pointerId: event.pointerId,
      lastBase: base,
      basePage: annotationsRef.current,
      changed: false,
    };
    capturePointer(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    const base = basePointFromClient(event.clientX, event.clientY);

    if (gesture.type === 'draw') {
      const native = event.nativeEvent as PointerEvent & {
        getCoalescedEvents?: () => PointerEvent[];
      };
      let samples: PointerEvent[];
      try {
        samples = native.getCoalescedEvents?.() ?? [];
      } catch {
        samples = [];
      }
      if (samples.length === 0) samples = [native];
      for (const sample of samples) {
        appendDraftPoint(basePointFromClient(sample.clientX, sample.clientY));
      }
      return;
    }

    if (gesture.type === 'drag') {
      const dx = base.x - gesture.startBase.x;
      const dy = base.y - gesture.startBase.y;
      const movedDistance = Math.hypot(dx * page.baseWidth, dy * page.baseHeight) * pdfScale;
      if (!gesture.moved && movedDistance < 0.6) return;
      gesture.moved = true;
      const next = gesture.basePage.map((annotation) =>
        annotation.id === gesture.id ? moveAnnotation(annotation, dx, dy, page) : annotation,
      );
      actionsRef.current.onPreviewPage(page.pageNumber, next);
      return;
    }

    const erased = findErasedAnnotationIds(
      annotationsRef.current,
      page.pageNumber,
      gesture.lastBase,
      base,
      page,
      pdfScale,
      10,
    );
    gesture.lastBase = base;
    if (erased.size > 0) {
      const next = annotationsRef.current.filter((annotation) => !erased.has(annotation.id));
      gesture.changed = true;
      actionsRef.current.onPreviewPage(page.pageNumber, next);
    }
  };

  const finishGesture = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    gestureRef.current = null;
    releasePointer(event.pointerId);

    if (gesture.type === 'draw') {
      const currentDraft = draftRef.current;
      clearDraft();
      if (cancelled || !currentDraft || currentDraft.points.length === 0) return;
      const base = {
        id: createAnnotationId(gesture.kind),
        pageNumber: page.pageNumber,
        points: currentDraft.points,
        color: gesture.color,
        size: gesture.size,
      };
      const annotation: InkAnnotation | HighlightAnnotation =
        gesture.kind === 'ink'
          ? { ...base, kind: 'ink' }
          : { ...base, kind: 'highlight' };
      actionsRef.current.onCommitPage(page.pageNumber, [
        ...annotationsRef.current,
        annotation,
      ]);
      return;
    }

    if (gesture.type === 'drag' || gesture.type === 'erase') {
      if (cancelled) {
        actionsRef.current.onPreviewPage(page.pageNumber, gesture.basePage);
      }
      actionsRef.current.onFinishPreview(page.pageNumber, gesture.basePage);
    }
  };

  const handleDoubleClick = (event: React.MouseEvent, annotation: TextAnnotation) => {
    if (!annotateMode || tool !== 'select') return;
    event.preventDefault();
    event.stopPropagation();
    actionsRef.current.onSelect(null);
    actionsRef.current.onStartTextEdit({
      id: annotation.id,
      pageNumber: annotation.pageNumber,
      x: annotation.x,
      y: annotation.y,
      value: annotation.text,
      originalText: annotation.text,
      color: annotation.color,
      size: annotation.size,
      isNew: false,
    });
  };

  // Measure the DOM text block for its selection outline and re-measure after
  // the bundled font loads. Stroke annotations use base coordinates directly.
  useLayoutEffect(() => {
    if (!selectedTextId) {
      setTextSelectionBox(null);
      return;
    }
    const measure = () => {
      const element = textLayerRef.current?.querySelector<HTMLElement>(
        `[data-annotation-id="${selectedTextId}"]`,
      );
      if (!element) {
        setTextSelectionBox(null);
        return;
      }
      setTextSelectionBox({
        left: element.offsetLeft - 4,
        top: element.offsetTop - 3,
        width: element.offsetWidth + 8,
        height: element.offsetHeight + 6,
      });
    };
    measure();
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [selectedTextId, annotations, zoom, userRotation, displayWidth, displayHeight, editingThisPage]);

  useEffect(() => {
    if (!editingThisPage) return;
    const frame = requestAnimationFrame(() => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus();
      const end = editor.value.length;
      try {
        editor.setSelectionRange(end, end);
      } catch {
        // Some browsers restrict selection on a freshly mounted textarea.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [editingText?.id, editingThisPage]);

  useEffect(
    () => () => {
      gestureRef.current = null;
      draftRef.current = null;
    },
    [],
  );

  const strokeSelectionBox = useMemo<SelectionRect | null>(() => {
    if (!selected || selected.kind === 'text' || editingText?.id === selected.id) return null;
    if (selected.points.length === 0) return null;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const point of selected.points) {
      const displayed = pointToDisplayPx(point);
      minX = Math.min(minX, displayed.x);
      minY = Math.min(minY, displayed.y);
      maxX = Math.max(maxX, displayed.x);
      maxY = Math.max(maxY, displayed.y);
    }
    const pad = (selected.size * pdfScale) / 2 + 4;
    return {
      left: minX - pad,
      top: minY - pad,
      width: maxX - minX + pad * 2,
      height: maxY - minY + pad * 2,
    };
  }, [selected, editingText?.id, displayRotation, zoom, displayWidth, displayHeight]);

  const selectionBox = strokeSelectionBox ?? textSelectionBox;
  const draftCurve = draft
    ? buildSmoothCurve(draft.points, pointToDisplayPx)
    : null;

  let editorStyle: React.CSSProperties | null = null;
  if (editingThisPage && editingText) {
    const anchor = baseToDisplay({ x: editingText.x, y: editingText.y }, displayRotation);
    const lines = editingText.value.split('\n');
    const longest = Math.max(8, ...lines.map((line) => line.length));
    const fontSizePx = Math.max(12, editingText.size * pdfScale);
    const lineHeightPx = fontSizePx * TEXT_LINE_HEIGHT;
    const height = Math.max(46, lines.length * lineHeightPx + 20);
    const preferredWidth = Math.max(200, longest * fontSizePx * 0.66 + 36);
    const maxWidth = Math.max(140, displayWidth - 8);
    const width = Math.min(maxWidth, preferredWidth, 560);
    const left = clamp(anchor.x * displayWidth, 4, Math.max(4, displayWidth - width - 4));
    const top = clamp(anchor.y * displayHeight, 4, Math.max(4, displayHeight - height - 4));
    editorStyle = {
      left,
      top,
      width,
      height,
      fontSize: fontSizePx,
      lineHeight: TEXT_LINE_HEIGHT,
      color: editingText.color,
    };
  }

  return (
    <div
      ref={overlayRef}
      className={[
        'annotation-overlay',
        annotateMode ? 'is-active' : '',
        annotateMode ? `is-tool-${tool}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ width: displayWidth, height: displayHeight }}
      data-testid="annotation-overlay"
      data-page-number={page.pageNumber}
      data-rotation={displayRotation}
      data-zoom={zoom}
      data-annotate-mode={annotateMode ? 'true' : 'false'}
      onPointerDown={handleOverlayPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishGesture(event, false)}
      onPointerCancel={(event) => finishGesture(event, true)}
      onLostPointerCapture={(event) => {
        if (gestureRef.current?.pointerId === event.pointerId) finishGesture(event, true);
      }}
    >
      <svg
        className="annotation-svg"
        viewBox={`0 0 ${displayWidth} ${displayHeight}`}
        width={displayWidth}
        height={displayHeight}
        aria-hidden="true"
      >
        {orderedAnnotations.map((annotation) => {
          if (annotation.kind === 'text') return null;
          if (editingText?.id === annotation.id) return null;
          const curve = buildSmoothCurve(annotation.points, pointToDisplayPx);
          return (
            <path
              key={annotation.id}
              className={`annotation-shape annotation-shape--${annotation.kind}`}
              data-annotation-id={annotation.id}
              data-annotation-kind={annotation.kind}
              data-page-number={annotation.pageNumber}
              d={smoothCurveToSvgPath(curve)}
              fill="none"
              stroke={annotation.color}
              strokeWidth={Math.max(0.5, annotation.size * pdfScale)}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={annotation.kind === 'highlight' ? HIGHLIGHT_OPACITY : 1}
              style={
                annotation.kind === 'highlight' ? { mixBlendMode: 'multiply' } : undefined
              }
              onPointerDown={(event) => beginAnnotationDrag(event, annotation.id)}
            />
          );
        })}
        {draftCurve && draft && (
          <path
            className={`annotation-draft annotation-draft--${draft.kind}`}
            data-testid="annotation-draft"
            d={smoothCurveToSvgPath(draftCurve)}
            fill="none"
            stroke={draft.color}
            strokeWidth={Math.max(0.5, draft.size * pdfScale)}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={draft.kind === 'highlight' ? HIGHLIGHT_OPACITY : 1}
            style={draft.kind === 'highlight' ? { mixBlendMode: 'multiply' } : undefined}
          />
        )}
      </svg>

      <div className="annotation-text-layer" ref={textLayerRef}>
        {orderedAnnotations.map((annotation) => {
          if (annotation.kind !== 'text') return null;
          if (editingText?.id === annotation.id) return null;
          const anchor = baseToDisplay({ x: annotation.x, y: annotation.y }, displayRotation);
          return (
            <div
              key={annotation.id}
              className="annotation-text"
              data-annotation-id={annotation.id}
              data-annotation-kind="text"
              data-page-number={annotation.pageNumber}
              style={{
                left: anchor.x * displayWidth,
                top: anchor.y * displayHeight,
                fontSize: annotation.size * pdfScale,
                lineHeight: TEXT_LINE_HEIGHT,
                color: annotation.color,
              }}
              onPointerDown={(event) => {
                if (tool === 'text') beginExistingTextEdit(event, annotation);
                else if (tool === 'select') beginAnnotationDrag(event, annotation.id);
              }}
              onDoubleClick={(event) => handleDoubleClick(event, annotation)}
            >
              {annotation.text}
            </div>
          );
        })}
      </div>

      {selectionBox && (
        <div
          className="annotation-selection"
          style={{
            left: selectionBox.left,
            top: selectionBox.top,
            width: selectionBox.width,
            height: selectionBox.height,
          }}
          data-testid="annotation-selection"
          aria-hidden="true"
        >
          <span className="annotation-selection__handle annotation-selection__handle--tl" />
          <span className="annotation-selection__handle annotation-selection__handle--tr" />
          <span className="annotation-selection__handle annotation-selection__handle--bl" />
          <span className="annotation-selection__handle annotation-selection__handle--br" />
        </div>
      )}

      {editingThisPage && editingText && editorStyle && (
        <textarea
          ref={editorRef}
          className="annotation-editor"
          style={editorStyle}
          value={editingText.value}
          rows={Math.max(1, editingText.value.split('\n').length)}
          wrap="off"
          spellCheck={false}
          autoComplete="off"
          aria-label={editingText.isNew ? 'New text annotation' : 'Edit text annotation'}
          placeholder="Type here…"
          data-testid="text-annotation-editor"
          onChange={(event) => actions.onUpdateTextEdit(event.target.value)}
          onBlur={() => actions.onFinishTextEdit()}
          onPointerDown={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              actions.onFinishTextEdit();
            } else if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              actions.onFinishTextEdit();
            }
          }}
        />
      )}
    </div>
  );
}
