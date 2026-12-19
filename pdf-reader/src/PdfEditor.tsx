import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { Document } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import './styles/reader.css';
import { DEFAULT_TOOL_SETTINGS } from './annotations/constants';
import { createHistory, historyReducer } from './annotations/history';
import { AnnotationToolbar } from './components/AnnotationToolbar';
import type { AnnotationActions } from './components/AnnotationOverlay';
import { BookView } from './components/BookView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContinuousView } from './components/ContinuousView';
import { LoadErrorState, LoadingState, ToastNotice } from './components/Feedback';
import { MainToolbar } from './components/MainToolbar';
import { ThumbnailSidebar } from './components/ThumbnailSidebar';
import {
  baseToDisplay,
  clamp,
  displayToBase,
  getDisplayRotation,
  normalizeRotation,
} from './pdf/geometry';
import {
  ExportError,
  exportAnnotatedPdf,
  normalizeAnnotationText,
} from './pdf/exportPdf';
import { makeExportFilename } from './pdf/files';
import {
  CONTINUOUS_PAD_TOP,
  clampZoom,
  computeFitZoom,
  getSpreadStart,
  resolveResizeView,
  stepZoom,
} from './pdf/layout';
import {
  describePdfError,
  getErrorMessage,
  loadPageMetadata,
} from './pdf/metadata';
import { PDF_DOCUMENT_OPTIONS } from './pdf/pdfjs';
import { printPdfBlob } from './pdf/printPdf';
import type {
  Annotation,
  AnnotationTool,
  FitMode,
  Notice,
  NoticeKind,
  PageInfo,
  Rotation,
  TextAnnotation,
  TextEditDraft,
  ToolSettings,
  ViewMode,
} from './types';
import { isEditableTarget, isInteractiveControl, prefersReducedMotion } from './utils/dom';

export interface PdfEditorProps {
  /** The PDF the host wants to edit. Pass a new File object to open another. */
  file: File;
  /**
   * Invoked by "Open PDF" only after the unsaved-changes guard has been
   * satisfied. The host should open its file picker and replace `file`.
   */
  onOpenFile?: () => void;
  /**
   * Called by the annotation toolbar's "Done" button (and when annotation
   * mode is toggled off) while there are unsaved changes. The editor builds
   * the complete export payload — original content plus annotations and
   * rotation baked into real PDF bytes — and hands it to the host without
   * downloading anything. Persist `payload.bytes` (e.g. block storage) and
   * the "Unsaved" indicator clears. Do not navigate away or throw unless the
   * payload was not durably stored; the document stays "dirty" otherwise.
   */
  onSavePdf?: (payload: PdfExportPayload) => void | Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onDocumentReady?: (info: { numPages: number }) => void;
  className?: string;
}

/**
 * The export payload handed to `onSavePdf`. `bytes` is a complete, valid PDF:
 * the original document with annotations and page rotation applied (the
 * untouched original when nothing was modified). `applied` is false when the
 * document is unmodified and `bytes` is the original file.
 */
export interface PdfExportPayload {
  bytes: Uint8Array;
  filename: string;
  applied: boolean;
  numPages: number;
}

interface ViewportAnchor {
  pageNumber: number;
  /** Normalized base (unrotated CropBox) point to keep under the viewport point. */
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
}

interface ScrollAnimation {
  cancel: () => void;
}

interface ExportSnapshot {
  pages: PageInfo[];
  annotations: Annotation[];
  userRotation: Rotation;
}

interface ExportResult {
  bytes: Uint8Array;
  filename: string;
  usedOriginal: boolean;
}

/** Initial labelled zoom when the pane is wide enough to show it without overflow. */
const DEFAULT_ZOOM = 1.25;

const sessionKeys = new WeakMap<File, number>();
let nextSessionKey = 0;
function getSessionKey(file: File): number {
  let key = sessionKeys.get(file);
  if (key === undefined) {
    nextSessionKey += 1;
    key = nextSessionKey;
    sessionKeys.set(file, key);
  }
  return key;
}

function signatureOf(annotations: Annotation[], rotation: Rotation): string {
  return JSON.stringify({ rotation, annotations });
}

function replacePageAnnotations(
  all: Annotation[],
  pageNumber: number,
  nextPage: Annotation[],
): Annotation[] {
  return [...all.filter((annotation) => annotation.pageNumber !== pageNumber), ...nextPage];
}

function pdfBlobFromBytes(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function exportErrorMessage(error: unknown): string {
  if (error instanceof ExportError) return error.message;
  return `The PDF could not be created: ${getErrorMessage(
    error,
    'An unexpected error occurred while writing the file. Nothing was downloaded.',
  )}`;
}

/**
 * Self-contained PDF reader + annotator. The outer component keys an inner
 * session by File identity, so passing a new File starts with fresh defaults
 * (continuous mode, empty history, 125% zoom when the pane fits it —
 * otherwise fit-width — and sidebar closed). The toolbar's Download button is
 * the only browser download; "Done" in annotation mode builds the export
 * payload and hands it to `onSavePdf` for host storage.
 */
export function PdfEditor(props: PdfEditorProps) {
  const key = getSessionKey(props.file);
  return <PdfEditorSession key={key} {...props} />;
}

function PdfEditorSession({
  file,
  onOpenFile,
  onSavePdf,
  onDirtyChange,
  onDocumentReady,
  className,
}: PdfEditorProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [metadataProgress, setMetadataProgress] = useState<{
    loaded: number;
    total: number;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [currentPage, setCurrentPage] = useState(1);
  const [userRotation, setUserRotation] = useState<Rotation>(0);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [fitMode, setFitMode] = useState<FitMode>('custom');
  const [fitPageNumber, setFitPageNumber] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev'>('next');

  const [annotateMode, setAnnotateMode] = useState(false);
  const [tool, setTool] = useState<AnnotationTool>('select');
  const [toolSettings, setToolSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);
  const [history, dispatchHistory] = useReducer(historyReducer<Annotation[]>, [], () =>
    createHistory<Annotation[]>([]),
  );
  const annotations = history.present;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<TextEditDraft | null>(null);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savedSignature, setSavedSignature] = useState(() => signatureOf([], 0));

  const workspaceRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const editingRef = useRef<TextEditDraft | null>(editingText);
  editingRef.current = editingText;
  const noticeSequenceRef = useRef(0);
  const onOpenFileRef = useRef(onOpenFile);
  onOpenFileRef.current = onOpenFile;
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  const onDocumentReadyRef = useRef(onDocumentReady);
  onDocumentReadyRef.current = onDocumentReady;
  const onSavePdfRef = useRef(onSavePdf);
  onSavePdfRef.current = onSavePdf;
  const handleDownloadRef = useRef<(() => Promise<void>) | null>(null);
  const handleSaveRef = useRef<(() => Promise<void>) | null>(null);

  const pendingAnchorRef = useRef<ViewportAnchor | null>(null);
  const pendingContinuousNavRef = useRef<{ page: number; smooth: boolean } | null>(null);
  const continuousPrefsRef = useRef<{
    zoom: number;
    fitMode: FitMode;
    fitPageNumber: number;
  } | null>(null);
  const programmaticScrollRef = useRef<ScrollAnimation | null>(null);
  const initializedRef = useRef(false);
  const paneSizeRef = useRef({ width: 0, height: 0 });
  const goToPageRef = useRef<(page: number, options?: { smooth?: boolean }) => void>(() => {});

  const signature = useMemo(
    () => signatureOf(annotations, userRotation),
    [annotations, userRotation],
  );
  const dirty = signature !== savedSignature;
  const isReady = Boolean(pdf && pages.length > 0 && !loadError);
  const hasWorkspace = Boolean(pdf && pages.length > 0 && !loadError);

  const latestRef = useRef({
    pdf,
    pages,
    viewMode,
    currentPage,
    userRotation,
    zoom,
    fitMode,
    fitPageNumber,
    sidebarOpen,
    annotateMode,
    tool,
    toolSettings,
    annotations,
    selectedId,
    editingText,
    dirty,
    isExporting,
    isPrinting,
    isSaving,
    confirmOpen,
  });
  latestRef.current = {
    pdf,
    pages,
    viewMode,
    currentPage,
    userRotation,
    zoom,
    fitMode,
    fitPageNumber,
    sidebarOpen,
    annotateMode,
    tool,
    toolSettings,
    annotations,
    selectedId,
    editingText,
    dirty,
    isExporting,
    isPrinting,
    isSaving,
    confirmOpen,
  };

  const notify = useCallback((kind: NoticeKind, message: string) => {
    const now = Date.now();
    const lastNotify = notifyRef.current;
    // Deduplicate: ignore same message within 500ms (handles StrictMode double-invoke)
    if (lastNotify && lastNotify.message === message && now - lastNotify.time < 500) {
      return;
    }
    notifyRef.current = { message, time: now };
    noticeSequenceRef.current += 1;
    setNotice({ id: noticeSequenceRef.current, kind, message });
  }, []);

  const notifyRef = useRef<{ message: string; time: number } | null>(null);

  useEffect(() => {
    if (!notice || notice.kind === 'error') return;
    const timer = window.setTimeout(() => {
      setNotice((current) => (current?.id === notice.id ? null : current));
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    onDirtyChangeRef.current?.(dirty);
  }, [dirty]);

  useEffect(() => {
    if (pages.length === 0) return;
    onDocumentReadyRef.current?.({ numPages: pages.length });
  }, [pages]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (selectedId && !annotations.some((annotation) => annotation.id === selectedId)) {
      setSelectedId(null);
    }
  }, [annotations, selectedId]);

  // ---------------------------------------------------------------------------
  // Annotations + history
  // ---------------------------------------------------------------------------

  const selectAnnotation = useCallback((id: string | null) => {
    setSelectedId(id);
  }, []);

  const commitPage = useCallback((pageNumber: number, nextPage: Annotation[]) => {
    const current = historyRef.current.present;
    const next = replacePageAnnotations(current, pageNumber, nextPage);
    dispatchHistory({ type: 'commit', next });
  }, []);

  const previewPage = useCallback((pageNumber: number, nextPage: Annotation[]) => {
    const current = historyRef.current.present;
    const next = replacePageAnnotations(current, pageNumber, nextPage);
    dispatchHistory({ type: 'preview', next });
  }, []);

  const finishPagePreview = useCallback((pageNumber: number, basePage: Annotation[]) => {
    const current = historyRef.current.present;
    const presentPage = current.filter((annotation) => annotation.pageNumber === pageNumber);
    const baseAll = replacePageAnnotations(current, pageNumber, basePage);
    if (JSON.stringify(presentPage) === JSON.stringify(basePage)) {
      dispatchHistory({ type: 'preview', next: baseAll });
      return;
    }
    dispatchHistory({ type: 'finishPreview', base: baseAll });
  }, []);

  const startTextEdit = useCallback((draft: TextEditDraft) => {
    editingRef.current = draft;
    setEditingText(draft);
    setSelectedId(null);
  }, []);

  const updateTextEdit = useCallback((value: string) => {
    setEditingText((previous) => {
      const next = previous ? { ...previous, value } : null;
      editingRef.current = next;
      return next;
    });
  }, []);

  const finishTextEdit = useCallback(() => {
    const edit = editingRef.current;
    if (!edit) return;
    editingRef.current = null;
    setEditingText(null);
    const text = normalizeAnnotationText(edit.value);
    const current = historyRef.current.present;
    const pageAnnotations = current.filter(
      (annotation) => annotation.pageNumber === edit.pageNumber,
    );
    if (edit.isNew) {
      if (!text.trim()) return;
      const annotation: TextAnnotation = {
        id: edit.id,
        kind: 'text',
        pageNumber: edit.pageNumber,
        x: edit.x,
        y: edit.y,
        text,
        color: edit.color,
        size: edit.size,
      };
      commitPage(edit.pageNumber, [...pageAnnotations, annotation]);
      return;
    }
    if (!text.trim()) {
      commitPage(
        edit.pageNumber,
        pageAnnotations.filter((annotation) => annotation.id !== edit.id),
      );
      setSelectedId((previous) => (previous === edit.id ? null : previous));
      return;
    }
    if (text !== edit.originalText) {
      commitPage(
        edit.pageNumber,
        pageAnnotations.map((annotation) =>
          annotation.id === edit.id && annotation.kind === 'text'
            ? { ...annotation, text }
            : annotation,
        ),
      );
    }
  }, [commitPage]);

  const undo = useCallback(() => {
    if (historyRef.current.past.length === 0) return;
    dispatchHistory({ type: 'undo' });
  }, []);

  const redo = useCallback(() => {
    if (historyRef.current.future.length === 0) return;
    dispatchHistory({ type: 'redo' });
  }, []);

  const deleteSelected = useCallback(() => {
    const id = latestRef.current.selectedId;
    if (!id) return;
    const current = historyRef.current.present;
    const target = current.find((annotation) => annotation.id === id);
    if (!target) return;
    commitPage(
      target.pageNumber,
      current.filter(
        (annotation) => annotation.pageNumber === target.pageNumber && annotation.id !== id,
      ),
    );
    setSelectedId(null);
  }, [commitPage]);

  const annotationActions = useMemo<AnnotationActions>(
    () => ({
      onSelect: selectAnnotation,
      onCommitPage: commitPage,
      onPreviewPage: previewPage,
      onFinishPreview: finishPagePreview,
      onStartTextEdit: startTextEdit,
      onUpdateTextEdit: updateTextEdit,
      onFinishTextEdit: finishTextEdit,
    }),
    [
      selectAnnotation,
      commitPage,
      previewPage,
      finishPagePreview,
      startTextEdit,
      updateTextEdit,
      finishTextEdit,
    ],
  );

  // ---------------------------------------------------------------------------
  // Scroll anchoring, smooth scroll, fit + rotation
  // ---------------------------------------------------------------------------

  const cancelProgrammaticScroll = useCallback(() => {
    const handle = programmaticScrollRef.current;
    if (!handle) return;
    programmaticScrollRef.current = null;
    handle.cancel();
  }, []);

  const startSmoothScroll = useCallback(
    (
      element: HTMLElement,
      targetTop: number,
      targetLeft: number,
      duration = 320,
      onFinish?: () => void,
    ) => {
      cancelProgrammaticScroll();
      const startTop = element.scrollTop;
      const startLeft = element.scrollLeft;
      const actualDuration = prefersReducedMotion() ? 0 : duration;
      if (actualDuration === 0) {
        element.scrollTop = targetTop;
        element.scrollLeft = targetLeft;
        onFinish?.();
        return;
      }

      let raf = 0;
      let cancelled = false;
      const handle: ScrollAnimation = {
        cancel: () => {
          if (cancelled) return;
          cancelled = true;
          cancelAnimationFrame(raf);
        },
      };
      const startTime = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - startTime) / actualDuration);
        const eased = 1 - Math.pow(1 - progress, 3);
        element.scrollTop = startTop + (targetTop - startTop) * eased;
        element.scrollLeft = startLeft + (targetLeft - startLeft) * eased;
        if (progress < 1) {
          raf = requestAnimationFrame(tick);
        } else {
          if (programmaticScrollRef.current === handle) {
            programmaticScrollRef.current = null;
          }
          onFinish?.();
        }
      };
      programmaticScrollRef.current = handle;
      raf = requestAnimationFrame(tick);
    },
    [cancelProgrammaticScroll],
  );

  const captureViewportAnchor = useCallback((): ViewportAnchor | null => {
    const scroll = viewportRef.current;
    const state = latestRef.current;
    if (!scroll || state.pages.length === 0) return null;
    const scrollRect = scroll.getBoundingClientRect();
    const contentLeft = scrollRect.left + scroll.clientLeft;
    const contentTop = scrollRect.top + scroll.clientTop;
    const offsetX = scroll.clientWidth / 2;
    const offsetY = scroll.clientHeight / 2;
    const pointX = contentLeft + offsetX;
    const pointY = contentTop + offsetY;
    const wrappers = scroll.querySelectorAll<HTMLElement>('[data-page-wrapper]');
    let best: HTMLElement | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const wrapper of wrappers) {
      const rect = wrapper.getBoundingClientRect();
      const dx = pointX < rect.left ? rect.left - pointX : pointX > rect.right ? pointX - rect.right : 0;
      const dy = pointY < rect.top ? rect.top - pointY : pointY > rect.bottom ? pointY - rect.bottom : 0;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = wrapper;
      }
      if (distance === 0) break;
    }
    if (!best) return null;
    const pageNumber = Number(best.dataset.pageWrapper);
    const page = state.pages[pageNumber - 1];
    if (!page) return null;
    const rect = best.getBoundingClientRect();
    const displayedX = clamp((pointX - rect.left) / Math.max(rect.width, 1), 0, 1);
    const displayedY = clamp((pointY - rect.top) / Math.max(rect.height, 1), 0, 1);
    const rotation = getDisplayRotation(page, state.userRotation);
    const base = displayToBase({ x: displayedX, y: displayedY }, rotation);
    return { pageNumber, x: base.x, y: base.y, offsetX, offsetY };
  }, []);

  const applyZoom = useCallback(
    (nextZoom: number, nextFitMode: FitMode = 'custom', nextFitPageNumber?: number) => {
      const clamped = clampZoom(nextZoom);
      cancelProgrammaticScroll();
      pendingAnchorRef.current = captureViewportAnchor();
      pendingContinuousNavRef.current = null;
      if (nextFitPageNumber !== undefined) setFitPageNumber(nextFitPageNumber);
      setFitMode(nextFitMode);
      setZoom(clamped);
    },
    [cancelProgrammaticScroll, captureViewportAnchor],
  );

  const applyZoomRef = useRef(applyZoom);
  applyZoomRef.current = applyZoom;
  const pageStepRef = useRef<(direction: -1 | 1) => void>(() => {});
  const scrollToContinuousPageRef = useRef<(page: number, smooth: boolean) => void>(() => {});

  const scrollToContinuousPage = useCallback(
    (pageNumber: number, smooth: boolean) => {
      const state = latestRef.current;
      if (state.viewMode !== 'continuous') return;
      const scroll = viewportRef.current;
      if (!scroll) return;
      const targetElement = scroll.querySelector<HTMLElement>(
        `[data-page-wrapper="${pageNumber}"]`,
      );
      if (!targetElement) return;
      cancelProgrammaticScroll();
      pendingAnchorRef.current = null;
      const scrollRect = scroll.getBoundingClientRect();
      const targetRect = targetElement.getBoundingClientRect();
      const top = clamp(
        scroll.scrollTop + targetRect.top - scrollRect.top - CONTINUOUS_PAD_TOP,
        0,
        Math.max(0, scroll.scrollHeight - scroll.clientHeight),
      );
      const left = scroll.scrollLeft;
      if (smooth && Math.abs(top - scroll.scrollTop) > 2) {
        startSmoothScroll(scroll, top, left, 360);
      } else {
        scroll.scrollTop = top;
        scroll.scrollLeft = left;
      }
    },
    [cancelProgrammaticScroll, startSmoothScroll],
  );
  scrollToContinuousPageRef.current = scrollToContinuousPage;

  const goToPage = useCallback(
    (rawPage: number, options?: { smooth?: boolean }) => {
      const state = latestRef.current;
      const total = state.pages.length;
      if (total === 0 || !Number.isFinite(rawPage)) return;
      const target = clamp(Math.round(rawPage), 1, total);
      const smooth = options?.smooth ?? true;
      if (state.viewMode === 'continuous') {
        setCurrentPage(target);
        scrollToContinuousPage(target, smooth);
        return;
      }
      if (target === state.currentPage) return;
      setTurnDirection(target > state.currentPage ? 'next' : 'prev');
      setCurrentPage(target);
    },
    [scrollToContinuousPage],
  );
  goToPageRef.current = goToPage;

  const pageStep = useCallback(
    (direction: -1 | 1) => {
      const state = latestRef.current;
      const total = state.pages.length;
      if (total === 0) return;
      if (state.viewMode === 'spread') {
        const index = Math.floor((state.currentPage - 1) / 2);
        const maxIndex = Math.floor((total - 1) / 2);
        const nextIndex = clamp(index + direction, 0, maxIndex);
        if (nextIndex === index) return;
        setTurnDirection(direction > 0 ? 'next' : 'prev');
        setCurrentPage(nextIndex * 2 + 1);
        return;
      }
      goToPage(state.currentPage + direction, { smooth: true });
    },
    [goToPage],
  );
  pageStepRef.current = pageStep;

  const initializeIfNeeded = useCallback((width: number, height: number) => {
    if (initializedRef.current || width < 20 || height < 20) return;
    const state = latestRef.current;
    if (state.pages.length === 0) return;
    initializedRef.current = true;
    paneSizeRef.current = { width, height };
    setViewMode('continuous');
    setCurrentPage(1);
    setFitPageNumber(1);
    // Open at the default 125%, but never with horizontal overflow: if the
    // pane is too narrow for 125% (e.g. a small or half-screen window), start
    // in fit-width so the page fills the pane instead of scrolling sideways.
    const fitWidth = computeFitZoom({
      viewMode: 'continuous',
      fitMode: 'fit-width',
      pages: state.pages,
      pageNumber: 1,
      fitPageNumber: 1,
      rotation: state.userRotation,
      viewportWidth: width,
      viewportHeight: height,
    });
    if (DEFAULT_ZOOM > fitWidth + 0.0005) {
      setFitMode('fit-width');
      setZoom(fitWidth);
    } else {
      setFitMode('custom');
    }
  }, []);

  useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace || !hasWorkspace) return;
    initializeIfNeeded(workspace.clientWidth, workspace.clientHeight);
  }, [hasWorkspace, initializeIfNeeded, pages]);

  // Apply pending viewport anchors/navigation after the DOM has the new zoom,
  // rotation, or reading-mode layout. Coordinates stay in base page space.
  useLayoutEffect(() => {
    const scroll = viewportRef.current;
    if (!scroll) return;
    const state = latestRef.current;
    const anchor = pendingAnchorRef.current;
    if (anchor) {
      pendingAnchorRef.current = null;
      const page = state.pages[anchor.pageNumber - 1];
      const target = scroll.querySelector<HTMLElement>(
        `[data-page-wrapper="${anchor.pageNumber}"]`,
      );
      if (page && target) {
        const rotation = getDisplayRotation(page, state.userRotation);
        const displayed = baseToDisplay({ x: anchor.x, y: anchor.y }, rotation);
        const scrollRect = scroll.getBoundingClientRect();
        const contentLeft = scrollRect.left + scroll.clientLeft;
        const contentTop = scrollRect.top + scroll.clientTop;
        const rect = target.getBoundingClientRect();
        const pointX = rect.left - contentLeft + displayed.x * rect.width;
        const pointY = rect.top - contentTop + displayed.y * rect.height;
        const maxLeft = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
        const maxTop = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
        scroll.scrollLeft = clamp(scroll.scrollLeft + pointX - anchor.offsetX, 0, maxLeft);
        scroll.scrollTop = clamp(scroll.scrollTop + pointY - anchor.offsetY, 0, maxTop);
      }
      return;
    }
    if (pendingContinuousNavRef.current && state.viewMode === 'continuous') {
      const nav = pendingContinuousNavRef.current;
      pendingContinuousNavRef.current = null;
      scrollToContinuousPageRef.current(nav.page, nav.smooth);
    }
  });

  const zoomIn = useCallback(() => {
    const state = latestRef.current;
    const next = stepZoom(state.zoom, 1);
    if (Math.abs(next - state.zoom) < 0.0001) return;
    applyZoom(next, 'custom');
  }, [applyZoom]);

  const zoomOut = useCallback(() => {
    const state = latestRef.current;
    const next = stepZoom(state.zoom, -1);
    if (Math.abs(next - state.zoom) < 0.0001) return;
    applyZoom(next, 'custom');
  }, [applyZoom]);

  const handleZoomInput = useCallback(
    (raw: string) => {
      const cleaned = raw.trim().replace(/%$/, '').trim();
      const parsed = Number(cleaned);
      if (
        cleaned === '' ||
        !Number.isFinite(parsed) ||
        !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)
      ) {
        notify('info', 'Enter a zoom percentage between 10% and 400%, such as 125.');
        return;
      }
      const clampedPercent = clamp(parsed, 10, 400);
      if (Math.abs(clampedPercent - parsed) > 1e-9) {
        notify(
          'info',
          `Zoom was adjusted to ${Math.round(clampedPercent)}%. Valid range: 10%–400%.`,
        );
      }
      const next = clampedPercent / 100;
      const state = latestRef.current;
      if (Math.abs(next - state.zoom) < 0.0005 && state.fitMode === 'custom') return;
      applyZoom(next, 'custom');
    },
    [applyZoom, notify],
  );

  const handlePageInput = useCallback(
    (raw: string) => {
      const state = latestRef.current;
      const total = state.pages.length;
      if (total === 0) return;
      const cleaned = raw.trim();
      const parsed = Number(cleaned);
      if (
        cleaned === '' ||
        !Number.isFinite(parsed) ||
        !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)
      ) {
        notify('info', `Enter a page number from 1 to ${total}.`);
        return;
      }
      const rounded = Math.round(parsed);
      const target = clamp(rounded, 1, total);
      if (rounded !== parsed) {
        notify('info', `Page numbers are whole numbers. Using page ${target}.`);
      } else if (target !== parsed) {
        notify('info', `Page was adjusted to ${target}. Valid range: 1–${total}.`);
      }
      goToPage(target, { smooth: true });
    },
    [goToPage, notify],
  );

  const fitToPage = useCallback(() => {
    const state = latestRef.current;
    const workspace = workspaceRef.current;
    if (!workspace || state.pages.length === 0) return;
    const pageNumber = state.currentPage;
    const nextZoom = computeFitZoom({
      viewMode: state.viewMode,
      fitMode: 'fit-page',
      pages: state.pages,
      pageNumber,
      fitPageNumber: pageNumber,
      rotation: state.userRotation,
      viewportWidth: workspace.clientWidth,
      viewportHeight: workspace.clientHeight,
    });
    cancelProgrammaticScroll();
    pendingAnchorRef.current = captureViewportAnchor();
    setFitPageNumber(pageNumber);
    setFitMode(state.viewMode === 'spread' ? 'fit-spread' : 'fit-page');
    setZoom(nextZoom);
  }, [cancelProgrammaticScroll, captureViewportAnchor]);

  const fitToWidth = useCallback(() => {
    const state = latestRef.current;
    const workspace = workspaceRef.current;
    if (!workspace || state.pages.length === 0) return;
    const pageNumber = state.currentPage;
    const nextZoom = computeFitZoom({
      viewMode: state.viewMode,
      fitMode: 'fit-width',
      pages: state.pages,
      pageNumber,
      fitPageNumber: pageNumber,
      rotation: state.userRotation,
      viewportWidth: workspace.clientWidth,
      viewportHeight: workspace.clientHeight,
    });
    cancelProgrammaticScroll();
    pendingAnchorRef.current = captureViewportAnchor();
    setFitPageNumber(pageNumber);
    setFitMode('fit-width');
    setZoom(nextZoom);
  }, [cancelProgrammaticScroll, captureViewportAnchor]);

  const rotateDocument = useCallback(
    (direction: 'ccw' | 'cw') => {
      const state = latestRef.current;
      const workspace = workspaceRef.current;
      if (!workspace || state.pages.length === 0) return;
      cancelProgrammaticScroll();
      pendingAnchorRef.current = captureViewportAnchor();
      const nextRotation = normalizeRotation(
        state.userRotation + (direction === 'cw' ? 90 : -90),
      );
      let nextZoom = state.zoom;
      if (state.fitMode !== 'custom') {
        const fitPage = state.currentPage;
        nextZoom = computeFitZoom({
          viewMode: state.viewMode,
          fitMode: state.fitMode,
          pages: state.pages,
          pageNumber: fitPage,
          fitPageNumber: fitPage,
          rotation: nextRotation,
          viewportWidth: workspace.clientWidth,
          viewportHeight: workspace.clientHeight,
        });
        if (state.viewMode === 'continuous') setFitPageNumber(fitPage);
      }
      setUserRotation(nextRotation);
      setZoom(nextZoom);
    },
    [cancelProgrammaticScroll, captureViewportAnchor],
  );

  const goToMode = useCallback(
    (target: ViewMode) => {
      const state = latestRef.current;
      const workspace = workspaceRef.current;
      if (target === state.viewMode || state.pages.length === 0 || !workspace) return;
      const current = state.currentPage;
      cancelProgrammaticScroll();
      pendingAnchorRef.current = null;
      pendingContinuousNavRef.current = null;

      const fitForBook = (mode: Extract<ViewMode, 'single' | 'spread'>) =>
        computeFitZoom({
          viewMode: mode,
          fitMode: mode === 'single' ? 'fit-page' : 'fit-spread',
          pages: state.pages,
          pageNumber: current,
          fitPageNumber: current,
          rotation: state.userRotation,
          viewportWidth: workspace.clientWidth,
          viewportHeight: workspace.clientHeight,
        });

      if (state.viewMode === 'continuous' && target !== 'continuous') {
        continuousPrefsRef.current = {
          zoom: state.zoom,
          fitMode: state.fitMode,
          fitPageNumber: state.fitPageNumber,
        };
        setTurnDirection('next');
        setViewMode(target);
        setZoom(fitForBook(target));
        setFitPageNumber(current);
        setFitMode(target === 'single' ? 'fit-page' : 'fit-spread');
        return;
      }

      if (state.viewMode !== 'continuous' && target === 'continuous') {
        const prefs = continuousPrefsRef.current ?? {
          zoom: state.zoom,
          fitMode: 'custom' as FitMode,
          fitPageNumber: current,
        };
        setViewMode('continuous');
        setZoom(clampZoom(prefs.zoom));
        setFitMode(prefs.fitMode);
        setFitPageNumber(prefs.fitPageNumber);
        pendingContinuousNavRef.current = { page: current, smooth: false };
        return;
      }

      if (target !== 'continuous') {
        setTurnDirection('next');
        setViewMode(target);
        setZoom(fitForBook(target));
        setFitPageNumber(current);
        setFitMode(target === 'single' ? 'fit-page' : 'fit-spread');
      }
    },
    [cancelProgrammaticScroll],
  );

  // ---------------------------------------------------------------------------
  // Annotate toolbar actions
  // ---------------------------------------------------------------------------

  const saveAndExitAnnotateMode = useCallback(async () => {
    if (editingRef.current) finishTextEdit();
    const state = latestRef.current;
    if (state.dirty && handleSaveRef.current) {
      await handleSaveRef.current();
    }
    setSelectedId(null);
    setTool('select');
    setAnnotateMode(false);
  }, [finishTextEdit]);

  const toggleAnnotateMode = useCallback(() => {
    const next = !latestRef.current.annotateMode;
    if (editingRef.current) finishTextEdit();
    if (!next) {
      // When turning off annotation mode, save if dirty
      void saveAndExitAnnotateMode();
      return;
    }
    setAnnotateMode(true);
  }, [finishTextEdit, saveAndExitAnnotateMode]);

  const changeTool = useCallback(
    (nextTool: AnnotationTool) => {
      if (editingRef.current) finishTextEdit();
      setSelectedId(null);
      setTool(nextTool);
    },
    [finishTextEdit],
  );

  const selectedAnnotation =
    selectedId !== null
      ? (annotations.find((annotation) => annotation.id === selectedId) ?? null)
      : null;
  const styleKind: 'ink' | 'highlight' | 'text' =
    tool === 'select'
      ? selectedAnnotation?.kind === 'highlight'
        ? 'highlight'
        : selectedAnnotation?.kind === 'text'
          ? 'text'
          : 'ink'
      : tool === 'highlight'
        ? 'highlight'
        : tool === 'text'
          ? 'text'
          : 'ink';
  const styleDisabled = tool === 'select' && selectedAnnotation === null;
  const activeColor =
    tool === 'select' && selectedAnnotation
      ? selectedAnnotation.color
      : toolSettings[styleKind].color;
  const activeSize =
    tool === 'select' && selectedAnnotation
      ? selectedAnnotation.size
      : toolSettings[styleKind].size;

  const handleColorChange = useCallback(
    (color: string) => {
      const state = latestRef.current;
      if (state.tool === 'select') {
        const selected = state.annotations.find(
          (annotation) => annotation.id === state.selectedId,
        );
        if (!selected || selected.color === color) return;
        commitPage(
          selected.pageNumber,
          state.annotations
            .filter((annotation) => annotation.pageNumber === selected.pageNumber)
            .map((annotation) =>
              annotation.id === selected.id ? { ...annotation, color } : annotation,
            ),
        );
        return;
      }
      if (state.tool === 'eraser') return;
      const key = state.tool;
      setToolSettings((previous) => ({
        ...previous,
        [key]: { ...previous[key], color },
      }));
    },
    [commitPage],
  );

  const handleSizeChange = useCallback(
    (size: number) => {
      const state = latestRef.current;
      if (state.tool === 'select') {
        const selected = state.annotations.find(
          (annotation) => annotation.id === state.selectedId,
        );
        if (!selected || selected.size === size) return;
        commitPage(
          selected.pageNumber,
          state.annotations
            .filter((annotation) => annotation.pageNumber === selected.pageNumber)
            .map((annotation) =>
              annotation.id === selected.id ? { ...annotation, size } : annotation,
            ),
        );
        return;
      }
      if (state.tool === 'eraser') return;
      const key = state.tool;
      setToolSettings((previous) => ({
        ...previous,
        [key]: { ...previous[key], size },
      }));
    },
    [commitPage],
  );

  // ---------------------------------------------------------------------------
  // Document loading, export, print, unsaved guard
  // ---------------------------------------------------------------------------

  const handleDocumentLoadSuccess = useCallback((document: PDFDocumentProxy) => {
    setPdf(document);
    setLoadError(null);
  }, []);

  const handleDocumentLoadError = useCallback((error: Error) => {
    setLoadError(describePdfError(error));
  }, []);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    setMetadataProgress({ loaded: 0, total: pdf.numPages });
    loadPageMetadata(
      pdf,
      (loaded, total) => {
        if (!cancelled) setMetadataProgress({ loaded, total });
      },
      () => cancelled,
    )
      .then((metadata) => {
        if (cancelled) return;
        initializedRef.current = false;
        setPages(metadata);
        setMetadataProgress(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setMetadataProgress(null);
        setLoadError(describePdfError(error));
      });
    return () => {
      cancelled = true;
    };
  }, [pdf]);

  const handleItemClick = useCallback((args: { pageNumber: number }) => {
    goToPageRef.current(args.pageNumber, { smooth: true });
  }, []);

  const buildExportResult = useCallback(async (snapshot: ExportSnapshot): Promise<ExportResult> => {
    const source = await file.arrayBuffer();
    const unmodified = snapshot.annotations.length === 0 && snapshot.userRotation === 0;
    if (unmodified) {
      return { bytes: new Uint8Array(source), filename: file.name, usedOriginal: true };
    }
    const bytes = await exportAnnotatedPdf({
      source,
      pages: snapshot.pages,
      annotations: snapshot.annotations,
      userRotation: snapshot.userRotation,
    });
    return {
      bytes,
      filename: makeExportFilename(
        file.name,
        snapshot.annotations.length > 0,
        snapshot.userRotation !== 0,
      ),
      usedOriginal: false,
    };
  }, [file]);

  const handleDownload = useCallback(async () => {
    const state = latestRef.current;
    if (state.isExporting || state.isPrinting || state.pages.length === 0) return;
    const snapshot: ExportSnapshot = {
      pages: state.pages,
      annotations: state.annotations,
      userRotation: state.userRotation,
    };
    const snapshotSignature = signatureOf(snapshot.annotations, snapshot.userRotation);
    setIsExporting(true);
    try {
      const result = await buildExportResult(snapshot);
      triggerDownload(pdfBlobFromBytes(result.bytes), result.filename);
      setSavedSignature(snapshotSignature);
      notify(
        'success',
        result.usedOriginal
          ? `Downloaded ${result.filename} (the original PDF).`
          : `Downloaded ${result.filename} with annotations and rotation applied.`,
      );
    } catch (error) {
      notify('error', exportErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  }, [buildExportResult, notify]);

  // Keep ref in sync for use in saveAndExitAnnotateMode (which is defined before handleDownload)
  useEffect(() => {
    handleDownloadRef.current = handleDownload;
  }, [handleDownload]);

  /**
   * Builds the export payload and hands it to `onSavePdf`. Never downloads —
   * the Download button remains the only place a browser download happens.
   * On success the "Unsaved" indicator clears; on failure it stays dirty and
   * the error is surfaced as a toast.
   */
  const handleSaveExport = useCallback(async () => {
    const state = latestRef.current;
    if (state.isExporting || state.isPrinting || state.isSaving) return;
    if (state.pages.length === 0) return;
    const handler = onSavePdfRef.current;
    if (!handler) {
      // No host callback is wired, so nothing can persist the payload.
      // Leave the document dirty and explain where to go instead.
      notify(
        'info',
        'No save destination is configured. Use the download button to export this document, or pass an onSavePdf handler when integrating.',
      );
      return;
    }
    const snapshot: ExportSnapshot = {
      pages: state.pages,
      annotations: state.annotations,
      userRotation: state.userRotation,
    };
    const snapshotSignature = signatureOf(snapshot.annotations, snapshot.userRotation);
    setIsSaving(true);
    try {
      const result = await buildExportResult(snapshot);
      const payload: PdfExportPayload = {
        bytes: result.bytes,
        filename: result.filename,
        applied: !result.usedOriginal,
        numPages: snapshot.pages.length,
      };
      await handler(payload);
      setSavedSignature(snapshotSignature);
      notify('success', 'Changes saved.');
    } catch (error) {
      notify('error', exportErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }, [buildExportResult, notify]);

  // Keep ref in sync for use in saveAndExitAnnotateMode (defined earlier).
  useEffect(() => {
    handleSaveRef.current = handleSaveExport;
  }, [handleSaveExport]);

  const handlePrint = useCallback(async () => {
    const state = latestRef.current;
    if (state.isExporting || state.isPrinting || state.pages.length === 0) return;
    setIsPrinting(true);
    try {
      const result = await buildExportResult({
        pages: state.pages,
        annotations: state.annotations,
        userRotation: state.userRotation,
      });
      await printPdfBlob(pdfBlobFromBytes(result.bytes));
      notify('info', 'Print requested with annotations and rotation applied.');
    } catch (error) {
      notify('error', exportErrorMessage(error));
    } finally {
      setIsPrinting(false);
    }
  }, [buildExportResult, notify]);

  const requestOpenFile = useCallback(() => {
    if (latestRef.current.dirty) {
      setConfirmOpen(true);
      return;
    }
    onOpenFileRef.current?.();
  }, []);

  const cancelConfirm = useCallback(() => setConfirmOpen(false), []);
  const confirmDiscardAndOpen = useCallback(() => {
    setConfirmOpen(false);
    onOpenFileRef.current?.();
  }, []);

  // ---------------------------------------------------------------------------
  // Native wheel, resize, scroll spy, keyboard
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!hasWorkspace || !workspace) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const state = latestRef.current;
      if (state.editingText || state.pages.length === 0) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (delta === 0) return;
      const factor = Math.exp(-delta * 0.0015);
      const next = clampZoom(Math.round(state.zoom * factor * 1000) / 1000);
      if (Math.abs(next - state.zoom) < 0.0002) return;
      applyZoomRef.current(next, 'custom');
    };
    workspace.addEventListener('wheel', handleWheel, { passive: false });
    return () => workspace.removeEventListener('wheel', handleWheel);
  }, [hasWorkspace]);

  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!hasWorkspace || !workspace) return;
    const apply = () => {
      const width = workspace.clientWidth;
      const height = workspace.clientHeight;
      if (width < 20 || height < 20) return;
      if (!initializedRef.current) {
        initializeIfNeeded(width, height);
        return;
      }
      const previous = paneSizeRef.current;
      if (previous.width === width && previous.height === height) return;
      paneSizeRef.current = { width, height };
      const state = latestRef.current;
      if (state.pages.length === 0) return;
      const fitPage =
        state.viewMode === 'continuous' ? state.fitPageNumber : state.currentPage;
      const next = resolveResizeView({
        viewMode: state.viewMode,
        fitMode: state.fitMode,
        pages: state.pages,
        pageNumber: state.currentPage,
        fitPageNumber: fitPage,
        rotation: state.userRotation,
        viewportWidth: width,
        viewportHeight: height,
        zoom: state.zoom,
      });
      if (!next) return;
      if (Math.abs(next.zoom - state.zoom) > 0.0005 || next.fitMode !== state.fitMode) {
        pendingAnchorRef.current = pendingAnchorRef.current ?? captureViewportAnchor();
        setFitMode(next.fitMode);
        setZoom(next.zoom);
      }
    };
    const observer = new ResizeObserver(apply);
    observer.observe(workspace);
    apply();
    return () => observer.disconnect();
  }, [captureViewportAnchor, hasWorkspace, initializeIfNeeded]);

  // Scroll spy + cancel smooth animations when the reader takes over.
  useEffect(() => {
    if (!hasWorkspace || viewMode !== 'continuous') return;
    const scroll = viewportRef.current;
    if (!scroll) return;
    let raf = 0;
    const handleScroll = () => {
      if (programmaticScrollRef.current || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (programmaticScrollRef.current) return;
        const state = latestRef.current;
        const total = state.pages.length;
        if (total === 0 || state.viewMode !== 'continuous') return;
        if (scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2) {
          if (state.currentPage !== total) setCurrentPage(total);
          return;
        }
        if (scroll.scrollTop <= 1) {
          if (state.currentPage !== 1) setCurrentPage(1);
          return;
        }
        const rect = scroll.getBoundingClientRect();
        const probe = rect.top + scroll.clientTop + scroll.clientHeight * 0.42;
        let nearest = 1;
        let nearestDistance = Number.POSITIVE_INFINITY;
        for (const wrapper of scroll.querySelectorAll<HTMLElement>('[data-page-wrapper]')) {
          const wrapperRect = wrapper.getBoundingClientRect();
          if (probe >= wrapperRect.top && probe <= wrapperRect.bottom) {
            nearest = Number(wrapper.dataset.pageWrapper);
            nearestDistance = 0;
            break;
          }
          const distance =
            probe < wrapperRect.top
              ? wrapperRect.top - probe
              : probe > wrapperRect.bottom
                ? probe - wrapperRect.bottom
                : 0;
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = Number(wrapper.dataset.pageWrapper);
          }
        }
        if (Number.isFinite(nearest) && nearest !== state.currentPage) {
          setCurrentPage(clamp(nearest, 1, total));
        }
      });
    };
    const cancelForUser = () => {
      const handle = programmaticScrollRef.current;
      if (handle) {
        programmaticScrollRef.current = null;
        handle.cancel();
      }
    };
    scroll.addEventListener('scroll', handleScroll, { passive: true });
    scroll.addEventListener('wheel', cancelForUser, { passive: true });
    scroll.addEventListener('pointerdown', cancelForUser, { passive: true });
    scroll.addEventListener('touchstart', cancelForUser, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      scroll.removeEventListener('scroll', handleScroll);
      scroll.removeEventListener('wheel', cancelForUser);
      scroll.removeEventListener('pointerdown', cancelForUser);
      scroll.removeEventListener('touchstart', cancelForUser);
    };
  }, [hasWorkspace, viewMode]);

  // Book-mode wheel/trackpad: native scroll first when content overflows;
  // accumulate at an edge (or on a fit page) and then turn one page/spread.
  useEffect(() => {
    if (!hasWorkspace || viewMode === 'continuous') return;
    const scroll = viewportRef.current;
    if (!scroll) return;
    let accumulatedX = 0;
    let accumulatedY = 0;
    let lastTurn = 0;
    let resetTimer = 0;
    const threshold = 48;
    const cooldown = 460;

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      const mode = latestRef.current.viewMode;
      if (mode === 'continuous') return;
      const axis = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? 'x' : 'y';
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroll.clientHeight : 1;
      const delta = (axis === 'x' ? event.deltaX : event.deltaY) * unit;
      if (Math.abs(delta) < 0.5) return;

      const canScroll =
        axis === 'x'
          ? delta < 0
            ? scroll.scrollLeft > 1
            : scroll.scrollLeft + scroll.clientWidth < scroll.scrollWidth - 1
          : delta < 0
            ? scroll.scrollTop > 1
            : scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 1;
      if (canScroll) {
        accumulatedX = 0;
        accumulatedY = 0;
        return;
      }

      event.preventDefault();
      if (axis === 'x') {
        accumulatedX += delta;
        accumulatedY = 0;
      } else {
        accumulatedY += delta;
        accumulatedX = 0;
      }
      const value = axis === 'x' ? accumulatedX : accumulatedY;
      const now = performance.now();
      if (Math.abs(value) >= threshold) {
        accumulatedX = 0;
        accumulatedY = 0;
        if (now - lastTurn >= cooldown) {
          lastTurn = now;
          pageStepRef.current(value > 0 ? 1 : -1);
        }
      }
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        accumulatedX = 0;
        accumulatedY = 0;
      }, 180);
    };
    scroll.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.clearTimeout(resetTimer);
      scroll.removeEventListener('wheel', handleWheel);
    };
  }, [hasWorkspace, viewMode]);

  const panBy = useCallback(
    (dx: number, dy: number, duration = 160): boolean => {
      const scroll = viewportRef.current;
      if (!scroll) return false;
      const maxLeft = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
      const maxTop = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
      const targetLeft = clamp(scroll.scrollLeft + dx, 0, maxLeft);
      const targetTop = clamp(scroll.scrollTop + dy, 0, maxTop);
      if (Math.abs(targetLeft - scroll.scrollLeft) < 0.5 && Math.abs(targetTop - scroll.scrollTop) < 0.5) {
        return false;
      }
      cancelProgrammaticScroll();
      startSmoothScroll(scroll, targetTop, targetLeft, duration);
      return true;
    },
    [cancelProgrammaticScroll, startSmoothScroll],
  );

  const arrowHorizontal = useCallback(
    (direction: -1 | 1) => {
      const scroll = viewportRef.current;
      if (scroll) {
        const maxLeft = scroll.scrollWidth - scroll.clientWidth;
        if (maxLeft > 2) {
          const amount = clamp(scroll.clientWidth * 0.16, 72, 180);
          const canPan = direction > 0 ? scroll.scrollLeft < maxLeft - 2 : scroll.scrollLeft > 2;
          if (canPan) {
            panBy(direction * amount, 0, 180);
            return;
          }
        }
      }
      pageStep(direction);
    },
    [pageStep, panBy],
  );

  const arrowVertical = useCallback(
    (direction: -1 | 1) => {
      const scroll = viewportRef.current;
      if (scroll) {
        const amount = clamp(scroll.clientHeight * 0.12, 56, 96);
        if (panBy(0, direction * amount, 150)) return;
      }
      pageStep(direction);
    },
    [pageStep, panBy],
  );

  const pageScreen = useCallback(
    (direction: -1 | 1) => {
      const state = latestRef.current;
      if (state.viewMode !== 'continuous') {
        pageStep(direction);
        return;
      }
      const scroll = viewportRef.current;
      if (!scroll) return;
      const amount = Math.max(160, scroll.clientHeight * 0.86);
      panBy(0, direction * amount, 300);
    },
    [pageStep, panBy],
  );

  const commandsRef = useRef({
    goToPage,
    pageStep,
    zoomIn,
    zoomOut,
    undo,
    redo,
    deleteSelected,
    finishTextEdit,
    selectAnnotation,
    arrowHorizontal,
    arrowVertical,
    pageScreen,
  });
  commandsRef.current = {
    goToPage,
    pageStep,
    zoomIn,
    zoomOut,
    undo,
    redo,
    deleteSelected,
    finishTextEdit,
    selectAnnotation,
    arrowHorizontal,
    arrowVertical,
    pageScreen,
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const state = latestRef.current;
      if (state.confirmOpen || state.pages.length === 0) return;
      if (isEditableTarget(event.target)) return;

      const commands = commandsRef.current;
      const key = event.key;
      const lower = key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;

      if (mod) {
        if (lower === 'z') {
          event.preventDefault();
          if (event.shiftKey) commands.redo();
          else commands.undo();
          return;
        }
        if (lower === 'y') {
          event.preventDefault();
          commands.redo();
          return;
        }
        if (key === '+' || key === '=' || event.code === 'NumpadAdd') {
          event.preventDefault();
          commands.zoomIn();
          return;
        }
        if (key === '-' || key === '_' || event.code === 'NumpadSubtract') {
          event.preventDefault();
          commands.zoomOut();
          return;
        }
        if (!event.altKey && key === 'ArrowLeft') {
          event.preventDefault();
          commands.pageStep(-1);
          return;
        }
        if (!event.altKey && key === 'ArrowRight') {
          event.preventDefault();
          commands.pageStep(1);
          return;
        }
        return;
      }

      if (event.altKey) return;

      switch (key) {
        case 'ArrowLeft':
          event.preventDefault();
          commands.arrowHorizontal(-1);
          break;
        case 'ArrowRight':
          event.preventDefault();
          commands.arrowHorizontal(1);
          break;
        case 'ArrowUp':
          event.preventDefault();
          commands.arrowVertical(-1);
          break;
        case 'ArrowDown':
          event.preventDefault();
          commands.arrowVertical(1);
          break;
        case 'PageUp':
          event.preventDefault();
          commands.pageScreen(-1);
          break;
        case 'PageDown':
          event.preventDefault();
          commands.pageScreen(1);
          break;
        case ' ':
          if (isInteractiveControl(event.target)) return;
          event.preventDefault();
          commands.pageScreen(event.shiftKey ? -1 : 1);
          break;
        case 'Home':
          event.preventDefault();
          commands.goToPage(1, { smooth: true });
          break;
        case 'End':
          event.preventDefault();
          commands.goToPage(state.pages.length, { smooth: true });
          break;
        case 'Delete':
        case 'Backspace':
          if (state.selectedId) {
            event.preventDefault();
            commands.deleteSelected();
          }
          break;
        case 'Escape':
          if (editingRef.current) {
            event.preventDefault();
            commands.finishTextEdit();
          } else if (state.selectedId) {
            event.preventDefault();
            commands.selectAnnotation(null);
          }
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const currentSpreadIndex = Math.floor((currentPage - 1) / 2);
  const maxSpreadIndex = Math.max(0, Math.floor((pages.length - 1) / 2));
  const canBookPrev = currentSpreadIndex > 0;
  const canBookNext = currentSpreadIndex < maxSpreadIndex;
  const currentPageAnnouncement =
    viewMode === 'spread' && pages.length > 0
      ? `Pages ${getSpreadStart(currentPage)}${getSpreadStart(currentPage) + 1 <= pages.length ? ` and ${getSpreadStart(currentPage) + 1}` : ''}`
      : `Page ${currentPage}`;

  return (
    <div
      className={[
        'pdf-editor',
        annotateMode ? 'is-annotating' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="pdf-editor"
      data-dirty={dirty ? 'true' : 'false'}
      data-view-mode={viewMode}
    >
      <MainToolbar
        fileName={file.name}
        dirty={dirty}
        isReady={isReady}
        isExporting={isExporting}
        isPrinting={isPrinting}
        sidebarOpen={sidebarOpen}
        viewMode={viewMode}
        currentPage={currentPage}
        numPages={pages.length}
        zoom={zoom}
        fitMode={fitMode}
        annotateMode={annotateMode}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onPagePrev={() => pageStep(-1)}
        onPageNext={() => pageStep(1)}
        onPageCommit={handlePageInput}
        onZoomOut={zoomOut}
        onZoomIn={zoomIn}
        onZoomCommit={handleZoomInput}
        onFitPage={fitToPage}
        onFitWidth={fitToWidth}
        onRotateCcw={() => rotateDocument('ccw')}
        onRotateCw={() => rotateDocument('cw')}
        onModeChange={goToMode}
        onToggleAnnotate={toggleAnnotateMode}
        onDownload={() => void handleDownload()}
        onPrint={() => void handlePrint()}
        onOpenFile={requestOpenFile}
      />

      {annotateMode && (
        <AnnotationToolbar
          tool={tool}
          styleKind={styleKind}
          color={activeColor}
          size={activeSize}
          styleDisabled={styleDisabled}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          isSaving={isSaving || isExporting || isPrinting}
          onToolChange={changeTool}
          onColorChange={handleColorChange}
          onSizeChange={handleSizeChange}
          onUndo={undo}
          onRedo={redo}
          onDone={saveAndExitAnnotateMode}
        />
      )}

      <div className="reader-body">
        {loadError ? (
          <LoadErrorState message={loadError} onChooseAnother={requestOpenFile} />
        ) : (
          <Document
            className="pdf-document"
            file={file}
            options={PDF_DOCUMENT_OPTIONS}
            suspense={false}
            externalLinkTarget="_blank"
            externalLinkRel="noopener noreferrer"
            onLoadSuccess={handleDocumentLoadSuccess}
            onLoadError={handleDocumentLoadError}
            onItemClick={handleItemClick}
            loading={<LoadingState title="Opening PDF" detail={file.name} />}
            error={
              <LoadErrorState
                message={loadError ?? 'The PDF could not be opened.'}
                onChooseAnother={requestOpenFile}
              />
            }
          >
            {isReady ? (
              <>
                {sidebarOpen && (
                  <ThumbnailSidebar
                    pages={pages}
                    userRotation={userRotation}
                    currentPage={currentPage}
                    onSelectPage={(pageNumber) => goToPage(pageNumber, { smooth: true })}
                    onClose={() => setSidebarOpen(false)}
                  />
                )}
                <main
                  className="reader-workspace"
                  ref={workspaceRef}
                  aria-label={file.name}
                  data-testid="workspace"
                >
                  {viewMode === 'continuous' ? (
                    <ContinuousView
                      key="continuous"
                      pages={pages}
                      scrollRef={viewportRef}
                      userRotation={userRotation}
                      zoom={zoom}
                      pdf={pdf}
                      annotations={annotations}
                      annotateMode={annotateMode}
                      tool={tool}
                      toolColor={activeColor}
                      toolSize={activeSize}
                      selectedId={selectedId}
                      editingText={editingText}
                      actions={annotationActions}
                    />
                  ) : (
                    <BookView
                      key={viewMode}
                      viewMode={viewMode}
                      pages={pages}
                      scrollRef={viewportRef}
                      userRotation={userRotation}
                      zoom={zoom}
                      pdf={pdf}
                      currentPage={currentPage}
                      turnDirection={turnDirection}
                      annotations={annotations}
                      annotateMode={annotateMode}
                      tool={tool}
                      toolColor={activeColor}
                      toolSize={activeSize}
                      selectedId={selectedId}
                      editingText={editingText}
                      actions={annotationActions}
                      canPrev={canBookPrev}
                      canNext={canBookNext}
                      onPrev={() => pageStep(-1)}
                      onNext={() => pageStep(1)}
                    />
                  )}
                  <p className="sr-only" aria-live="polite" data-testid="page-announcement">
                    {currentPageAnnouncement} of {pages.length}, zoom{' '}
                    {Math.round(zoom * 100)} percent
                  </p>
                </main>
              </>
            ) : (
              <LoadingState
                title="Preparing pages"
                detail={
                  metadataProgress
                    ? `${file.name} · ${metadataProgress.loaded} of ${metadataProgress.total} pages ready`
                    : file.name
                }
                progress={metadataProgress}
              />
            )}
          </Document>
        )}
      </div>

      <ToastNotice notice={notice} onDismiss={() => setNotice(null)} />
      <ConfirmDialog
        open={confirmOpen}
        title="Discard unsaved annotations?"
        description="Your annotations or page rotation haven’t been saved or downloaded. Opening another PDF will discard them."
        confirmLabel="Discard & open"
        cancelLabel="Keep editing"
        onConfirm={confirmDiscardAndOpen}
        onCancel={cancelConfirm}
      />
    </div>
  );
}
