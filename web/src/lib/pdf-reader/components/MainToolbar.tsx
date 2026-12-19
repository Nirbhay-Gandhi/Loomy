import type { FitMode, ViewMode } from '../../../types';
import { MOD_LABEL } from '../utils/dom';
import { IconButton } from './IconButton';
import { NumberField } from './NumberField';

interface MainToolbarProps {
  fileName: string;
  dirty: boolean;
  isReady: boolean;
  isExporting: boolean;
  isPrinting: boolean;
  sidebarOpen: boolean;
  viewMode: ViewMode;
  currentPage: number;
  numPages: number;
  zoom: number;
  fitMode: FitMode;
  annotateMode: boolean;
  onToggleSidebar: () => void;
  onPagePrev: () => void;
  onPageNext: () => void;
  onPageCommit: (raw: string) => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onZoomCommit: (raw: string) => void;
  onFitPage: () => void;
  onFitWidth: () => void;
  onRotateCcw: () => void;
  onRotateCw: () => void;
  onModeChange: (mode: ViewMode) => void;
  onToggleAnnotate: () => void;
  onDownload: () => void;
  onPrint: () => void;
  onOpenFile: () => void;
}

const Divider = () => <span className="toolbar-divider" aria-hidden="true" />;

export function MainToolbar({
  fileName,
  dirty,
  isReady,
  isExporting,
  isPrinting,
  sidebarOpen,
  viewMode,
  currentPage,
  numPages,
  zoom,
  fitMode,
  annotateMode,
  onToggleSidebar,
  onPagePrev,
  onPageNext,
  onPageCommit,
  onZoomOut,
  onZoomIn,
  onZoomCommit,
  onFitPage,
  onFitWidth,
  onRotateCcw,
  onRotateCw,
  onModeChange,
  onToggleAnnotate,
  onDownload,
  onPrint,
  onOpenFile,
}: MainToolbarProps) {
  const fitPageActive = fitMode === 'fit-page' || fitMode === 'fit-spread';
  const fitWidthActive = fitMode === 'fit-width';
  const zoomLabel = `${Math.round(zoom * 100)}%`;

  return (
    <header className="main-toolbar" role="toolbar" aria-label="PDF viewer controls">
      <div className="toolbar-group toolbar-group--file">
        <IconButton
          icon="menu"
          label={sidebarOpen ? 'Hide thumbnails' : 'Show thumbnails'}
          pressed={sidebarOpen}
          disabled={!isReady}
          onClick={onToggleSidebar}
          tooltipAlign="left"
          data-testid="toggle-sidebar"
        />
        <div className="file-chip">
          <span className="msr file-chip__icon" aria-hidden="true">picture_as_pdf</span>
          <span className="file-chip__name" title={fileName}>
            {fileName}
          </span>
          {dirty && (
            <span
              className="unsaved-indicator"
              data-testid="unsaved-indicator"
              title="Unsaved annotations or page rotation. Save (Done) or download the PDF to keep them."
            >
              <span className="unsaved-dot" aria-hidden="true" />
              <span className="unsaved-text">Unsaved</span>
              <span className="sr-only">Changes not yet saved or downloaded</span>
            </span>
          )}
        </div>
      </div>

      <Divider />

      <div className="toolbar-group" role="group" aria-label="Page navigation">
        <IconButton
          icon="chevron_left"
          label="Previous page"
          disabled={!isReady || currentPage <= 1}
          onClick={onPagePrev}
          data-testid="prev-page"
        />
        <span className="page-field-group">
          <NumberField
            value={String(currentPage)}
            ariaLabel="Current page"
            onCommit={onPageCommit}
            disabled={!isReady}
            className="commit-field--page"
            testId="page-input"
          />
          <span className="page-total" aria-label={`of ${numPages} pages`} data-testid="page-total">
            / {isReady ? numPages : '–'}
          </span>
        </span>
        <IconButton
          icon="chevron_right"
          label="Next page"
          disabled={!isReady || currentPage >= numPages}
          onClick={onPageNext}
          data-testid="next-page"
        />
      </div>

      <Divider />

      <div className="toolbar-group" role="group" aria-label="Zoom">
        <IconButton
          icon="remove"
          label="Zoom out"
          tooltip={`Zoom out (${MOD_LABEL}+−)`}
          disabled={!isReady}
          onClick={onZoomOut}
          data-testid="zoom-out"
        />
        <NumberField
          value={zoomLabel}
          ariaLabel="Zoom percentage"
          onCommit={onZoomCommit}
          disabled={!isReady}
          className="commit-field--zoom"
          testId="zoom-input"
        />
        <IconButton
          icon="add"
          label="Zoom in"
          tooltip={`Zoom in (${MOD_LABEL}+ +)`}
          disabled={!isReady}
          onClick={onZoomIn}
          data-testid="zoom-in"
        />
        <IconButton
          icon="fit_screen"
          label="Fit page"
          tooltip="Fit page to the reading pane"
          pressed={fitPageActive}
          disabled={!isReady}
          onClick={onFitPage}
          data-testid="fit-page"
        />
        <IconButton
          icon="width_full"
          label="Fit width"
          tooltip="Fit page width to the reading pane"
          pressed={fitWidthActive}
          disabled={!isReady}
          onClick={onFitWidth}
          data-testid="fit-width"
        />
      </div>

      <Divider />

      <div className="toolbar-group" role="group" aria-label="Page rotation">
        <IconButton
          icon="rotate_left"
          label="Rotate left"
          tooltip="Rotate all pages 90° counterclockwise"
          disabled={!isReady}
          onClick={onRotateCcw}
          data-testid="rotate-left"
        />
        <IconButton
          icon="rotate_right"
          label="Rotate right"
          tooltip="Rotate all pages 90° clockwise"
          disabled={!isReady}
          onClick={onRotateCw}
          data-testid="rotate-right"
        />
      </div>

      <Divider />

      <div className="toolbar-group toolbar-group--segmented" role="group" aria-label="Reading mode">
        <IconButton
          icon="view_agenda"
          label="Continuous scroll"
          tooltip="Continuous scroll"
          pressed={viewMode === 'continuous'}
          disabled={!isReady}
          onClick={() => onModeChange('continuous')}
          data-testid="mode-continuous"
        />
        <IconButton
          icon="square"
          label="Single-page book mode"
          tooltip="Book mode — one page at a time"
          pressed={viewMode === 'single'}
          disabled={!isReady}
          onClick={() => onModeChange('single')}
          data-testid="mode-single"
        />
        <IconButton
          icon="view_column"
          label="Two-page book mode"
          tooltip="Book mode — two-page spread"
          pressed={viewMode === 'spread'}
          disabled={!isReady}
          onClick={() => onModeChange('spread')}
          data-testid="mode-spread"
        />
      </div>

      <div className="toolbar-spacer" />

      <div className="toolbar-group toolbar-group--actions" role="group" aria-label="File actions">
        <IconButton
          icon="draw"
          label="Annotate"
          tooltip={annotateMode ? 'Close annotation tools' : 'Open annotation tools'}
          pressed={annotateMode}
          disabled={!isReady}
          onClick={onToggleAnnotate}
          data-testid="toggle-annotate"
        />
        <IconButton
          icon="download"
          label="Download annotated PDF"
          tooltip={
            dirty
              ? 'Download a PDF with annotations and rotation applied'
              : 'Download PDF'
          }
          busy={isExporting}
          disabled={!isReady || isPrinting}
          onClick={onDownload}
          data-testid="download-pdf"
        />
        <IconButton
          icon="print"
          label="Print PDF"
          tooltip="Print with annotations and rotation applied"
          busy={isPrinting}
          disabled={!isReady || isExporting}
          onClick={onPrint}
          data-testid="print-pdf"
        />
        <IconButton
          icon="folder_open"
          label="Open PDF"
          tooltip="Open another PDF"
          onClick={onOpenFile}
          tooltipAlign="right"
          data-testid="open-another"
        />
      </div>
    </header>
  );
}