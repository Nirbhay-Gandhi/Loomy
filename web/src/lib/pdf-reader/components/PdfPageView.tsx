import { Page } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  Annotation,
  AnnotationTool,
  ReaderPageInfo,
  Rotation,
  TextEditDraft,
} from '../../../types';
import {
  getDisplayDimensions,
  getDisplayRotation,
  zoomToPdfScale,
} from '../pdf/geometry';
import { AnnotationOverlay, type AnnotationActions } from './AnnotationOverlay';
import { PageCanvas } from './PageCanvas';

interface PdfPageViewProps {
  page: ReaderPageInfo;
  userRotation: Rotation;
  zoom: number;
  annotations: Annotation[];
  /** The loaded document; pass null until it resolves. */
  pdf: PDFDocumentProxy | null;
  renderPdf: boolean;
  annotateMode: boolean;
  tool: AnnotationTool;
  toolColor: string;
  toolSize: number;
  selectedId: string | null;
  editingText: TextEditDraft | null;
  actions: AnnotationActions;
  thumbnail?: boolean;
}

/** A white PDF sheet at the requested zoom/orientation plus its annotation layer. */
export function PdfPageView({
  page,
  userRotation,
  zoom,
  annotations,
  pdf,
  renderPdf,
  annotateMode,
  tool,
  toolColor,
  toolSize,
  selectedId,
  editingText,
  actions,
}: PdfPageViewProps) {
  const displayRotation = getDisplayRotation(page, userRotation);
  const dims = getDisplayDimensions(page, userRotation);
  const pdfScale = zoomToPdfScale(zoom);
  const displayWidth = Math.max(1, dims.width * pdfScale);
  const displayHeight = Math.max(1, dims.height * pdfScale);
  const pageEditing = editingText?.pageNumber === page.pageNumber ? editingText : null;
  const canRender = renderPdf && pdf !== null;

  return (
    <div
      className={`pdf-page-sheet${canRender ? ' is-rendered' : ' is-placeholder'}`}
      style={{ width: displayWidth, height: displayHeight }}
      data-page-wrapper={page.pageNumber}
      data-page-number={page.pageNumber}
      data-rendered={canRender ? 'true' : 'false'}
      data-display-rotation={displayRotation}
      data-zoom={zoom}
    >
      {canRender ? (
        <>
          <PageCanvas
            pdf={pdf}
            pageNumber={page.pageNumber}
            rotation={displayRotation}
            cssWidth={displayWidth}
            cssHeight={displayHeight}
          />
          <Page
            pageNumber={page.pageNumber}
            rotate={displayRotation}
            scale={pdfScale}
            renderMode="none"
            renderTextLayer
            renderAnnotationLayer
            loading={null}
            error={null}
          />
          <AnnotationOverlay
            page={page}
            userRotation={userRotation}
            zoom={zoom}
            displayWidth={displayWidth}
            displayHeight={displayHeight}
            annotations={annotations}
            annotateMode={annotateMode}
            tool={tool}
            toolColor={toolColor}
            toolSize={toolSize}
            selectedId={selectedId}
            editingText={pageEditing}
            actions={actions}
          />
        </>
      ) : (
        <div className="pdf-page-placeholder" aria-hidden="true">
          <span>Page {page.pageNumber}</span>
        </div>
      )}
    </div>
  );
}