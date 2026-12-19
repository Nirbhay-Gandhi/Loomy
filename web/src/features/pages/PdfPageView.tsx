/* ============================================================
   PdfPageView.tsx — PDF reader page view for Loomy.
   Integrates the open-pdf-reader with Loomy's design tokens.
   ============================================================ */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Document, Page } from 'react-pdf';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { base64ToBlob } from '../../lib/pdf-reader/pdf/files';
import { toast } from '../../lib/toast';
import { PageActionsMenu, standardPageMenuItems } from './PageActionsMenu';
import type { PageInfo, PdfEmbed } from '../../types';
import './PdfPageView.css';

interface Props {
  pageId: string;
  page: PageInfo;
  pdf: PdfEmbed;
  fillViewport: boolean;
  onToggleFill: () => void;
  wsId: string;
}

export function PdfPageView({ page, pdf, fillViewport, onToggleFill }: Props) {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [rotation, setRotation] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'continuous' | 'single'>('continuous');

  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Load PDF on mount
  useEffect(() => {
    if (pdf.fileBase64) {
      setLoading(true);
      setError(null);
      // The Document component will handle loading
    }
  }, [pdf.fileBase64]);

  const onDocumentLoadSuccess = useCallback((doc: PDFDocumentProxy) => {
    setPdfDoc(doc);
    setNumPages(doc.numPages);
    setLoading(false);
  }, []);

  const onDocumentLoadError = useCallback((err: Error) => {
    setError(err.message);
    setLoading(false);
    toast('Failed to load PDF', 'error');
  }, []);

  const goToPage = useCallback((pageNum: number) => {
    const clamped = Math.max(1, Math.min(numPages, pageNum));
    setCurrentPage(clamped);
    // Scroll to page in continuous mode
    if (viewMode === 'continuous') {
      const ref = pageRefs.current.get(clamped);
      ref?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [numPages, viewMode]);

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(4, Math.round(s * 1.2 * 100) / 100));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((s) => Math.max(0.1, Math.round(s / 1.2 * 100) / 100));
  }, []);

  const rotateCw = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
  }, []);

  const rotateCcw = useCallback(() => {
    setRotation((r) => (r + 270) % 360);
  }, []);

  const toggleViewMode = useCallback(() => {
    setViewMode((m) => (m === 'continuous' ? 'single' : 'continuous'));
  }, []);

  const fitToWidth = useCallback(() => {
    if (!containerRef.current || !pdfDoc) return;
    const containerWidth = containerRef.current.clientWidth - 64;
    const page = pdfDoc.getPage(1);
    page.then((p) => {
      const viewport = p.getViewport({ scale: 1 });
      const newScale = containerWidth / viewport.width;
      setScale(Math.min(4, Math.max(0.1, newScale)));
    });
  }, [pdfDoc]);

  const downloadPdf = useCallback(async () => {
    if (!pdf.fileBase64) return;
    try {
      const blob = base64ToBlob(pdf.fileBase64, 'application/pdf');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = pdf.filename;
      link.click();
      URL.revokeObjectURL(url);
      toast('PDF downloaded', 'download');
    } catch {
      toast('Download failed', 'error');
    }
  }, [pdf]);

  const printPdf = useCallback(async () => {
    if (!pdf.fileBase64) return;
    try {
      const blob = base64ToBlob(pdf.fileBase64, 'application/pdf');
      const url = URL.createObjectURL(blob);
      const printWindow = window.open(url, '_blank');
      if (!printWindow) {
        toast('Pop-up blocked — allow pop-ups to print', 'error');
        return;
      }
      printWindow.onload = () => {
        printWindow.focus();
        printWindow.print();
      };
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast('Print dialog opened', 'print');
    } catch {
      toast('Print failed', 'error');
    }
  }, [pdf]);

  const openSettings = () => {
    toast('PDF settings — Phase 2', 'settings');
  };

  // Header with page actions
  const headerItems = [
    {
      id: 'download',
      icon: 'download',
      label: 'Download',
      onClick: downloadPdf,
    },
    {
      id: 'print',
      icon: 'print',
      label: 'Print',
      onClick: printPdf,
    },
    {
      id: 'viewport',
      icon: fillViewport ? 'unfold_less' : 'unfold_more',
      label: fillViewport ? 'Default view' : 'Fill page',
      checked: fillViewport,
      onClick: onToggleFill,
    },
    ...standardPageMenuItems(),
  ];

  if (loading) {
    return (
      <div className="pdf-page-view">
        <div className="pdf-page-header">
          <h1>{page.t}</h1>
          <div className="pdf-header-actions">
            <button className="icon-btn" title="Edit PDF settings" onClick={openSettings}>
              <span className="msr">edit</span>
            </button>
            <PageActionsMenu items={headerItems} />
          </div>
        </div>
        <div className="pdf-loading">
          <span className="msr spin">progress_activity</span>
          <span>Loading PDF…</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pdf-page-view">
        <div className="pdf-page-header">
          <h1>{page.t}</h1>
        </div>
        <div className="pdf-error">
          <span className="msr">error</span>
          <span>{error}</span>
          <button className="btn-sub" onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`pdf-page-view${fillViewport ? ' fill-viewport' : ''}`}>
      <div className="pdf-page-header">
        <h1>{page.t}</h1>
        <div className="pdf-header-actions">
          <button className="icon-btn" title="Edit PDF settings" onClick={openSettings}>
            <span className="msr">edit</span>
          </button>
          <PageActionsMenu items={headerItems} />
        </div>
      </div>

      <div className="pdf-toolbar">
        <div className="toolbar-group">
          <button className="icon-btn" title="Previous page" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1}>
            <span className="msr">chevron_left</span>
          </button>
          <span className="page-indicator">
            Page <input
              type="number"
              min="1"
              max={numPages}
              value={currentPage}
              onChange={(e) => goToPage(parseInt((e.target as HTMLInputElement).value) || 1)}
              onBlur={(e) => goToPage(parseInt((e.target as HTMLInputElement).value) || 1)}
              onKeyDown={(e) => e.key === 'Enter' && goToPage(parseInt((e.target as HTMLInputElement).value) || 1)}
            /> of {numPages}
          </span>
          <button className="icon-btn" title="Next page" onClick={() => goToPage(currentPage + 1)} disabled={currentPage === numPages}>
            <span className="msr">chevron_right</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <button className="icon-btn" title="Zoom out" onClick={zoomOut}>
            <span className="msr">zoom_out</span>
          </button>
          <span className="zoom-indicator">{Math.round(scale * 100)}%</span>
          <button className="icon-btn" title="Zoom in" onClick={zoomIn}>
            <span className="msr">zoom_in</span>
          </button>
          <button className="icon-btn" title="Fit to width" onClick={fitToWidth}>
            <span className="msr">fit_screen</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <button className="icon-btn" title="Rotate counter-clockwise" onClick={rotateCcw}>
            <span className="msr">rotate_left</span>
          </button>
          <button className="icon-btn" title="Rotate clockwise" onClick={rotateCw}>
            <span className="msr">rotate_right</span>
          </button>
        </div>

        <div className="toolbar-divider" />

        <div className="toolbar-group">
          <button className="icon-btn" title="Toggle sidebar" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <span className="msr">{sidebarOpen ? 'menu_open' : 'menu'}</span>
          </button>
          <button className="icon-btn" title="Toggle view mode" onClick={toggleViewMode}>
            <span className="msr">{viewMode === 'continuous' ? 'view_column' : 'view_module'}</span>
          </button>
        </div>
      </div>

      <div className="pdf-body">
        {sidebarOpen && (
          <aside className="pdf-sidebar">
            <div className="sidebar-header">
              <span>Thumbnails</span>
              <button className="icon-btn" onClick={() => setSidebarOpen(false)}>
                <span className="msr">close</span>
              </button>
            </div>
            <div className="sidebar-thumbnails">
              {pdfDoc && Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum: number) => (
                <button
                  key={pageNum}
                  className={`thumbnail${pageNum === currentPage ? ' active' : ''}`}
                  onClick={() => goToPage(pageNum)}
                >
                  <Page
                    key={pageNum}
                    pageNumber={pageNum}
                    width={120}
                    scale={0.5}
                    renderMode="canvas"
                  />
                  <span className="thumbnail-label">Page {pageNum}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        <main
          className="pdf-main"
          ref={containerRef}
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          <Document
            file={base64ToBlob(pdf.fileBase64, 'application/pdf')}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={onDocumentLoadError}
            options={{
              useSystemFonts: true,
              standardFontDataUrl: 'https://unpkg.com/pdfjs-dist@6.5.438/standard_fonts/',
              cMapUrl: 'https://unpkg.com/pdfjs-dist@6.5.438/cmaps/',
              cMapPacked: true,
            }}
          >
            {viewMode === 'continuous' ? (
              <div className="continuous-pages">
                {pdfDoc && Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum: number) => (
                  <div
                    key={pageNum}
                    className="continuous-page"
                    ref={(el) => { if (el) pageRefs.current.set(pageNum, el); }}
                  >
                    <Page
                      pageNumber={pageNum}
                      // width as string is accepted at runtime but typed as number in react-pdf
                      // @ts-expect-error width accepts string at runtime
                      width="100%"
                      scale={scale}
                      rotation={rotation}
                      renderMode="canvas"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="single-page">
                <Page
                  pageNumber={currentPage}
                  // @ts-expect-error width accepts string at runtime
                  width="100%"
                  scale={scale}
                  rotation={rotation}
                  renderMode="canvas"
                />
              </div>
            )}
          </Document>
        </main>
      </div>
    </div>
  );
}