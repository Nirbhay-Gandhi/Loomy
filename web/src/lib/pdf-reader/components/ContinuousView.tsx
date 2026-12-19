import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  Annotation,
  AnnotationTool,
  ReaderPageInfo,
  Rotation,
  TextEditDraft,
} from '../../../types';
import { PdfPageView } from './PdfPageView';
import type { AnnotationActions } from './AnnotationOverlay';

interface ContinuousViewProps {
  pages: ReaderPageInfo[];
  scrollRef: RefObject<HTMLDivElement | null>;
  userRotation: Rotation;
  zoom: number;
  pdf: PDFDocumentProxy | null;
  annotations: Annotation[];
  annotateMode: boolean;
  tool: AnnotationTool;
  toolColor: string;
  toolSize: number;
  selectedId: string | null;
  editingText: TextEditDraft | null;
  actions: AnnotationActions;
}

/**
 * Continuous vertical scroll. Page wrappers exist immediately (for stable
 * scroll offsets and page navigation) while canvases mount only near the
 * viewport via IntersectionObserver.
 */
export function ContinuousView({
  pages,
  scrollRef,
  userRotation,
  zoom,
  pdf,
  annotations,
  annotateMode,
  tool,
  toolColor,
  toolSize,
  selectedId,
  editingText,
  actions,
}: ContinuousViewProps) {
  const [renderedPages, setRenderedPages] = useState<Set<number>>(() => new Set());
  const localRef = useRef<HTMLDivElement>(null);

  const setScrollElement = (element: HTMLDivElement | null) => {
    localRef.current = element;
    scrollRef.current = element;
  };

  useEffect(() => {
    const root = localRef.current;
    if (!root) return;
    const wrappers = Array.from(root.querySelectorAll<HTMLElement>('[data-page-wrapper]'));
    if (wrappers.length === 0) return;

    const reveal = (pageNumber: number) => {
      setRenderedPages((previous) => {
        if (previous.has(pageNumber)) return previous;
        const next = new Set(previous);
        next.add(pageNumber);
        return next;
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      for (const wrapper of wrappers.slice(0, 3)) {
        reveal(Number(wrapper.dataset.pageWrapper));
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pageNumber = Number((entry.target as HTMLElement).dataset.pageWrapper);
          if (Number.isFinite(pageNumber)) reveal(pageNumber);
          observer.unobserve(entry.target);
        }
      },
      { root, rootMargin: '1100px 0px', threshold: 0.001 },
    );
    for (const wrapper of wrappers) observer.observe(wrapper);
    return () => observer.disconnect();
  }, [pages]);

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const annotation of annotations) {
      const list = map.get(annotation.pageNumber);
      if (list) list.push(annotation);
      else map.set(annotation.pageNumber, [annotation]);
    }
    return map;
  }, [annotations]);

  return (
    <div
      ref={setScrollElement}
      className="reading-view continuous-view"
      data-view="continuous"
      data-testid="continuous-view"
      tabIndex={-1}
    >
      <div className="continuous-pages">
        {pages.map((page) => (
          <div className="continuous-page" key={page.pageNumber}>
            <PdfPageView
              page={page}
              userRotation={userRotation}
              zoom={zoom}
              pdf={pdf}
              annotations={annotationsByPage.get(page.pageNumber) ?? []}
              renderPdf={renderedPages.has(page.pageNumber)}
              annotateMode={annotateMode}
              tool={tool}
              toolColor={toolColor}
              toolSize={toolSize}
              selectedId={selectedId}
              editingText={editingText}
              actions={actions}
            />
          </div>
        ))}
      </div>
    </div>
  );
}