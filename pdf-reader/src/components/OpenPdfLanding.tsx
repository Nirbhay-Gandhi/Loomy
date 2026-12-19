import { useRef, useState, type DragEvent } from 'react';
import { CircleAlert, FileText, ShieldCheck, UploadCloud } from 'lucide-react';

interface OpenPdfLandingProps {
  onSelectFile: () => void;
  onDropFile: (file: File) => void;
  error: string | null;
}

/**
 * Pre-open view: a centered dark card over medium gray, with a file picker and
 * whole-surface drag-and-drop. The host owns validation and error state.
 */
export function OpenPdfLanding({ onSelectFile, onDropFile, error }: OpenPdfLandingProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    if (event.dataTransfer.types.includes('Files')) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) onDropFile(dropped);
  };

  return (
    <div
      className={`landing${isDragging ? ' is-dragging' : ''}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      data-testid="landing"
    >
      <main className="landing-card" aria-labelledby="landing-title">
        <div className="landing-emblem" aria-hidden="true">
          <FileText size={34} strokeWidth={1.6} />
          <span className="landing-emblem__fold" />
        </div>
        <p className="landing-eyebrow">Local PDF workspace</p>
        <h1 id="landing-title">Open PDF Reader</h1>
        <p className="landing-copy">
          Read, mark up, and export PDFs right here. Select a file or drop one onto this page to
          begin.
        </p>

        <button
          type="button"
          className="landing-button"
          onClick={onSelectFile}
          data-testid="select-pdf"
        >
          <UploadCloud size={19} aria-hidden="true" />
          <span>{isDragging ? 'Drop PDF to open' : 'Select PDF'}</span>
        </button>

        <p className="landing-drop-hint">
          <span className="landing-drop-hint__line" aria-hidden="true" />
          or drag &amp; drop a PDF anywhere
          <span className="landing-drop-hint__line" aria-hidden="true" />
        </p>

        {error && (
          <div className="landing-error" role="alert" data-testid="landing-error">
            <CircleAlert size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="landing-assurances">
          <span>
            <ShieldCheck size={14} aria-hidden="true" />
            Stays in your browser
          </span>
          <span className="landing-assurances__dot" aria-hidden="true" />
          <span>No account needed</span>
        </div>
      </main>
      <p className="landing-footnote">Nothing is uploaded. Your PDF never leaves this device.</p>
    </div>
  );
}
