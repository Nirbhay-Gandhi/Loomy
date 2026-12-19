import { useLayoutEffect, useMemo, type RefObject } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  Annotation,
  AnnotationTool,
  ReaderPageInfo,
  Rotation,
  TextEditDraft,
  ViewMode,
} from '../../../types';
import { getDisplayedPages, getSpreadStart } from '../pdf/layout';
import { PdfPageView } from './PdfPageView';
import type { AnnotationActions } from './AnnotationOverlay';

interface BookViewProps {
  viewMode: Extract<ViewMode, 'single' | 'spread'>;
  pages: ReaderPageInfo[];
  scrollRef: RefObject<HTMLDivElement | null>;
  userRotation: Rotation;
  zoom: number;
  pdf: PDFDocumentProxy | null;
  currentPage: number;
  turnDirection: 'next' | 'prev';
  annotations: Annotation[];
  annotateMode: boolean;
  tool: AnnotationTool;
  toolColor: string;
  toolSize: number;
  selectedId: string | null;
  editingText: TextEditDraft | null;
  actions: AnnotationActions;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

/**
 * Paged reading. Single mode shows one sheet; spread mode shows 1–2, 3–4, …
 * and centers the final sheet alone when the page count is odd. The sheet group
 * is keyed by spread so a real DOM transition plays when turning the page.
 */
export function BookView({
  viewMode,
  pages,
  scrollRef,
  userRotation,
  zoom,
  pdf,
  currentPage,
  turnDirection,
  annotations,
  annotateMode,
  tool,
  toolColor,
  toolSize,
  selectedId,
  editingText,
  actions,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: BookViewProps) {
  const displayPages = getDisplayedPages(viewMode, currentPage, pages.length);
  const pageKey = `${viewMode}:${displayPages.join('-')}`;
  const spreadStart = getSpreadStart(currentPage);
  const spreadEnd = Math.min(pages.length, spreadStart + 1);

  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, left: 0 });
  }, [pageKey, scrollRef]);

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, Annotation[]>();
    for (const annotation of annotations) {
      const list = map.get(annotation.pageNumber);
      if (list) list.push(annotation);
      else map.set(annotation.pageNumber, [annotation]);
    }
    return map;
  }, [annotations]);

  const pageLabel = (() => {
    if (displayPages.length === 0) return '';
    if (displayPages.length === 1) return `Page ${displayPages[0]}`;
    return `Pages ${displayPages[0]} and ${displayPages[1]}`;
  })();

  return (
    <div
      className={`reading-view book-view book-view--${viewMode}`}
      data-view={viewMode}
      data-testid="book-view"
    >
      <div
        ref={scrollRef}
        className="book-scroll"
        data-testid="book-scroll"
        tabIndex={-1}
      >
        <div className="book-centerer">
          <div
            key={pageKey}
            className={`book-animator book-animator--${turnDirection}`}
            data-book-key={pageKey}
          >
            <div
              className={`book-stage book-stage--${viewMode}`}
              data-spread-start={spreadStart}
              data-spread-end={spreadEnd}
            >
              {displayPages.map((pageNumber) => {
                const page = pages[pageNumber - 1];
                if (!page) return null;
                return (
                  <div
                    className="book-page"
                    key={pageNumber}
                    data-book-page={pageNumber}
                    data-book-spread-start={spreadStart}
                  >
                    <PdfPageView
                      page={page}
                      userRotation={userRotation}
                      zoom={zoom}
                      pdf={pdf}
                      annotations={annotationsByPage.get(pageNumber) ?? []}
                      renderPdf
                      annotateMode={annotateMode}
                      tool={tool}
                      toolColor={toolColor}
                      toolSize={toolSize}
                      selectedId={selectedId}
                      editingText={editingText}
                      actions={actions}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="book-nav book-nav--prev"
        aria-label={viewMode === 'single' ? 'Previous page' : 'Previous spread'}
        title={viewMode === 'single' ? 'Previous page' : 'Previous spread'}
        disabled={!canPrev}
        onClick={onPrev}
        data-testid="book-prev"
      >
        <span className="msr" style={{ fontSize: 27 }} aria-hidden="true">chevron_left</span>
      </button>
      <button
        type="button"
        className="book-nav book-nav--next"
        aria-label={viewMode === 'single' ? 'Next page' : 'Next spread'}
        title={viewMode === 'single' ? 'Next page' : 'Next spread'}
        disabled={!canNext}
        onClick={onNext}
        data-testid="book-next"
      >
        <span className="msr" style={{ fontSize: 27 }} aria-hidden="true">chevron_right</span>
      </button>
      <p className="sr-only" aria-live="polite" data-testid="book-page-announcement">
        {pageLabel} of {pages.length}. {pageKey}
      </p>
    </div>
  );
}